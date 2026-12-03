jest.mock('electron', () => ({
  ipcMain: { handle: jest.fn() }
}));

jest.mock('../services/sqlite', () => ({ getStatements: jest.fn() }));
jest.mock('../services/runner-exchange', () => ({ readRunnerExchange: jest.fn(), clearRunnerResponses: jest.fn() }));
jest.mock('../services/request-history', () => ({
  listRequestHistory: jest.fn(),
  readRequestHistory: jest.fn(),
  clearRequestHistory: jest.fn(),
  deleteRequestHistoryEntry: jest.fn()
}));
jest.mock('../services/recent-collections', () => ({ list: jest.fn() }));
jest.mock('../store/preferences', () => ({ getPreferences: () => ({ response: { maxPreviewSizeMB: 10 } }) }));

const { ipcMain } = require('electron');
const { getStatements } = require('../services/sqlite');
const { readRunnerExchange, clearRunnerResponses } = require('../services/runner-exchange');
const {
  listRequestHistory,
  readRequestHistory,
  clearRequestHistory,
  deleteRequestHistoryEntry
} = require('../services/request-history');
const recentCollections = require('../services/recent-collections');
const { registerSqliteIpc } = require('./sqlite');

describe('registerSqliteIpc', () => {
  let statements;
  let handlers;

  const invoke = (channel, ...args) => handlers.get(channel)({}, ...args);

  beforeEach(() => {
    ipcMain.handle.mockReset();
    statements = { execute: jest.fn(() => 'result') };
    getStatements.mockReturnValue(statements);
    registerSqliteIpc();
    handlers = new Map(ipcMain.handle.mock.calls);
  });

  it('registers one channel per exposed statement', () => {
    expect([...handlers.keys()]).toEqual([
      'datastore:file-index:file_index_size',
      'datastore:file-index:file_index_clear',
      'datastore:runner_responses:get_runner_response',
      'datastore:runner_responses:delete_runner_responses_for_collection',
      'datastore:request_history:list',
      'datastore:request_history:get',
      'datastore:request_history:clear',
      'datastore:request_history:delete',
      'datastore:recent_collections:list_recent_collections'
    ]);
  });

  it('reads the file index size', () => {
    expect(invoke('datastore:file-index:file_index_size')).toBe('result');
    expect(statements.execute).toHaveBeenCalledWith('file_index_size');
  });

  it('clears the file index', () => {
    expect(invoke('datastore:file-index:file_index_clear')).toBe('result');
    expect(statements.execute).toHaveBeenCalledWith('file_index_clear');
  });

  it('looks the statements up on every call', () => {
    const replacement = { execute: jest.fn(() => 'replacement') };
    getStatements.mockReturnValue(replacement);

    expect(invoke('datastore:file-index:file_index_size')).toBe('replacement');
    expect(statements.execute).not.toHaveBeenCalled();
  });

  it('surfaces the error when the database is unavailable', () => {
    getStatements.mockReturnValue({
      execute: () => {
        throw new Error('The database is unavailable, cannot run statement "file_index_size"');
      }
    });

    expect(() => invoke('datastore:file-index:file_index_size')).toThrow('The database is unavailable');
  });

  describe('get_runner_response', () => {
    const channel = 'datastore:runner_responses:get_runner_response';

    beforeEach(() => {
      readRunnerExchange.mockReset().mockResolvedValue('exchange');
    });

    it('returns the exchange rebuilt from the row and its files', async () => {
      expect(await invoke(channel, { request_uid: 'run-1', extra: 'ignored' })).toBe('exchange');
      expect(readRunnerExchange).toHaveBeenCalledWith('run-1', 10);
    });

    it('forwards the max preview size the renderer asks for', async () => {
      await invoke(channel, { request_uid: 'run-1', max_preview_size_mb: 3 });
      expect(readRunnerExchange).toHaveBeenCalledWith('run-1', 3);
    });

    it('caps the max preview size at 500 MB', async () => {
      await invoke(channel, { request_uid: 'run-1', max_preview_size_mb: 2048 });
      expect(readRunnerExchange).toHaveBeenCalledWith('run-1', 500);
    });

    it.each([undefined, null, '5', 'abc', 0, -1, NaN, Infinity])('uses the stored preference when the renderer sends %p', async (size) => {
      await invoke(channel, { request_uid: 'run-1', max_preview_size_mb: size });
      expect(readRunnerExchange).toHaveBeenCalledWith('run-1', 10);
    });

    it.each([undefined, {}, { request_uid: '' }, { request_uid: 42 }, { request_uid: { id: 'x' } }])(
      'rejects %p without touching the database',
      (params) => {
        expect(() => invoke(channel, params)).toThrow('request_uid must be a non-empty string');
        expect(readRunnerExchange).not.toHaveBeenCalled();
      }
    );
  });

  describe('delete_runner_responses_for_collection', () => {
    const channel = 'datastore:runner_responses:delete_runner_responses_for_collection';

    beforeEach(() => {
      clearRunnerResponses.mockReset().mockResolvedValue(undefined);
    });

    it('clears the rows and their files by collection uid only', async () => {
      await invoke(channel, { collection_uid: 'col-1', extra: 'ignored' });
      expect(clearRunnerResponses).toHaveBeenCalledWith('col-1');
    });

    it.each([undefined, {}, { collection_uid: '' }, { collection_uid: 42 }])(
      'rejects %p without touching the database',
      (params) => {
        expect(() => invoke(channel, params)).toThrow('collection_uid must be a non-empty string');
        expect(clearRunnerResponses).not.toHaveBeenCalled();
      }
    );
  });

  describe('request history', () => {
    beforeEach(() => {
      listRequestHistory.mockReset().mockReturnValue([]);
      readRequestHistory.mockReset().mockResolvedValue(null);
      clearRequestHistory.mockReset().mockResolvedValue(undefined);
      deleteRequestHistoryEntry.mockReset().mockResolvedValue(undefined);
    });

    it('lists history for a collection and forwards pagination', async () => {
      await invoke('datastore:request_history:list', { collection_uid: 'col-1', limit: 20, offset: 40 });
      expect(listRequestHistory).toHaveBeenCalledWith({ collectionUid: 'col-1', limit: 20, offset: 40 });
    });

    it.each([undefined, {}, { collection_uid: '' }, { collection_uid: 42 }])(
      'rejects list %p without touching the database',
      (params) => {
        expect(() => invoke('datastore:request_history:list', params)).toThrow('collection_uid must be a non-empty string');
        expect(listRequestHistory).not.toHaveBeenCalled();
      }
    );

    it('reads a single entry by id', async () => {
      await invoke('datastore:request_history:get', { id: 7 });
      expect(readRequestHistory).toHaveBeenCalledWith(7);
    });

    it.each([undefined, {}, { id: 0 }, { id: -1 }, { id: '7' }, { id: 1.5 }])(
      'rejects get %p without touching the database',
      (params) => {
        expect(() => invoke('datastore:request_history:get', params)).toThrow('id must be a positive integer');
        expect(readRequestHistory).not.toHaveBeenCalled();
      }
    );

    it('clears history for a collection', async () => {
      await invoke('datastore:request_history:clear', { collection_uid: 'col-1' });
      expect(clearRequestHistory).toHaveBeenCalledWith('col-1');
    });

    it('deletes a single entry', async () => {
      await invoke('datastore:request_history:delete', { id: 9 });
      expect(deleteRequestHistoryEntry).toHaveBeenCalledWith(9);
    });
  });

  describe('list_recent_collections', () => {
    const channel = 'datastore:recent_collections:list_recent_collections';

    beforeEach(() => {
      recentCollections.list.mockReset();
    });

    it('returns the rows the service lists, ignoring what the window sends', () => {
      const rows = [
        { path: '/projects/orders', name: 'Orders API', usedAt: 2, lastEvent: 'opened' },
        { path: '/projects/users', name: 'Users API', usedAt: 1, lastEvent: 'closed' }
      ];
      recentCollections.list.mockReturnValue(rows);

      expect(invoke(channel, { max_rows: 1000 })).toBe(rows);
      expect(recentCollections.list).toHaveBeenCalledWith();
    });

    it('surfaces the error when the rows cannot be read', () => {
      recentCollections.list.mockImplementation(() => {
        throw new Error('The database is unavailable, cannot run statement "list_recent_collections"');
      });

      expect(() => invoke(channel)).toThrow('The database is unavailable');
    });
  });
});
