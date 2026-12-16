import {
  type BlockRule,
  type ChannelPage,
  type ChannelSearchResponse,
  decodeBlockRulesHeader,
  type ExternalInfo,
  FILTERED_ERROR,
  isBlockedByRules,
  type Language,
  type Playlist,
  parseBlockRules,
  type SearchResponse,
  type SearchResult,
  type Video,
} from '@murakebe/shared';
import { LRUCache } from 'lru-cache';

import { getVideo } from './youtube.js';

/**
 * Content filtering for the local server.
 *
 * The parent's rules arrive from the interface in one header, already parsed
 * on the client. The server stays stateless: it never writes the list to disk
 * and never logs it. Rules are matched against metadata only, so a video whose
 * title and description say nothing about a blocked topic still passes. This
 * is a speed bump, not a boundary (see docs/decisions.md).
 */

export class FilteredError extends Error {
  readonly code = FILTERED_ERROR;
  readonly statusCode = 403;

  constructor() {
    super('This content is filtered.');
    this.name = 'FilteredError';
  }
}

const METADATA_TTL_MS = 5 * 60 * 1000;
const metadataCache = new LRUCache<string, Video>({ max: 100, ttl: METADATA_TTL_MS });

export function rulesFromHeader(value: string | undefined): BlockRule[] {
  return parseBlockRules(decodeBlockRulesHeader(value) ?? []);
}

export function isResultBlocked(result: SearchResult, rules: readonly BlockRule[]): boolean {
  return isBlockedByRules([result.title, result.channel.name], rules);
}

function filterResults(results: SearchResult[], rules: readonly BlockRule[]): SearchResult[] {
  return results.filter((result) => !isResultBlocked(result, rules));
}

export function filterSearchResponse(
  response: SearchResponse,
  rules: readonly BlockRule[],
): SearchResponse {
  if (rules.length === 0) return response;
  return { ...response, results: filterResults(response.results, rules) };
}

export function filterChannelSearch(
  response: ChannelSearchResponse,
  rules: readonly BlockRule[],
): ChannelSearchResponse {
  if (rules.length === 0) return response;
  return {
    ...response,
    results: response.results.filter(
      (channel) => !isBlockedByRules([channel.name, channel.handle, channel.description], rules),
    ),
  };
}

/** The channel page itself is hidden when its name matches; lists are filtered. */
export function isChannelPageBlocked(page: ChannelPage, rules: readonly BlockRule[]): boolean {
  return isBlockedByRules([page.name, page.handle, page.description], rules);
}

export function filterChannelPage(page: ChannelPage, rules: readonly BlockRule[]): ChannelPage {
  if (rules.length === 0) return page;
  return {
    ...page,
    videos: filterResults(page.videos, rules),
    shorts: filterResults(page.shorts, rules),
    playlists: page.playlists.filter((item) => !isBlockedByRules([item.title], rules)),
    posts: page.posts.filter((post) => !isBlockedByRules([post.text], rules)),
  };
}

export function isPlaylistBlocked(playlist: Playlist, rules: readonly BlockRule[]): boolean {
  return isBlockedByRules([playlist.title, playlist.description, playlist.channel.name], rules);
}

export function filterPlaylist(playlist: Playlist, rules: readonly BlockRule[]): Playlist {
  if (rules.length === 0) return playlist;
  return { ...playlist, videos: filterResults(playlist.videos, rules) };
}

export function isVideoBlocked(video: Video, rules: readonly BlockRule[]): boolean {
  return isBlockedByRules([video.title, video.description, video.channel.name], rules);
}

export function isExternalBlocked(info: ExternalInfo, rules: readonly BlockRule[]): boolean {
  return isBlockedByRules([info.title, info.uploader], rules);
}

/** Keep the metadata the video page already fetched, so `/stream` reuses it. */
export function rememberVideo(video: Video, lang: Language): void {
  metadataCache.set(`${lang}:${video.id}`, video);
}

/**
 * Checked before extraction so a blocked video never costs a `yt-dlp` run.
 * A metadata failure propagates; callers decide whether to fail open.
 */
export async function isVideoIdBlocked(
  id: string,
  lang: Language,
  rules: readonly BlockRule[],
): Promise<boolean> {
  if (rules.length === 0) return false;

  const key = `${lang}:${id}`;
  const cached = metadataCache.get(key);
  if (cached !== undefined) return isVideoBlocked(cached, rules);

  const video = await getVideo(id, lang);
  if (video) metadataCache.set(key, video);
  return video ? isVideoBlocked(video, rules) : false;
}
