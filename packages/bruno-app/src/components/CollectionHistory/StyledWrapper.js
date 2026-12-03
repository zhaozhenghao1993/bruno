import styled from 'styled-components';

const StyledWrapper = styled.div`
  display: flex;
  height: 100%;
  overflow: hidden;

  .history-list-pane {
    display: flex;
    flex-direction: column;
    width: 360px;
    min-width: 300px;
    max-width: 46%;
    border-right: 1px solid ${(props) => props.theme.workspace.border};
    overflow: hidden;
  }

  .history-pane-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 10px 12px;
    border-bottom: 1px solid ${(props) => props.theme.workspace.border};
  }

  .history-pane-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 600;
    color: ${(props) => props.theme.text};
  }

  .history-count {
    font-size: ${(props) => props.theme.font.size.sm};
    color: ${(props) => props.theme.colors.text.muted};
    font-weight: 400;
  }

  .history-pane-actions {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 5px;
    border: none;
    border-radius: ${(props) => props.theme.border.radius.sm};
    background: transparent;
    color: ${(props) => props.theme.colors.text.subtext0};
    cursor: pointer;

    &:hover:not(:disabled) {
      background: ${(props) => props.theme.dropdown.hoverBg};
      color: ${(props) => props.theme.text};
    }

    &:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
  }

  .history-list {
    flex: 1;
    overflow-y: auto;
  }

  .history-row {
    display: block;
    width: 100%;
    padding: 9px 12px;
    border: none;
    border-bottom: 1px solid ${(props) => props.theme.workspace.border};
    background: transparent;
    text-align: left;
    cursor: pointer;

    &:hover {
      background: ${(props) => props.theme.dropdown.hoverBg};
    }

    &.active {
      background: ${(props) => props.theme.dropdown.hoverBg};
      box-shadow: inset 2px 0 0 ${(props) => props.theme.primary.solid};
    }
  }

  .history-row-top {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .history-row-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: ${(props) => props.theme.font.size.sm};
    color: ${(props) => props.theme.text};
  }

  .history-row-time {
    flex-shrink: 0;
    font-size: 11px;
    color: ${(props) => props.theme.colors.text.muted};
  }

  .history-row-bottom {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 3px;
    min-width: 0;
  }

  .history-row-url {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 11px;
    color: ${(props) => props.theme.colors.text.subtext2};
  }

  .history-row-meta {
    flex-shrink: 0;
    font-size: 11px;
    color: ${(props) => props.theme.colors.text.muted};
  }

  .method {
    flex-shrink: 0;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.02em;
    text-transform: uppercase;
    min-width: 40px;
    color: ${(props) => props.theme.colors.text.subtext1};
  }

  .method-post,
  .method-put,
  .method-patch {
    color: ${(props) => props.theme.colors.text.warning};
  }

  .method-delete {
    color: ${(props) => props.theme.colors.text.danger};
  }

  .status {
    flex-shrink: 0;
    font-size: 11px;
    font-weight: 600;
  }

  .status-ok {
    color: ${(props) => props.theme.colors.text.green};
  }

  .status-warn {
    color: ${(props) => props.theme.colors.text.warning};
  }

  .status-error {
    color: ${(props) => props.theme.colors.text.danger};
  }

  .history-detail-pane {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .history-detail-header {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 12px 16px 8px;
    border-bottom: 1px solid ${(props) => props.theme.workspace.border};
  }

  .history-detail-title-row {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .history-detail-name {
    font-weight: 600;
    color: ${(props) => props.theme.text};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .history-detail-url {
    font-size: ${(props) => props.theme.font.size.sm};
    color: ${(props) => props.theme.colors.text.subtext2};
    word-break: break-all;
  }

  .history-detail-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 14px;
    font-size: 11px;
    color: ${(props) => props.theme.colors.text.muted};
  }

  .history-detail-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-left: auto;
  }

  .link-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 8px;
    border: 1px solid ${(props) => props.theme.input.border};
    border-radius: ${(props) => props.theme.border.radius.sm};
    background: ${(props) => props.theme.input.bg};
    color: ${(props) => props.theme.text};
    font-size: ${(props) => props.theme.font.size.sm};
    cursor: pointer;

    &:hover:not(:disabled) {
      background: ${(props) => props.theme.dropdown.hoverBg};
    }

    &:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  }

  .history-detail-tabs {
    display: flex;
    align-items: center;
    gap: 0;
    padding: 0 16px;
    border-bottom: 1px solid ${(props) => props.theme.workspace.border};
  }

  .history-tab {
    padding: 7px 0;
    margin-right: ${(props) => props.theme.tabs.marginRight};
    border-bottom: 2px solid transparent;
    font-size: ${(props) => props.theme.font.size.sm};
    color: ${(props) => props.theme.colors.text.subtext0};
    cursor: pointer;

    &.active {
      color: ${(props) => props.theme.tabs.active.color};
      font-weight: ${(props) => props.theme.tabs.active.fontWeight};
      border-bottom-color: ${(props) => props.theme.tabs.active.border};
    }
  }

  .history-detail-body {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }

  .history-empty,
  .history-placeholder {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    height: 100%;
    padding: 24px;
    text-align: center;
    color: ${(props) => props.theme.colors.text.muted};
    font-size: ${(props) => props.theme.font.size.sm};
  }

  .history-error {
    color: ${(props) => props.theme.colors.text.danger};
  }

  .history-notice {
    margin: 12px 16px;
    padding: 8px 10px;
    border-radius: ${(props) => props.theme.border.radius.sm};
    background: ${(props) => props.theme.dropdown.hoverBg};
    color: ${(props) => props.theme.colors.text.subtext2};
    font-size: ${(props) => props.theme.font.size.sm};
  }

  .history-loading {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    color: ${(props) => props.theme.colors.text.muted};
  }
`;

export default StyledWrapper;
