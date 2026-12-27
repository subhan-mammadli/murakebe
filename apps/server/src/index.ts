import { createReadStream, existsSync } from 'node:fs';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import {
  BLOCK_RULES_HEADER,
  BLOCKED_CHANNELS_HEADER,
  FILTERED_ERROR,
  type Language,
  LanguageSchema,
  type SearchDuration,
  SearchDurationSchema,
  type SearchWhen,
  SearchWhenSchema,
} from '@murakebe/shared';
import Fastify, { type FastifyRequest } from 'fastify';
import {
  contentDisposition,
  normalizeAudioBitrate,
  normalizeDownloadHeight,
  prepareDownload,
} from './download.js';
import {
  externalMediaHeaders,
  getExternalMedia,
  normalizeExternalUrl,
  resolveExternal,
} from './external.js';
import {
  channelProfileFromPage,
  channelsFromHeader,
  channelVerdict,
  classifyChannelPage,
  filterChannelPage,
  filterChannelSearch,
  filterPlaylist,
  filterPlaylistSearch,
  filterSearchResponse,
  isExternalBlocked,
  isPlaylistBlockedForRequest,
  isResultBlocked,
  isVideoBlockedForRequest,
  isVideoIdBlocked,
  rememberChannelProfile,
  rememberVideo,
  rulesFromHeader,
} from './filter.js';
import { InvalidContinuationError } from './pagination.js';
import { matchesDuration, searchWithYtDlp } from './search-fallback.js';
import {
  getManifest,
  getStreamInfo,
  getSubtitleVtt,
  getYtDlpVersion,
  proxyMedia,
  StreamUnavailableError,
} from './stream.js';
import { getToolStatus, scheduleYtDlpUpdate, updateYtDlp } from './tools.js';
import {
  getChannel,
  getChannelVideos,
  getPlaylist,
  getVideo,
  isChannelId,
  isPlaylistId,
  isVideoId,
  searchChannels,
  searchPlaylists,
  searchVideos,
} from './youtube.js';

const VERSION = '0.1.9';
const HOST = process.env.HOST ?? '127.0.0.1';
const PORT = Number(process.env.PORT ?? 8787);

/** Unknown or missing languages fall back to English instead of failing. */
function readLanguage(query: unknown): Language {
  const value = (query as { lang?: unknown } | null | undefined)?.lang;
  const parsed = LanguageSchema.safeParse(value);
  return parsed.success ? parsed.data : 'en';
}

/** Continuation tokens are opaque; anything but a short string is ignored. */
function readContinuation(query: unknown): string | undefined {
  const value = (query as { continuation?: unknown } | null | undefined)?.continuation;
  if (typeof value !== 'string') return undefined;
  const token = value.trim();
  return token.length > 0 && token.length <= 128 ? token : undefined;
}

/** Unknown time filters fall back to "any" instead of failing the search. */
function readWhen(query: unknown): SearchWhen {
  const value = (query as { when?: unknown } | null | undefined)?.when;
  const parsed = SearchWhenSchema.safeParse(value);
  return parsed.success ? parsed.data : 'any';
}

/** Unknown length filters fall back to "any" instead of failing the search. */
function readDuration(query: unknown): SearchDuration {
  const value = (query as { duration?: unknown } | null | undefined)?.duration;
  const parsed = SearchDurationSchema.safeParse(value);
  return parsed.success ? parsed.data : 'any';
}

function invalidContinuation(reply: {
  code: (status: number) => { send: (body: unknown) => unknown };
}) {
  return reply.code(400).send({
    error: 'invalid_continuation',
    message: 'This list has expired. Reload to start again.',
  });
}

/** Blocked rules ride in one local-only header; nothing is written down. */
function readRules(request: {
  headers: Record<string, string | string[] | undefined>;
}): ReturnType<typeof rulesFromHeader> {
  const raw = request.headers[BLOCK_RULES_HEADER];
  return rulesFromHeader(Array.isArray(raw) ? raw[0] : raw);
}

/** Parent-chosen channel ids ride in a second local-only header. */
function readChannels(request: {
  headers: Record<string, string | string[] | undefined>;
}): string[] {
  const raw = request.headers[BLOCKED_CHANNELS_HEADER];
  return channelsFromHeader(Array.isArray(raw) ? raw[0] : raw);
}

function filtered(reply: { code: (status: number) => { send: (body: unknown) => unknown } }) {
  return reply.code(403).send({
    error: FILTERED_ERROR,
    message: 'This content is filtered.',
  });
}

const app = Fastify({
  logger: {
    level: process.env.LOG_LEVEL ?? 'info',
    serializers: {
      // Strip the query string so search terms and pasted links never reach logs.
      req(request: FastifyRequest) {
        const remotePort = request.socket?.remotePort;
        return {
          method: request.method,
          url: request.url.split('?')[0] ?? '/',
          host: request.host,
          remoteAddress: request.ip,
          ...(remotePort !== undefined ? { remotePort } : {}),
        };
      },
    },
  },
});

// Browsers only need CORS for the local Vite dev server; desktop and the
// production server serve the UI from the same origin. Extra origins can be
// added explicitly at build/run time instead of reflecting every Origin.
const ALLOWED_ORIGINS = new Set([
  'http://127.0.0.1:5173',
  'http://localhost:5173',
  ...(process.env.MURAKABE_CORS_ORIGINS ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
]);

await app.register(cors, {
  origin(origin, callback) {
    callback(null, !origin || ALLOWED_ORIGINS.has(origin));
  },
  methods: ['GET', 'HEAD', 'POST', 'OPTIONS'],
  allowedHeaders: ['Accept', 'Content-Type', 'Range', BLOCK_RULES_HEADER, BLOCKED_CHANNELS_HEADER],
  exposedHeaders: ['Content-Length', 'Content-Range', 'Accept-Ranges', 'Content-Disposition'],
});

app.get('/api/health', async () => ({
  ok: true,
  version: VERSION,
  ytDlp: await getYtDlpVersion(),
}));

app.get('/api/search', async (request, reply) => {
  const query = (request.query as { q?: unknown }).q;
  if (typeof query !== 'string' || query.trim().length === 0) {
    return reply.code(400).send({ error: 'invalid_request', message: 'Missing search query' });
  }

  const q = query.trim().slice(0, 200);
  const lang = readLanguage(request.query);
  const continuation = readContinuation(request.query);
  const when = readWhen(request.query);
  const duration = readDuration(request.query);
  const rules = readRules(request);
  const channels = readChannels(request);

  try {
    return await filterSearchResponse(
      await searchVideos(q, lang, continuation, when, duration),
      rules,
      { lang, channels },
    );
  } catch (error) {
    if (error instanceof InvalidContinuationError) return invalidContinuation(reply);
    request.log.warn({ err: error }, 'search failed, trying yt-dlp');

    // Continuation tokens are InnerTube state and mean nothing to yt-dlp.
    if (!continuation) {
      try {
        const results = await searchWithYtDlp(q, lang);
        request.log.info({ results: results.length }, 'search served by yt-dlp fallback');
        return await filterSearchResponse(
          {
            query: q,
            // yt-dlp ignores the date filter, so a filtered search must not
            // fall through to it silently: return nothing rather than wrong
            // results (the UI shows the normal empty state). Length can be
            // checked locally because every entry carries its duration.
            results:
              when === 'any' ? results.filter((result) => matchesDuration(result, duration)) : [],
            continuation: null,
          },
          rules,
          { lang, channels },
        );
      } catch (fallbackError) {
        request.log.error({ err: fallbackError }, 'yt-dlp search fallback failed');
      }
    }

    return reply.code(502).send({
      error: 'search_failed',
      message: 'Search is unavailable right now. Try again in a moment.',
    });
  }
});

app.get('/api/channels', async (request, reply) => {
  const query = (request.query as { q?: unknown }).q;
  if (typeof query !== 'string' || query.trim().length === 0) {
    return reply.code(400).send({ error: 'invalid_request', message: 'Missing search query' });
  }

  const q = query.trim().slice(0, 200);
  const lang = readLanguage(request.query);
  const continuation = readContinuation(request.query);
  const rules = readRules(request);
  const channels = readChannels(request);

  try {
    return await filterChannelSearch(await searchChannels(q, lang, continuation), rules, {
      lang,
      channels,
    });
  } catch (error) {
    if (error instanceof InvalidContinuationError) return invalidContinuation(reply);
    request.log.error({ err: error }, 'channel search failed');
    return reply.code(502).send({
      error: 'search_failed',
      message: 'Channel search is unavailable right now. Try again in a moment.',
    });
  }
});

app.get('/api/playlists', async (request, reply) => {
  const query = (request.query as { q?: unknown }).q;
  if (typeof query !== 'string' || query.trim().length === 0) {
    return reply.code(400).send({ error: 'invalid_request', message: 'Missing search query' });
  }

  const q = query.trim().slice(0, 200);
  const lang = readLanguage(request.query);
  const continuation = readContinuation(request.query);
  const rules = readRules(request);
  const channels = readChannels(request);

  try {
    return await filterPlaylistSearch(await searchPlaylists(q, lang, continuation), rules, {
      lang,
      channels,
    });
  } catch (error) {
    if (error instanceof InvalidContinuationError) return invalidContinuation(reply);
    request.log.error({ err: error }, 'playlist search failed');
    return reply.code(502).send({
      error: 'search_failed',
      message: 'Playlist search is unavailable right now. Try again in a moment.',
    });
  }
});

app.get('/api/channel/:id', async (request, reply) => {
  const { id } = request.params as { id: string };
  if (!isChannelId(id)) {
    return reply.code(400).send({ error: 'invalid_request', message: 'Invalid channel id' });
  }

  const lang = readLanguage(request.query);
  const rules = readRules(request);
  const channels = readChannels(request);
  if (channels.includes(id)) return filtered(reply);

  try {
    const channel = await getChannel(id, lang);
    if (!channel) {
      return reply.code(404).send({ error: 'not_found', message: 'This channel is not available' });
    }
    rememberChannelProfile(id, lang, channelProfileFromPage(channel));
    const classification = classifyChannelPage(channel, rules);
    if (classification.blocked) return filtered(reply);
    return filterChannelPage(channel, rules, classification.descriptionMatched);
  } catch (error) {
    request.log.error({ err: error, id }, 'channel lookup failed');
    return reply.code(502).send({
      error: 'channel_failed',
      message: 'Could not load this channel. Try again in a moment.',
    });
  }
});

app.get('/api/channel/:id/videos', async (request, reply) => {
  const { id } = request.params as { id: string };
  if (!isChannelId(id)) {
    return reply.code(400).send({ error: 'invalid_request', message: 'Invalid channel id' });
  }

  const lang = readLanguage(request.query);
  const continuation = readContinuation(request.query);
  const rules = readRules(request);
  const channels = readChannels(request);
  if (!continuation) {
    return reply.code(400).send({ error: 'invalid_request', message: 'Missing continuation' });
  }

  try {
    if (channels.includes(id)) return filtered(reply);
    const verdict = await channelVerdict(id, lang, rules, channels);
    if (verdict.blocked) return filtered(reply);
    const page = await getChannelVideos(id, lang, continuation);
    return {
      ...page,
      videos: page.videos.filter((video) => !isResultBlocked(video, rules, channels)),
    };
  } catch (error) {
    if (error instanceof InvalidContinuationError) return invalidContinuation(reply);
    request.log.error({ err: error, id }, 'channel videos failed');
    return reply.code(502).send({
      error: 'channel_failed',
      message: 'Could not load more videos. Try again in a moment.',
    });
  }
});

app.get('/api/playlist/:id', async (request, reply) => {
  const { id } = request.params as { id: string };
  if (!isPlaylistId(id)) {
    return reply.code(400).send({ error: 'invalid_request', message: 'Invalid playlist id' });
  }

  const lang = readLanguage(request.query);
  const rules = readRules(request);
  const channels = readChannels(request);

  try {
    const playlist = await getPlaylist(id, lang);
    if (!playlist) {
      return reply
        .code(404)
        .send({ error: 'not_found', message: 'This playlist is not available' });
    }
    if (await isPlaylistBlockedForRequest(playlist, lang, rules, channels)) return filtered(reply);
    return filterPlaylist(playlist, rules, channels);
  } catch (error) {
    request.log.error({ err: error, id }, 'playlist lookup failed');
    return reply.code(502).send({
      error: 'playlist_failed',
      message: 'Could not load this playlist. Try again in a moment.',
    });
  }
});

app.get('/api/video/:id', async (request, reply) => {
  const { id } = request.params as { id: string };
  if (!isVideoId(id)) {
    return reply.code(400).send({ error: 'invalid_request', message: 'Invalid video id' });
  }

  const lang = readLanguage(request.query);
  const rules = readRules(request);
  const channels = readChannels(request);

  try {
    const video = await getVideo(id, lang);
    if (!video) {
      return reply.code(404).send({ error: 'not_found', message: 'This video is not available' });
    }
    if (await isVideoBlockedForRequest(video, lang, rules, channels)) return filtered(reply);
    rememberVideo(video, lang);
    return video;
  } catch (error) {
    request.log.error({ err: error }, 'video lookup failed');
    return reply.code(502).send({
      error: 'video_failed',
      message: 'Could not load this video. Try again in a moment.',
    });
  }
});

app.get('/api/tools', async () => getToolStatus());

app.post('/api/tools/ytdlp/update', async (request, reply) => {
  try {
    return await updateYtDlp();
  } catch (error) {
    request.log.error({ err: error }, 'yt-dlp update failed');
    return reply.code(502).send({
      error: 'update_failed',
      message: 'yt-dlp could not be updated on this machine.',
    });
  }
});

app.get('/api/download/:id', async (request, reply) => {
  const { id } = request.params as { id: string };
  if (!isVideoId(id)) {
    return reply.code(400).send({ error: 'invalid_request', message: 'Invalid video id' });
  }

  const query = request.query as {
    format?: unknown;
    height?: unknown;
    bitrate?: unknown;
    audio?: unknown;
  };
  const kind = query.format === 'mp3' ? 'mp3' : 'mp4';
  const height = normalizeDownloadHeight(query.height);
  const bitrate = normalizeAudioBitrate(query.bitrate);
  const audio =
    typeof query.audio === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(query.audio)
      ? query.audio
      : undefined;
  const lang = readLanguage(request.query);
  const rules = readRules(request);
  const channels = readChannels(request);

  try {
    if (await isVideoIdBlocked(id, lang, rules, channels)) return filtered(reply);
  } catch (error) {
    request.log.warn({ err: error, id }, 'filter metadata lookup failed; allowing download');
  }

  try {
    const sourceUrl = `https://www.youtube.com/watch?v=${id}`;
    const file = await prepareDownload(
      sourceUrl,
      kind === 'mp3' ? { kind, bitrate, ...(audio ? { audio } : {}) } : { kind, height },
    );
    reply.raw.on('close', () => void file.cleanup());

    return reply
      .header('content-type', file.mimeType)
      .header('content-length', String(file.size))
      .header('content-disposition', contentDisposition(file.filename))
      .header('cache-control', 'no-store')
      .send(createReadStream(file.path));
  } catch (error) {
    request.log.warn({ err: error, id, kind }, 'download failed');
    const status = error instanceof StreamUnavailableError ? error.statusCode : 502;
    return reply.code(status).send({
      error: 'download_failed',
      message: error instanceof Error ? error.message : 'The download could not be prepared.',
    });
  }
});

app.get('/api/external', async (request, reply) => {
  const raw = (request.query as { url?: unknown }).url;
  const link = typeof raw === 'string' ? normalizeExternalUrl(raw) : null;
  if (!link) {
    return reply.code(400).send({
      error: 'invalid_request',
      message: 'Paste a TikTok or Instagram video link.',
    });
  }

  const rules = readRules(request);

  try {
    const info = await resolveExternal(link);
    if (isExternalBlocked(info, rules)) return filtered(reply);
    return info;
  } catch (error) {
    request.log.warn({ err: error, platform: link.platform }, 'external extraction failed');
    const status = error instanceof StreamUnavailableError ? error.statusCode : 502;
    return reply.code(status).send({
      error: 'external_failed',
      message: error instanceof Error ? error.message : 'This post could not be opened.',
    });
  }
});

app.get('/api/resolve', async (request, reply) => {
  const raw = (request.query as { url?: unknown }).url;
  const link = typeof raw === 'string' ? normalizeExternalUrl(raw) : null;
  if (!link) {
    return reply.code(400).send({ error: 'invalid_request', message: 'Invalid link' });
  }

  try {
    const response = await fetch(link.url, {
      redirect: 'follow',
      headers: {
        'user-agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36',
      },
      signal: AbortSignal.timeout(15_000),
    });
    void response.body?.cancel();
    return { url: response.url || link.url };
  } catch (error) {
    request.log.warn({ err: error, platform: link.platform }, 'link resolution failed');
    return reply
      .code(502)
      .send({ error: 'resolve_failed', message: 'The link could not be opened.' });
  }
});

app.get('/api/download/external', async (request, reply) => {
  const query = request.query as {
    url?: unknown;
    format?: unknown;
    height?: unknown;
    bitrate?: unknown;
  };
  const link = typeof query.url === 'string' ? normalizeExternalUrl(query.url) : null;
  if (!link) {
    return reply.code(400).send({
      error: 'invalid_request',
      message: 'Paste a TikTok or Instagram video link.',
    });
  }

  const kind = query.format === 'mp3' ? 'mp3' : 'mp4';
  const height = normalizeDownloadHeight(query.height);
  const bitrate = normalizeAudioBitrate(query.bitrate);
  const rules = readRules(request);

  try {
    // The browser player and the download must agree on the filter. Resolve
    // metadata first when rules exist so a blocked caption cannot slip through
    // the download path.
    if (rules.length > 0) {
      const info = await resolveExternal(link);
      if (isExternalBlocked(info, rules)) return filtered(reply);
    }

    const file = await prepareDownload(
      link.url,
      kind === 'mp3' ? { kind, bitrate } : { kind, height },
    );
    reply.raw.on('close', () => void file.cleanup());

    return reply
      .header('content-type', file.mimeType)
      .header('content-length', String(file.size))
      .header('content-disposition', contentDisposition(file.filename))
      .header('cache-control', 'no-store')
      .send(createReadStream(file.path));
  } catch (error) {
    request.log.warn({ err: error, platform: link.platform, kind }, 'external download failed');
    const status = error instanceof StreamUnavailableError ? error.statusCode : 502;
    return reply.code(status).send({
      error: 'download_failed',
      message: error instanceof Error ? error.message : 'The download could not be prepared.',
    });
  }
});

app.route({
  method: ['GET', 'HEAD'],
  url: '/api/external/media/:token',
  handler: async (request, reply) => {
    const { token } = request.params as { token: string };
    const entry = getExternalMedia(token);
    if (!entry) {
      return reply.code(404).send({
        error: 'not_found',
        message: 'This media link has expired. Reload the post.',
      });
    }

    const range = typeof request.headers.range === 'string' ? request.headers.range : undefined;
    const headers = externalMediaHeaders(entry);
    if (range) headers.range = range;

    let upstream: Response;
    try {
      upstream = await fetch(entry.url, {
        method: request.method === 'HEAD' ? 'HEAD' : 'GET',
        headers,
      });
    } catch (error) {
      request.log.warn({ err: error, token }, 'external media request failed');
      return reply
        .code(502)
        .send({ error: 'stream_unavailable', message: 'The post is unavailable.' });
    }

    if (!upstream.ok && upstream.status !== 206) {
      return reply.code(502).send({
        error: 'stream_unavailable',
        message: 'The post media could not be loaded.',
      });
    }

    reply.code(upstream.status);
    for (const name of [
      'content-type',
      'content-length',
      'content-range',
      'accept-ranges',
      'last-modified',
      'etag',
    ]) {
      const value = upstream.headers.get(name);
      if (value) reply.header(name, value);
    }
    reply.header('cache-control', 'private, max-age=600');

    if (request.method === 'HEAD' || !upstream.body) {
      return reply.send();
    }

    return reply.send(Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]));
  },
});

app.get('/api/stream/:id', async (request, reply) => {
  const { id } = request.params as { id: string };
  if (!isVideoId(id)) {
    return reply.code(400).send({ error: 'invalid_request', message: 'Invalid video id' });
  }

  const lang = readLanguage(request.query);
  const rules = readRules(request);
  const channels = readChannels(request);

  const audio = (request.query as { audio?: unknown }).audio;
  const audioId =
    typeof audio === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(audio) ? audio : undefined;

  try {
    if (await isVideoIdBlocked(id, lang, rules, channels)) return filtered(reply);
  } catch (error) {
    request.log.warn({ err: error, id }, 'filter metadata lookup failed; allowing playback');
  }

  try {
    return await getStreamInfo(id, audioId);
  } catch (error) {
    request.log.warn({ err: error, id }, 'stream info failed');
    const status = error instanceof StreamUnavailableError ? error.statusCode : 502;
    return reply.code(status).send({
      error: error instanceof StreamUnavailableError ? error.code : 'stream_unavailable',
      message: error instanceof Error ? error.message : 'Could not prepare this video',
    });
  }
});

app.get('/api/subtitles/:id/:language', async (request, reply) => {
  const { id, language } = request.params as { id: string; language: string };
  if (!isVideoId(id) || !/^[A-Za-z0-9_-]{1,24}$/.test(language)) {
    return reply.code(400).send({ error: 'invalid_request', message: 'Invalid subtitle request' });
  }

  try {
    const body = await getSubtitleVtt(id, language);
    if (!body) {
      return reply
        .code(404)
        .send({ error: 'not_found', message: 'This subtitle track is not available' });
    }
    return reply
      .header('content-type', 'text/vtt; charset=utf-8')
      .header('cache-control', 'private, max-age=1800')
      .send(body);
  } catch (error) {
    request.log.warn({ err: error, id, language }, 'subtitle fetch failed');
    const status = error instanceof StreamUnavailableError ? error.statusCode : 502;
    return reply.code(status).send({
      error: 'subtitle_failed',
      message: 'This subtitle track could not be loaded.',
    });
  }
});

app.get('/api/stream/:id/manifest.mpd', async (request, reply) => {
  const { id } = request.params as { id: string };
  if (!isVideoId(id)) {
    return reply.code(400).send({ error: 'invalid_request', message: 'Invalid video id' });
  }

  try {
    const audio = (request.query as { audio?: unknown }).audio;
    const audioId =
      typeof audio === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(audio) ? audio : undefined;
    const manifest = await getManifest(id, audioId);
    return reply
      .header('content-type', 'application/dash+xml; charset=utf-8')
      .header('cache-control', 'private, max-age=300')
      .send(manifest);
  } catch (error) {
    request.log.warn({ err: error, id }, 'manifest failed');
    const status = error instanceof StreamUnavailableError ? error.statusCode : 502;
    return reply.code(status).send({
      error: 'stream_unavailable',
      message: error instanceof Error ? error.message : 'Could not prepare this video',
    });
  }
});

app.get('/api/stream/:id/media', async (request, reply) => {
  const { id } = request.params as { id: string };
  const query = request.query as { itag?: unknown; audio?: unknown };
  const itag = query.itag;
  const audio = query.audio;
  const audioId =
    typeof audio === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(audio) ? audio : undefined;

  if (!isVideoId(id) || typeof itag !== 'string' || itag.length === 0) {
    return reply.code(400).send({ error: 'invalid_request', message: 'Invalid media request' });
  }

  const range = typeof request.headers.range === 'string' ? request.headers.range : undefined;

  try {
    const result = await proxyMedia(id, itag, range, audioId);
    if (!result.body) {
      return reply.code(502).send({ error: 'stream_unavailable', message: 'Empty response' });
    }

    if (result.abort) {
      reply.raw.on('close', () => result.abort?.abort());
    }

    reply.code(result.status);
    for (const [name, value] of Object.entries(result.headers)) {
      reply.header(name, value);
    }

    return reply.send(Readable.fromWeb(result.body as Parameters<typeof Readable.fromWeb>[0]));
  } catch (error) {
    request.log.warn({ err: error, id, itag }, 'media proxy failed');
    const status = error instanceof StreamUnavailableError ? error.statusCode : 502;
    return reply.code(status).send({
      error: 'stream_unavailable',
      message: error instanceof Error ? error.message : 'Could not load this video',
    });
  }
});

const webDist = fileURLToPath(new URL('../../web/dist', import.meta.url));

if (existsSync(webDist)) {
  // `wildcard: false` registers one route per file that exists at startup, so a
  // request for a missing asset falls through to the handler below instead of
  // being answered with index.html. The bundle is fixed when the app is
  // packaged, so a startup scan is enough.
  await app.register(fastifyStatic, {
    root: webDist,
    prefix: '/',
    // Wildcard routes resolve files added after boot. Without this, a rebuild
    // while the server is running makes the new hashed bundle 404 and the SPA
    // fallback returns index.html as JavaScript, which shows a black screen.
    wildcard: true,
    decorateReply: true,
  });

  app.setNotFoundHandler((request, reply) => {
    const path = (request.raw.url ?? '').split('?')[0] ?? '';
    if (path.startsWith('/api/')) {
      return reply.code(404).send({ error: 'not_found', message: 'Not found' });
    }
    // A missing asset is not a route: never answer it with index.html.
    if (path.startsWith('/assets/') || /\.[a-z0-9]{2,8}$/i.test(path)) {
      return reply.code(404).send({ error: 'not_found', message: 'Not found' });
    }
    return reply.sendFile('index.html');
  });
}

try {
  await app.listen({ host: HOST, port: PORT });
  scheduleYtDlpUpdate({
    info: (message) => app.log.info(message),
    warn: (message, error) => app.log.warn({ err: error }, message),
  });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    app.close().finally(() => process.exit(0));
  });
}
