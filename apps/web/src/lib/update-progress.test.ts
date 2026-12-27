import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  applyDownloadProgress,
  applyDownloadReady,
  downloadPercent,
  IDLE_DOWNLOAD,
  isDownloadBusy,
  markDownloadFailed,
  startDownload,
} from './update-progress';

test('a started download is immediately busy with an unknown percentage', () => {
  const state = startDownload('0.1.8');
  assert.equal(state.phase, 'starting');
  assert.equal(isDownloadBusy(state), true);
  assert.equal(downloadPercent(state), null);
});

test('progress moves from starting through downloading to verifying', () => {
  let state = startDownload('0.1.8');
  state = applyDownloadProgress(state, { version: '0.1.8', received: 50, total: 100 });
  assert.equal(state.phase, 'downloading');
  assert.equal(downloadPercent(state), 50);
  assert.equal(isDownloadBusy(state), true);

  state = applyDownloadProgress(state, { version: '0.1.8', received: 100, total: 100 });
  assert.equal(state.phase, 'verifying');
  assert.equal(downloadPercent(state), 100);
  assert.equal(isDownloadBusy(state), true);

  state = applyDownloadReady(state, '0.1.8');
  assert.equal(state.phase, 'ready');
  assert.equal(downloadPercent(state), 100);
  assert.equal(isDownloadBusy(state), false);
  assert.equal(state.error, null);
});

test('progress with an unknown total stays an indeterminate download', () => {
  let state = startDownload('0.1.8');
  state = applyDownloadProgress(state, { version: '0.1.8', received: 2048, total: 0 });
  assert.equal(state.phase, 'downloading');
  assert.equal(downloadPercent(state), null);
  assert.equal(isDownloadBusy(state), true);
});

test('a negative progress event fails the download and frees the button', () => {
  let state = startDownload('0.1.8');
  state = applyDownloadProgress(state, { version: '0.1.8', received: 30, total: 100 });
  state = applyDownloadProgress(state, { version: '0.1.8', received: -1, total: 0 });
  assert.equal(state.phase, 'error');
  assert.equal(state.error, 'download');
  assert.equal(isDownloadBusy(state), false);
  assert.equal(downloadPercent(state), null);
});

test('a rejected start reports its own error and can be retried', () => {
  let state = startDownload('0.1.8');
  state = markDownloadFailed(state, '0.1.8', 'start');
  assert.equal(state.phase, 'error');
  assert.equal(state.error, 'start');
  assert.equal(isDownloadBusy(state), false);

  state = startDownload('0.1.8');
  assert.equal(state.phase, 'starting');
  assert.equal(state.error, null);
});

test('events for a different version do not corrupt the current download', () => {
  const state = startDownload('0.1.8');
  assert.deepEqual(
    applyDownloadProgress(state, { version: '0.1.7', received: 10, total: 100 }),
    state,
  );
  assert.deepEqual(applyDownloadReady(state, '0.1.7'), state);
  assert.deepEqual(markDownloadFailed(state, '0.1.7', 'download'), state);
});

test('late progress cannot move a ready download back to downloading', () => {
  const ready = applyDownloadReady(startDownload('0.1.8'), '0.1.8');
  assert.deepEqual(
    applyDownloadProgress(ready, { version: '0.1.8', received: 10, total: 100 }),
    ready,
  );
});

test('an idle host accepts completion events after a settings remount', () => {
  const state = applyDownloadReady(IDLE_DOWNLOAD, '0.1.8');
  assert.equal(state.phase, 'ready');
  assert.equal(state.version, '0.1.8');
});
