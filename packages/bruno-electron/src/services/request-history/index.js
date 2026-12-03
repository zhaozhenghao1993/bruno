const { safeParseJSON, safeStringifyJSON, parseDataFromResponse } = require('../../utils/common');
const { getStatements, getFiles, withSecureDelete } = require('../sqlite');

const JSON_CONTENT_TYPE = 'application/json';
const MAX_RENDERABLE_RESPONSE_BYTES = 50 * 1024 * 1024;

// Each collection keeps this many entries; older ones are pruned as new
// requests come in so the database cannot grow without bound.
const MAX_ENTRIES_PER_COLLECTION = 500;

const getContentType = (headers) => {
  if (!headers || typeof headers !== 'object') return null;
  const entries = Array.isArray(headers) ? headers : Object.entries(headers);
  const found = entries.find(([name]) => String(name).toLowerCase() === 'content-type');
  return Array.isArray(found) ? found[1] : null;
};

const isCancelled = (response) => {
  const message = String(response?.error ?? '');
  return message.toLowerCase().includes('cancel');
};

// Responses can carry Buffers and node streams; keep only what can be shown
// again later (body is stored separately, the rest is JSON metadata).
const serializeForStorage = (value) => {
  if (value === undefined || value === null) return null;
  try {
    return JSON.parse(
      JSON.stringify(value, (key, entry) => {
        if (key === 'dataBuffer' || key === 'sseChunks' || key === 'stream') return undefined;
        return entry;
      })
    );
  } catch (error) {
    return null;
  }
};

const writeFileEntry = async (data, contentType) => {
  if (data === undefined || data === null) return null;
  const entry = await getFiles().write(data, { contentType });
  return entry ? entry.id : null;
};

// Regular responses hand the body over as a base64 string, while streaming
// responses rebuild it as a Buffer. Normalise both before writing it to disk.
const toBodyBuffer = (dataBuffer) => {
  if (!dataBuffer) return null;
  if (Buffer.isBuffer(dataBuffer)) return dataBuffer;
  if (dataBuffer instanceof Uint8Array) return Buffer.from(dataBuffer);
  if (typeof dataBuffer === 'string') return Buffer.from(dataBuffer, 'base64');
  return null;
};

const removeFiles = async (row) => {
  const ids = [row.request_file_id, row.response_file_id, row.body_file_id].filter(Boolean);
  await Promise.all(ids.map((id) => getFiles().remove(id)));
};

const deleteRequestHistoryEntry = async (id) =>
  withSecureDelete(async () => {
    const rows = getStatements().execute('list_request_history_files_for_entry', { id });
    getStatements().execute('delete_request_history_entry', { id });
    await Promise.all(rows.map(removeFiles));
  });

const pruneCollectionHistory = async (collectionUid) => {
  const rows = getStatements().execute('list_request_history_ids_for_prune', {
    collection_uid: collectionUid,
    keep: MAX_ENTRIES_PER_COLLECTION
  });

  for (const row of rows) {
    await deleteRequestHistoryEntry(row.id);
  }
};

const storeRequestHistory = async ({ collectionUid, collectionPath, item, response }) => {
  if (!collectionUid || !response) return null;
  if (isCancelled(response)) return null;

  try {
    const requestSent = serializeForStorage(response.requestSent);
    const responseRest = { ...response };
    delete responseRest.dataBuffer;
    delete responseRest.requestSent;
    const dataBuffer = response.dataBuffer;
    const responseMeta = serializeForStorage({ ...responseRest, data: undefined });

    const body = toBodyBuffer(dataBuffer);

    const requestFileId = await writeFileEntry(
      requestSent ? safeStringifyJSON(requestSent) : null,
      JSON_CONTENT_TYPE
    );
    const responseFileId = await writeFileEntry(
      responseMeta ? safeStringifyJSON(responseMeta) : null,
      JSON_CONTENT_TYPE
    );
    const bodyFileId = body ? await writeFileEntry(body, getContentType(response.headers)) : null;

    const status = response.error
      ? 'Error'
      : response.status === undefined || response.status === null
        ? null
        : String(response.status);
    const duration = Number.isFinite(response.duration) ? Math.round(response.duration) : null;
    const size = Number.isFinite(response.size) ? response.size : body ? body.length : null;

    getStatements().execute('insert_request_history', {
      collection_uid: collectionUid,
      collection_path: collectionPath ?? null,
      item_uid: item?.uid ?? requestSent?.itemUid ?? null,
      item_name: item?.name ?? null,
      item_type: item?.type ?? null,
      method: requestSent?.method ?? null,
      url: requestSent?.url ?? response.url ?? null,
      status,
      status_text: response.statusText ?? null,
      duration,
      size,
      request_file_id: requestFileId,
      response_file_id: responseFileId,
      body_file_id: bodyFileId
    });

    await pruneCollectionHistory(collectionUid);

    return true;
  } catch (error) {
    console.error('[history] failed to store request history', error);
    return false;
  }
};

const listRequestHistory = ({ collectionUid, limit = 100, offset = 0 }) => {
  if (!collectionUid) return [];

  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), MAX_ENTRIES_PER_COLLECTION);
  const safeOffset = Math.max(Number(offset) || 0, 0);

  return getStatements().execute('list_request_history', {
    collection_uid: collectionUid,
    limit: safeLimit,
    offset: safeOffset
  });
};

const countRequestHistory = (collectionUid) => {
  if (!collectionUid) return 0;
  const row = getStatements().execute('count_request_history', { collection_uid: collectionUid });
  return row?.count ?? 0;
};

const readPayload = (id, data) => {
  if (data) return Buffer.from(data);
  if (!id) return null;
  return getFiles().read(id);
};

const readJson = (payload) => (payload ? safeParseJSON(Buffer.from(payload).toString()) : null);

const getBodySize = (row) => {
  if (row.body_data) return row.body_data.length;
  if (row.body_size) return row.body_size;
  if (!row.body_file_id) return 0;
  return getFiles().stat(row.body_file_id)?.size ?? 0;
};

const readRequestHistory = async (id) => {
  const row = getStatements().execute('get_request_history', { id });
  if (!row) return null;

  const isDownloadOnly = getBodySize(row) > MAX_RENDERABLE_RESPONSE_BYTES;
  const [request, response, body] = await Promise.all([
    readPayload(row.request_file_id, row.request_data),
    readPayload(row.response_file_id, row.response_data),
    isDownloadOnly ? null : readPayload(row.body_file_id, row.body_data)
  ]);

  let responseReceived = null;
  if (response) {
    const { disableParsingResponseJson, ...rest } = readJson(response);
    if (isDownloadOnly) {
      responseReceived = { ...rest, data: null, dataBuffer: null, isDownloadOnly: true };
    } else {
      const dataBuffer = body ? Buffer.from(body) : Buffer.alloc(0);
      const { data } = parseDataFromResponse(
        { data: dataBuffer, headers: rest.headers || {} },
        disableParsingResponseJson
      );
      responseReceived = { ...rest, data, dataBuffer: dataBuffer.toString('base64') };
    }
  }

  return {
    id: row.id,
    collectionUid: row.collection_uid,
    itemUid: row.item_uid,
    itemName: row.item_name,
    itemType: row.item_type,
    method: row.method,
    url: row.url,
    status: row.status,
    statusText: row.status_text,
    duration: row.duration,
    size: row.size,
    createdAt: row.created_at,
    requestSent: readJson(request),
    responseReceived
  };
};

const clearRequestHistory = (collectionUid) =>
  withSecureDelete(async () => {
    const rows = getStatements().execute('list_request_history_files_for_collection', {
      collection_uid: collectionUid
    });
    getStatements().execute('delete_request_history_for_collection', { collection_uid: collectionUid });
    await Promise.all(rows.map(removeFiles));
  });

module.exports = {
  MAX_ENTRIES_PER_COLLECTION,
  MAX_RENDERABLE_RESPONSE_BYTES,
  storeRequestHistory,
  listRequestHistory,
  countRequestHistory,
  readRequestHistory,
  clearRequestHistory,
  deleteRequestHistoryEntry
};
