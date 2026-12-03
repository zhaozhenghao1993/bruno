const { ipcMain } = require('electron');
const { MAX_PREVIEW_SIZE_LIMIT_MB } = require('@usebruno/common');
const { getPreferences } = require('../store/preferences');
const { getStatements } = require('../services/sqlite');
const { readRunnerExchange, clearRunnerResponses } = require('../services/runner-exchange');
const {
  listRequestHistory,
  readRequestHistory,
  clearRequestHistory,
  deleteRequestHistoryEntry
} = require('../services/request-history');
const recentCollections = require('../services/recent-collections');

const requireUid = (value, name) => {
  if (typeof value !== 'string' || value === '') {
    throw new Error(`${name} must be a non-empty string`);
  }
  return value;
};

const requireId = (value, name) => {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
  return value;
};
const resolveMaxPreviewSizeMB = (value) => (Number.isFinite(value) && value > 0
  ? Math.min(value, MAX_PREVIEW_SIZE_LIMIT_MB)
  : getPreferences().response.maxPreviewSizeMB);

const registerSqliteIpc = () => {
  ipcMain.handle('datastore:file-index:file_index_size', () => {
    return getStatements().execute('file_index_size');
  });

  ipcMain.handle('datastore:file-index:file_index_clear', () => {
    return getStatements().execute('file_index_clear');
  });

  ipcMain.handle('datastore:runner_responses:get_runner_response', (_event, params) => {
    const request_uid = requireUid(params?.request_uid, 'request_uid');
    return readRunnerExchange(request_uid, resolveMaxPreviewSizeMB(params.max_preview_size_mb));
  });

  ipcMain.handle('datastore:runner_responses:delete_runner_responses_for_collection', (_event, params) => {
    const collection_uid = requireUid(params?.collection_uid, 'collection_uid');
    return clearRunnerResponses(collection_uid);
  });

  ipcMain.handle('datastore:request_history:list', (_event, params) => {
    const collection_uid = requireUid(params?.collection_uid, 'collection_uid');
    return listRequestHistory({
      collectionUid: collection_uid,
      limit: params?.limit,
      offset: params?.offset
    });
  });

  ipcMain.handle('datastore:request_history:get', (_event, params) => {
    const id = requireId(params?.id, 'id');
    return readRequestHistory(id);
  });

  ipcMain.handle('datastore:request_history:clear', (_event, params) => {
    const collection_uid = requireUid(params?.collection_uid, 'collection_uid');
    return clearRequestHistory(collection_uid);
  });

  ipcMain.handle('datastore:request_history:delete', (_event, params) => {
    const id = requireId(params?.id, 'id');
    return deleteRequestHistoryEntry(id);
  });

  ipcMain.handle('datastore:recent_collections:list_recent_collections', () => {
    return recentCollections.list();
  });
};

module.exports = { registerSqliteIpc };
