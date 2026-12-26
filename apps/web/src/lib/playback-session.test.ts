import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseNativePlaybackSession, restoreWatchPath } from './playback-session';

test('inactive or id-less native sessions are ignored', () => {
  assert.equal(parseNativePlaybackSession(null), null);
  assert.equal(parseNativePlaybackSession({ active: false, videoId: 'dQw4w9WgXcQ' }), null);
  assert.equal(parseNativePlaybackSession({ active: true, videoId: '   ' }), null);
  assert.equal(parseNativePlaybackSession({ active: true }), null);
});

test('active native sessions keep the video, audio track and position', () => {
  assert.deepEqual(
    parseNativePlaybackSession({
      active: true,
      playing: true,
      videoId: ' dQw4w9WgXcQ ',
      audioId: ' 140 ',
      title: 'Test video',
      channel: 'Test channel',
      positionSeconds: 42.5,
      durationSeconds: 120,
    }),
    {
      active: true,
      playing: true,
      videoId: 'dQw4w9WgXcQ',
      audioId: '140',
      title: 'Test video',
      channel: 'Test channel',
      positionSeconds: 42.5,
      durationSeconds: 120,
    },
  );
  assert.deepEqual(
    parseNativePlaybackSession({
      active: true,
      playing: false,
      videoId: 'dQw4w9WgXcQ',
      audioId: '',
      positionSeconds: Number.NaN,
      durationSeconds: -3,
    }),
    {
      active: true,
      playing: false,
      videoId: 'dQw4w9WgXcQ',
      audioId: null,
      title: '',
      channel: '',
      positionSeconds: 0,
      durationSeconds: 0,
    },
  );
});

test('only a root launch is redirected to the restored watch page', () => {
  const session = parseNativePlaybackSession({
    active: true,
    playing: true,
    videoId: 'dQw4w9WgXcQ',
  });
  assert.equal(restoreWatchPath('/', session), '/watch/dQw4w9WgXcQ');
  assert.equal(restoreWatchPath('/index.html', session), '/watch/dQw4w9WgXcQ');
  assert.equal(restoreWatchPath('/watch/other', session), null);
  assert.equal(restoreWatchPath('/results', session), null);
  assert.equal(restoreWatchPath('/', null), null);
  assert.ok(session);
  assert.equal(restoreWatchPath('/', { ...session, videoId: 'a/b c' }), '/watch/a%2Fb%20c');
});
