import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { ThemeProvider } from 'styled-components';
import themes from 'themes/index';
import CollectionHistory from './index';

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() }
}));

jest.mock('components/Modal', () => ({
  __esModule: true,
  default: (props) => (
    <div data-testid="mock-modal">
      <button data-testid="modal-confirm" onClick={props.handleConfirm}>
        {props.confirmText}
      </button>
      <button data-testid="modal-cancel" onClick={props.handleCancel}>
        Cancel
      </button>
    </div>
  )
}));

jest.mock('components/ResponsePane/QueryResponse', () => ({
  __esModule: true,
  default: () => <div data-testid="query-response" />
}));

jest.mock('components/ResponsePane/ResponseHeaders', () => ({
  __esModule: true,
  default: () => <div data-testid="response-headers" />
}));

jest.mock('components/ResponsePane/RunnerTimeline', () => ({
  __esModule: true,
  default: () => <div data-testid="runner-timeline" />
}));

const nowInSeconds = Math.floor(Date.now() / 1000);

const ENTRIES = [
  {
    id: 2,
    collection_uid: 'col-1',
    item_uid: 'req-create',
    item_name: 'Create user',
    item_type: 'http-request',
    method: 'POST',
    url: 'https://example.com/users',
    status: '201',
    status_text: 'Created',
    duration: 34,
    size: 120,
    created_at: nowInSeconds - 30
  },
  {
    id: 1,
    collection_uid: 'col-1',
    item_uid: 'req-list',
    item_name: 'List users',
    item_type: 'http-request',
    method: 'GET',
    url: 'https://example.com/users?page=1',
    status: '200',
    status_text: 'OK',
    duration: 12,
    size: 80,
    created_at: nowInSeconds - 120
  }
];

const buildDetail = (entry) => ({
  id: entry.id,
  collectionUid: entry.collection_uid,
  itemUid: entry.item_uid,
  itemName: entry.item_name,
  itemType: entry.item_type,
  method: entry.method,
  url: entry.url,
  status: entry.status,
  statusText: entry.status_text,
  duration: entry.duration,
  size: entry.size,
  createdAt: entry.created_at,
  requestSent: { method: entry.method, url: entry.url, headers: {} },
  responseReceived: {
    status: Number(entry.status),
    statusText: entry.status_text,
    headers: { 'content-type': 'application/json' },
    data: { ok: true },
    dataBuffer: Buffer.from('{"ok":true}').toString('base64')
  }
});

const renderHistory = () => {
  const store = configureStore({
    reducer: {
      collections: (state = { collections: [] }) => state
    }
  });

  return render(
    <Provider store={store}>
      <ThemeProvider theme={themes.light}>
        <CollectionHistory collectionUid="col-1" />
      </ThemeProvider>
    </Provider>
  );
};

describe('CollectionHistory', () => {
  let invoke;

  beforeEach(() => {
    invoke = jest.fn((channel, params) => {
      if (channel === 'datastore:request_history:list') return Promise.resolve(ENTRIES);
      if (channel === 'datastore:request_history:get') {
        const entry = ENTRIES.find((row) => row.id === params.id);
        return Promise.resolve(entry ? buildDetail(entry) : null);
      }
      if (channel === 'datastore:request_history:clear') return Promise.resolve();
      if (channel === 'datastore:request_history:delete') return Promise.resolve();
      return Promise.resolve(null);
    });

    window.ipcRenderer = { invoke };
  });

  it('renders the stored entries and loads the newest entry by default', async () => {
    renderHistory();

    expect(await screen.findByText('Create user')).toBeInTheDocument();
    expect(screen.getByText('List users')).toBeInTheDocument();

    await waitFor(() => {
      expect(invoke).toHaveBeenCalledWith('datastore:request_history:get', { id: 2 });
    });

    expect(screen.getByTestId('query-response')).toBeInTheDocument();
  });

  it('loads the selected entry when a row is clicked', async () => {
    renderHistory();

    await screen.findByText('Create user');
    fireEvent.click(screen.getByTestId('history-row-1'));

    await waitFor(() => {
      expect(invoke).toHaveBeenCalledWith('datastore:request_history:get', { id: 1 });
    });
  });

  it('switches between response, headers and timeline tabs', async () => {
    renderHistory();

    await screen.findByTestId('query-response');
    fireEvent.click(screen.getByText('Headers'));
    expect(screen.getByTestId('response-headers')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Timeline'));
    expect(screen.getByTestId('runner-timeline')).toBeInTheDocument();
  });

  it('clears the collection history from the clear confirmation', async () => {
    renderHistory();

    await screen.findByText('Create user');
    fireEvent.click(screen.getByLabelText('Clear history'));
    fireEvent.click(screen.getByTestId('modal-confirm'));

    await waitFor(() => {
      expect(invoke).toHaveBeenCalledWith('datastore:request_history:clear', { collection_uid: 'col-1' });
    });

    expect(await screen.findByTestId('history-empty')).toBeInTheDocument();
  });

  it('deletes a single entry', async () => {
    renderHistory();

    await screen.findByText('Create user');
    fireEvent.click(screen.getByTestId('history-delete-1'));

    await waitFor(() => {
      expect(invoke).toHaveBeenCalledWith('datastore:request_history:delete', { id: 1 });
    });

    expect(screen.queryByText('List users')).not.toBeInTheDocument();
  });

  it('shows the empty state when the collection has no history', async () => {
    invoke.mockImplementation(() => Promise.resolve([]));
    renderHistory();

    expect(await screen.findByTestId('history-empty')).toBeInTheDocument();
    expect(screen.getByTestId('history-detail-placeholder')).toBeInTheDocument();
  });
});
