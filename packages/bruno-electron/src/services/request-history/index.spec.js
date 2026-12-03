const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

jest.mock('electron', () => ({
  ipcMain: { handle: jest.fn(), on: jest.fn() },
  app: {
    on: jest.fn(),
    getPath: jest.fn(() => require('node:os').tmpdir()),
    getVersion: jest.fn(() => '1.0.0')
  }
}));

jest.mock('../sqlite', () => ({
  getStatements: jest.fn(),
  getFiles: jest.fn(),
  withSecureDelete: jest.fn((callback) => callback())
}));

const EVENT_ITEM = { uid: 'item-1', name: 'Create user', type: 'http-request' };
const COLLECTION_UID = 'col-1';
const COLLECTION_PATH = '/tmp/collection';

describe('request-history service', () => {
  let getStatements;
  let getFiles;
  let opened;
  let filesDir;
  let error;
  let service;

  const responseWithBody = (body, headers = { 'content-type': 'application/json' }) => {
    const dataBuffer = Buffer.from(body);
    const { data } = jest.requireActual('../../utils/common').parseDataFromResponse({ data: dataBuffer, headers });
    return {
      status: 201,
      statusText: 'Created',
      headers,
      duration: 34,
      size: dataBuffer.length,
      data,
      dataBuffer: dataBuffer.toString('base64'),
      timeline: [],
      requestSent: {
        method: 'POST',
        url: 'https://example.com/api/users',
        headers: { 'content-type': 'application/json' },
        data: body,
        timestamp: 1700000000000
      }
    };
  };

  const store = (response, item = EVENT_ITEM) =>
    service.storeRequestHistory({
      collectionUid: COLLECTION_UID,
      collectionPath: COLLECTION_PATH,
      item,
      response
    });

  const fileRowCount = () => opened.db._db.prepare('SELECT COUNT(*) AS count FROM files').get().count;

  beforeEach(() => {
    jest.resetModules();
    ({ getStatements, getFiles } = require('../sqlite'));
    error = jest.spyOn(console, 'error').mockImplementation(() => {});

    const { createDatabase } = require('@usebruno/sqlite');
    filesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bruno-request-history-'));
    opened = createDatabase(':memory:', { filesDir, inlineMaxBytes: 64 });
    getStatements.mockReturnValue(opened.statements);
    getFiles.mockReturnValue(opened.files);

    service = require('./index');
  });

  afterEach(() => {
    error.mockRestore();
    opened.db.close();
    fs.rmSync(filesDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });

  it('stores a request and reads it back with the parsed response body', async () => {
    const response = responseWithBody('{"id":1,"name":"Ada"}');
    expect(await store(response)).toBe(true);

    const [row] = service.listRequestHistory({ collectionUid: COLLECTION_UID });
    expect(row).toMatchObject({
      collection_uid: COLLECTION_UID,
      item_uid: 'item-1',
      item_name: 'Create user',
      item_type: 'http-request',
      method: 'POST',
      url: 'https://example.com/api/users',
      status: '201',
      status_text: 'Created',
      duration: 34
    });

    const detail = await service.readRequestHistory(row.id);
    expect(detail.requestSent).toMatchObject({
      method: 'POST',
      url: 'https://example.com/api/users'
    });
    expect(detail.requestSent.dataBuffer).toBeUndefined();
    expect(detail.responseReceived.status).toBe(201);
    expect(detail.responseReceived.data).toEqual({ id: 1, name: 'Ada' });
    expect(detail.responseReceived.dataBuffer).toBe(response.dataBuffer);
  });

  it('lists the newest entries first', async () => {
    await store(responseWithBody('{"n":1}'));
    await store(responseWithBody('{"n":2}'));

    const rows = service.listRequestHistory({ collectionUid: COLLECTION_UID });
    expect(rows).toHaveLength(2);
    expect(rows[0].id).toBeGreaterThan(rows[1].id);
  });

  it('only lists entries for the requested collection', async () => {
    await store(responseWithBody('{"n":1}'));
    await service.storeRequestHistory({
      collectionUid: 'col-2',
      collectionPath: COLLECTION_PATH,
      item: EVENT_ITEM,
      response: responseWithBody('{"n":2}')
    });

    expect(service.listRequestHistory({ collectionUid: COLLECTION_UID })).toHaveLength(1);
    expect(service.countRequestHistory(COLLECTION_UID)).toBe(1);
  });

  it('stores bodies bigger than the inline threshold as files and still reads them back', async () => {
    const bigBody = JSON.stringify({ payload: 'x'.repeat(200) });
    await store(responseWithBody(bigBody));

    const [row] = service.listRequestHistory({ collectionUid: COLLECTION_UID });
    const detail = await service.readRequestHistory(row.id);
    expect(detail.responseReceived.data).toEqual(JSON.parse(bigBody));

    const stored = opened.db._db.prepare('SELECT file_name FROM files').all();
    expect(stored.some((file) => file.file_name)).toBe(true);
  });

  it('records error responses without a body', async () => {
    await store({
      status: undefined,
      error: 'connect ECONNREFUSED',
      requestSent: { method: 'GET', url: 'https://example.com/down', headers: {} }
    });

    const [row] = service.listRequestHistory({ collectionUid: COLLECTION_UID });
    expect(row.status).toBe('Error');
    expect(row.method).toBe('GET');

    const detail = await service.readRequestHistory(row.id);
    expect(detail.responseReceived.error).toBe('connect ECONNREFUSED');
  });

  it('skips cancelled requests', async () => {
    expect(await store({ error: 'Request cancelled', requestSent: { method: 'GET', url: 'https://example.com' } })).toBeNull();
    expect(service.listRequestHistory({ collectionUid: COLLECTION_UID })).toHaveLength(0);
  });

  it('clears a collection history together with its stored files', async () => {
    await store(responseWithBody('{"n":1}'));
    await store(responseWithBody('{"n":2}'));
    expect(fileRowCount()).toBeGreaterThan(0);

    await service.clearRequestHistory(COLLECTION_UID);

    expect(service.listRequestHistory({ collectionUid: COLLECTION_UID })).toHaveLength(0);
    expect(fileRowCount()).toBe(0);
  });

  it('deletes a single entry together with its stored files', async () => {
    await store(responseWithBody('{"n":1}'));
    await store(responseWithBody('{"n":2}'));

    const [latest, older] = service.listRequestHistory({ collectionUid: COLLECTION_UID });
    await service.deleteRequestHistoryEntry(older.id);

    const rows = service.listRequestHistory({ collectionUid: COLLECTION_UID });
    expect(rows.map((row) => row.id)).toEqual([latest.id]);

    expect(await service.readRequestHistory(older.id)).toBeNull();
  });

  it('lists the entries that fall outside the retention window', async () => {
    await store(responseWithBody('{"n":1}'));
    await store(responseWithBody('{"n":2}'));
    await store(responseWithBody('{"n":3}'));

    const rows = opened.statements.execute('list_request_history_ids_for_prune', {
      collection_uid: COLLECTION_UID,
      keep: 1
    });

    expect(rows).toHaveLength(2);
  });

  it('returns null for unknown entries', async () => {
    expect(await service.readRequestHistory(999999)).toBeNull();
  });
});
