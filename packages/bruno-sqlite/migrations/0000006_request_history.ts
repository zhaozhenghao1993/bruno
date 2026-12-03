export const up = (): string => {
  return `
    CREATE TABLE request_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      collection_uid TEXT NOT NULL,
      collection_path TEXT,
      item_uid TEXT,
      item_name TEXT,
      item_type TEXT,
      method TEXT,
      url TEXT,
      status TEXT,
      status_text TEXT,
      duration INTEGER,
      size INTEGER,
      request_file_id INTEGER REFERENCES files(id),
      response_file_id INTEGER REFERENCES files(id),
      body_file_id INTEGER REFERENCES files(id),
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE INDEX idx_request_history_collection
      ON request_history(collection_uid, id DESC);
  `;
};

export const down = (): string => {
  return `
    DROP INDEX IF EXISTS idx_request_history_collection;
    DROP TABLE IF EXISTS request_history;
  `;
};
