import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import {
  IconHistory,
  IconRefresh,
  IconTrash,
  IconExternalLink,
  IconLoader2,
  IconAlertTriangle
} from '@tabler/icons';

import Modal from 'components/Modal';
import QueryResponse from 'components/ResponsePane/QueryResponse';
import ResponseHeaders from 'components/ResponsePane/ResponseHeaders';
import RunnerTimeline from 'components/ResponsePane/RunnerTimeline';
import { addTab } from 'providers/ReduxStore/slices/tabs';
import { findCollectionByUid, findItemInCollection } from 'utils/collections';
import useRequestHistory from 'hooks/useRequestHistory';
import StyledWrapper from './StyledWrapper';

const METHOD_CLASS = {
  GET: 'method-get',
  POST: 'method-post',
  PUT: 'method-put',
  PATCH: 'method-patch',
  DELETE: 'method-delete',
  HEAD: 'method-head',
  OPTIONS: 'method-options'
};

const formatRelativeTime = (createdAtInSeconds) => {
  const timestamp = Number(createdAtInSeconds) * 1000;
  if (!Number.isFinite(timestamp)) return '';

  const diff = Date.now() - timestamp;
  if (diff < 45 * 1000) return 'just now';
  if (diff < 60 * 60 * 1000) return `${Math.max(1, Math.round(diff / 60000))}m ago`;
  if (diff < 24 * 60 * 60 * 1000) return `${Math.round(diff / 3600000)}h ago`;
  if (diff < 7 * 24 * 60 * 60 * 1000) return `${Math.round(diff / 86400000)}d ago`;

  return new Date(timestamp).toLocaleDateString();
};

const formatAbsoluteTime = (createdAtInSeconds) => {
  const timestamp = Number(createdAtInSeconds) * 1000;
  if (!Number.isFinite(timestamp)) return '';
  return new Date(timestamp).toLocaleString();
};

const formatBytes = (bytes) => {
  const size = Number(bytes);
  if (!Number.isFinite(size) || size < 0) return '';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};

const getStatusClass = (status) => {
  const code = Number(status);
  if (!Number.isFinite(code)) return 'status-error';
  if (code >= 200 && code < 300) return 'status-ok';
  if (code >= 300 && code < 400) return 'status-warn';
  return 'status-error';
};

const getDisplayName = (entry) => {
  const name = entry?.itemName ?? entry?.item_name;
  if (name) return name;
  if (entry?.url) {
    try {
      const { pathname } = new URL(entry.url);
      return pathname || entry.url;
    } catch {
      return entry.url;
    }
  }
  return 'Untitled request';
};

const CollectionHistory = ({ collectionUid }) => {
  const dispatch = useDispatch();
  const collection = useSelector((state) => findCollectionByUid(state.collections.collections, collectionUid));
  const { entries, loading, error, refresh, clear, removeEntry } = useRequestHistory(collectionUid);

  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);
  const [activeTab, setActiveTab] = useState('response');
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // A response is appended to collection.timeline every time a request
  // completes; use its length as a cheap signal to reload the history list.
  const timelineLength = collection?.timeline?.length ?? 0;
  useEffect(() => {
    if (timelineLength === 0) return;
    refresh();
  }, [timelineLength, refresh]);

  useEffect(() => {
    if (!entries.length) {
      setSelectedId(null);
      return;
    }

    if (!selectedId || !entries.some((entry) => entry.id === selectedId)) {
      setSelectedId(entries[0].id);
    }
  }, [entries, selectedId]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      setDetailError(null);
      return;
    }

    let active = true;
    setDetailLoading(true);
    setDetailError(null);

    window.ipcRenderer
      .invoke('datastore:request_history:get', { id: selectedId })
      .then((result) => {
        if (active) setDetail(result);
      })
      .catch((err) => {
        if (!active) return;
        console.error('Failed to load request history entry', err);
        setDetailError(err);
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedId]);

  const requestItem = useMemo(() => {
    if (!detail?.itemUid || !collection) return null;
    return findItemInCollection(collection, detail.itemUid);
  }, [collection, detail?.itemUid]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  }, [refresh]);

  const handleClear = useCallback(async () => {
    try {
      await clear();
      setDetail(null);
      setSelectedId(null);
      setShowClearConfirm(false);
      toast.success('History cleared');
    } catch (err) {
      console.error('Failed to clear request history', err);
      toast.error('Failed to clear history');
    }
  }, [clear]);

  const handleDelete = useCallback(
    async (event, id) => {
      event.stopPropagation();
      try {
        await removeEntry(id);
        if (id === selectedId) {
          setSelectedId(null);
          setDetail(null);
        }
      } catch (err) {
        console.error('Failed to delete history entry', err);
        toast.error('Failed to delete history entry');
      }
    },
    [removeEntry, selectedId]
  );

  const handleOpenRequest = useCallback(() => {
    if (!requestItem) {
      toast.error('This request no longer exists in the collection');
      return;
    }

    dispatch(
      addTab({
        uid: requestItem.uid,
        collectionUid,
        type: requestItem.type,
        pathname: requestItem.pathname
      })
    );
  }, [collectionUid, dispatch, requestItem]);

  const syntheticItem = useMemo(
    () => (detail
      ? {
          uid: `request-history-${detail.id}`,
          type: detail.itemType,
          request: detail.requestSent,
          requestSent: detail.requestSent,
          response: detail.responseReceived
        }
      : null),
    [detail]
  );

  const renderDetailTab = () => {
    if (!detail || !syntheticItem || !detail.responseReceived) {
      return (
        <div className="history-placeholder">
          <IconAlertTriangle size={18} />
          <span>No response was stored for this entry.</span>
        </div>
      );
    }

    if (activeTab === 'headers') {
      return <ResponseHeaders headers={detail.responseReceived.headers || {}} item={syntheticItem} />;
    }

    if (activeTab === 'timeline') {
      return (
        <RunnerTimeline
          request={detail.requestSent}
          response={detail.responseReceived}
          item={syntheticItem}
          collection={collection}
        />
      );
    }

    if (detail.responseReceived.isDownloadOnly) {
      return (
        <div className="history-notice">
          The response body is too large to preview. It is still available in the record.
        </div>
      );
    }

    return (
      <QueryResponse
        item={syntheticItem}
        collection={collection}
        data={detail.responseReceived.data}
        dataBuffer={detail.responseReceived.dataBuffer}
        headers={detail.responseReceived.headers}
        error={detail.responseReceived.error}
        disableRunEventListener
      />
    );
  };

  return (
    <StyledWrapper>
      {showClearConfirm && (
        <Modal
          size="sm"
          title="Clear request history"
          confirmText="Clear"
          handleConfirm={handleClear}
          handleCancel={() => setShowClearConfirm(false)}
        >
          <div className="text-sm">
            This will permanently remove the request history for this collection. This action cannot be undone.
          </div>
        </Modal>
      )}

      <div className="history-list-pane">
        <div className="history-pane-header">
          <div className="history-pane-title">
            <IconHistory size={16} strokeWidth={1.5} />
            <span>History</span>
            <span className="history-count">{entries.length > 0 ? `${entries.length}` : ''}</span>
          </div>
          <div className="history-pane-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={handleRefresh}
              disabled={refreshing}
              title="Refresh history"
              aria-label="Refresh history"
            >
              <IconRefresh size={15} strokeWidth={1.5} className={refreshing ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setShowClearConfirm(true)}
              disabled={!entries.length}
              title="Clear history"
              aria-label="Clear history"
            >
              <IconTrash size={15} strokeWidth={1.5} />
            </button>
          </div>
        </div>

        <div className="history-list">
          {loading && !entries.length ? (
            <div className="history-loading" data-testid="history-loading">
              <IconLoader2 size={18} className="animate-spin" />
            </div>
          ) : null}

          {!loading && error ? (
            <div className="history-empty history-error">Failed to load history.</div>
          ) : null}

          {!loading && !error && !entries.length ? (
            <div className="history-empty" data-testid="history-empty">
              <IconHistory size={22} strokeWidth={1.25} />
              <span>No requests yet. Send a request and it will show up here.</span>
            </div>
          ) : null}

          {entries.map((entry) => (
            <div
              key={entry.id}
              className={`history-row ${entry.id === selectedId ? 'active' : ''}`}
              role="button"
              tabIndex={0}
              onClick={() => setSelectedId(entry.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  setSelectedId(entry.id);
                }
              }}
              data-testid={`history-row-${entry.id}`}
            >
              <div className="history-row-top">
                <span className={`method ${METHOD_CLASS[String(entry.method || '').toUpperCase()] || ''}`}>
                  {entry.method || '—'}
                </span>
                <span className="history-row-name" title={getDisplayName(entry)}>
                  {getDisplayName(entry)}
                </span>
                <span className="history-row-time" title={formatAbsoluteTime(entry.created_at)}>
                  {formatRelativeTime(entry.created_at)}
                </span>
              </div>
              <div className="history-row-bottom">
                <span className="history-row-url" title={entry.url || ''}>
                  {entry.url}
                </span>
                <span className={`status ${getStatusClass(entry.status)}`}>{entry.status ?? '—'}</span>
                <span className="history-row-meta">{formatBytes(entry.size)}</span>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={(event) => handleDelete(event, entry.id)}
                  title="Delete entry"
                  aria-label="Delete entry"
                  data-testid={`history-delete-${entry.id}`}
                >
                  <IconTrash size={13} strokeWidth={1.5} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="history-detail-pane">
        {detailLoading ? (
          <div className="history-placeholder">
            <IconLoader2 size={20} className="animate-spin" />
          </div>
        ) : null}

        {!detailLoading && detailError ? (
          <div className="history-placeholder history-error">Failed to load this entry.</div>
        ) : null}

        {!detailLoading && !detailError && !detail ? (
          <div className="history-placeholder" data-testid="history-detail-placeholder">
            <IconHistory size={24} strokeWidth={1.25} />
            <span>Select a request to inspect its response.</span>
          </div>
        ) : null}

        {!detailLoading && !detailError && detail ? (
          <>
            <div className="history-detail-header">
              <div className="history-detail-title-row">
                <span className={`method ${METHOD_CLASS[String(detail.method || '').toUpperCase()] || ''}`}>
                  {detail.method || '—'}
                </span>
                <span className="history-detail-name">{getDisplayName(detail)}</span>
                <span className={`status ${getStatusClass(detail.status)}`}>
                  {detail.status} {detail.statusText || ''}
                </span>
                <div className="history-detail-actions">
                  <button
                    type="button"
                    className="link-btn"
                    onClick={handleOpenRequest}
                    disabled={!requestItem}
                    title={requestItem ? 'Open request in a tab' : 'This request no longer exists'}
                  >
                    <IconExternalLink size={13} strokeWidth={1.5} />
                    <span>Open request</span>
                  </button>
                </div>
              </div>
              <div className="history-detail-url">{detail.url}</div>
              <div className="history-detail-meta">
                <span>{formatAbsoluteTime(detail.createdAt)}</span>
                <span>{formatRelativeTime(detail.createdAt)}</span>
                {detail.duration !== null && detail.duration !== undefined ? <span>{detail.duration} ms</span> : null}
                {detail.size !== null && detail.size !== undefined ? <span>{formatBytes(detail.size)}</span> : null}
              </div>
            </div>

            <div className="history-detail-tabs" role="tablist">
              <div
                className={`history-tab ${activeTab === 'response' ? 'active' : ''}`}
                role="tab"
                onClick={() => setActiveTab('response')}
              >
                Response
              </div>
              <div
                className={`history-tab ${activeTab === 'headers' ? 'active' : ''}`}
                role="tab"
                onClick={() => setActiveTab('headers')}
              >
                Headers
              </div>
              <div
                className={`history-tab ${activeTab === 'timeline' ? 'active' : ''}`}
                role="tab"
                onClick={() => setActiveTab('timeline')}
              >
                Timeline
              </div>
            </div>

            <div className="history-detail-body">{renderDetailTab()}</div>
          </>
        ) : null}
      </div>
    </StyledWrapper>
  );
};

export default CollectionHistory;
