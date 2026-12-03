-- name: insert_request_history :exec
INSERT INTO request_history (
  collection_uid, collection_path, item_uid, item_name, item_type,
  method, url, status, status_text, duration, size,
  request_file_id, response_file_id, body_file_id
) VALUES (
  @collection_uid, @collection_path, @item_uid, @item_name, @item_type,
  @method, @url, @status, @status_text, @duration, @size,
  @request_file_id, @response_file_id, @body_file_id
);

-- name: list_request_history :many
SELECT
  id, collection_uid, item_uid, item_name, item_type,
  method, url, status, status_text, duration, size, created_at
FROM request_history
WHERE collection_uid = @collection_uid
ORDER BY id DESC
LIMIT @limit OFFSET @offset;

-- name: count_request_history :one
SELECT COUNT(*) AS count FROM request_history WHERE collection_uid = @collection_uid;

-- name: get_request_history :one
SELECT
  request_history.id,
  request_history.collection_uid,
  request_history.item_uid,
  request_history.item_name,
  request_history.item_type,
  request_history.method,
  request_history.url,
  request_history.status,
  request_history.status_text,
  request_history.duration,
  request_history.size,
  request_history.created_at,
  request_history.request_file_id,
  request_file.data AS request_data,
  request_history.response_file_id,
  response_file.data AS response_data,
  request_history.body_file_id,
  body_file.data AS body_data,
  body_file.size AS body_size
FROM request_history
LEFT JOIN files AS request_file ON request_file.id = request_history.request_file_id
LEFT JOIN files AS response_file ON response_file.id = request_history.response_file_id
LEFT JOIN files AS body_file ON body_file.id = request_history.body_file_id
WHERE request_history.id = @id;

-- name: list_request_history_ids_for_prune :many
SELECT id FROM request_history
WHERE collection_uid = @collection_uid
ORDER BY id DESC
LIMIT -1 OFFSET @keep;

-- name: list_request_history_files_for_entry :many
SELECT request_file_id, response_file_id, body_file_id
FROM request_history
WHERE id = @id;

-- name: list_request_history_files_for_collection :many
SELECT request_file_id, response_file_id, body_file_id
FROM request_history
WHERE collection_uid = @collection_uid;

-- name: delete_request_history_entry :exec
DELETE FROM request_history WHERE id = @id;

-- name: delete_request_history_for_collection :exec
DELETE FROM request_history WHERE collection_uid = @collection_uid;
