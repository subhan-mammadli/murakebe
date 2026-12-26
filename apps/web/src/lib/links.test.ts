import assert from 'node:assert/strict';
import { test } from 'node:test';

import { contentTarget, inAppTarget, parseContentLink } from './links';

test('contentTarget sends known video links straight to the player', () => {
  assert.deepEqual(contentTarget('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), {
    kind: 'video',
    id: 'dQw4w9WgXcQ',
  });
  assert.deepEqual(contentTarget('https://youtu.be/dQw4w9WgXcQ'), {
    kind: 'video',
    id: 'dQw4w9WgXcQ',
  });
  assert.deepEqual(contentTarget('https://www.youtube.com/shorts/dQw4w9WgXcQ'), {
    kind: 'video',
    id: 'dQw4w9WgXcQ',
  });
  assert.deepEqual(contentTarget('https://www.youtube.com/playlist?list=PL123'), {
    kind: 'playlist',
    id: 'PL123',
  });
});

test('contentTarget keeps single TikTok and Instagram posts in the clean external page', () => {
  assert.deepEqual(contentTarget('https://www.tiktok.com/@user/video/1234567890'), {
    kind: 'external',
    platform: 'tiktok',
    url: 'https://www.tiktok.com/@user/video/1234567890',
  });
  assert.deepEqual(contentTarget('https://www.instagram.com/reel/AbC_123/'), {
    kind: 'external',
    platform: 'instagram',
    url: 'https://www.instagram.com/reel/AbC_123/',
  });
  // http content links are normalised to https by parseContentLink.
  assert.deepEqual(contentTarget('http://instagram.com/p/AbC_123/'), {
    kind: 'external',
    platform: 'instagram',
    url: 'https://instagram.com/p/AbC_123/',
  });
});

test('contentTarget falls back to the in-app browser for any other web page', () => {
  assert.deepEqual(contentTarget('https://example.com/some/page?x=1'), {
    kind: 'browser',
    url: 'https://example.com/some/page?x=1',
  });
  assert.deepEqual(contentTarget('  http://news.ycombinator.com/  '), {
    kind: 'browser',
    url: 'http://news.ycombinator.com/',
  });
  // Profiles and feeds are not single posts, so they stay in the overlay too.
  assert.equal(contentTarget('https://www.tiktok.com/@user')?.kind, 'browser');
  assert.equal(contentTarget('https://www.instagram.com/explore/')?.kind, 'browser');
});

test('contentTarget rejects non-web links', () => {
  assert.equal(contentTarget(''), null);
  assert.equal(contentTarget('not a url'), null);
  assert.equal(contentTarget('javascript:alert(1)'), null);
  assert.equal(contentTarget('file:///etc/hosts'), null);
  assert.equal(contentTarget('mailto:someone@example.com'), null);
  assert.equal(contentTarget('tel:+901234567890'), null);
});

test('inAppTarget returns router paths and encodes external browser URLs', () => {
  assert.equal(
    inAppTarget('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42'),
    '/watch/dQw4w9WgXcQ',
  );
  assert.equal(inAppTarget('https://www.youtube.com/playlist?list=PL123'), '/playlist/PL123');
  assert.equal(
    inAppTarget('https://www.tiktok.com/@user/video/1234567890'),
    `/external?url=${encodeURIComponent('https://www.tiktok.com/@user/video/1234567890')}`,
  );
  assert.equal(
    inAppTarget('https://example.com/a?b=1&c=2'),
    `/browser?url=${encodeURIComponent('https://example.com/a?b=1&c=2')}`,
  );
  assert.equal(inAppTarget('javascript:alert(1)'), null);
});

test('parseContentLink still recognises bare ids and leaves other text alone', () => {
  assert.deepEqual(parseContentLink('dQw4w9WgXcQ'), { kind: 'video', id: 'dQw4w9WgXcQ' });
  assert.equal(parseContentLink('how to focus'), null);
});
