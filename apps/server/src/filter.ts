import {
  type BlockRule,
  type ChannelClassification,
  type ChannelPage,
  type ChannelProfile,
  type ChannelSearchResponse,
  type ChannelSummary,
  classifyChannel,
  decodeBlockedChannelsHeader,
  decodeBlockRulesHeader,
  type ExternalInfo,
  FILTERED_ERROR,
  isBlockedByRules,
  isDescriptionBlocked,
  type Language,
  type Playlist,
  type PlaylistSearchResponse,
  type PlaylistSummary,
  parseBlockRules,
  type SearchResponse,
  type SearchResult,
  type Video,
} from '@murakebe/shared';
import { LRUCache } from 'lru-cache';

import { getChannel, getVideo } from './youtube.js';

/**
 * Content filtering for the local server.
 *
 * The parent's rules arrive from the interface in one header, already parsed
 * on the client. The server stays stateless: it never writes the list to disk
 * and never logs it. Rules are matched against metadata only, so a video whose
 * title and description say nothing about a blocked topic still passes. This
 * is a speed bump, not a boundary (see docs/decisions.md).
 *
 * A channel is also blocked as a whole when its identity matches, when its
 * first page is substantially about the topic, or when the parent chose it by
 * id. Description matches alone scrub the description only.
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

const PROFILE_TTL_MS = 10 * 60 * 1000;
const PROFILE_TIMEOUT_MS = 8_000;
const PROFILE_CONCURRENCY = 4;
const profileCache = new LRUCache<string, ChannelProfile>({ max: 300, ttl: PROFILE_TTL_MS });
const profileRequests = new Map<string, Promise<ChannelProfile | null>>();
let activeProfileFetches = 0;
const profileWaiters: Array<() => void> = [];

export function rulesFromHeader(value: string | undefined): BlockRule[] {
  return parseBlockRules(decodeBlockRulesHeader(value) ?? []);
}

export function channelsFromHeader(value: string | undefined): string[] {
  return decodeBlockedChannelsHeader(value) ?? [];
}

export function channelProfileFromPage(page: ChannelPage): ChannelProfile {
  return {
    name: page.name,
    handle: page.handle,
    description: page.description,
    items: [
      ...page.videos.map((video) => video.title),
      ...page.shorts.map((short) => short.title),
      ...page.playlists.map((playlist) => playlist.title),
      ...page.posts.map((post) => post.text),
    ],
  };
}

export function rememberChannelProfile(id: string, lang: Language, profile: ChannelProfile): void {
  profileCache.set(`${lang}:${id}`, profile);
}

async function acquireProfileSlot(): Promise<void> {
  if (activeProfileFetches < PROFILE_CONCURRENCY) {
    activeProfileFetches += 1;
    return;
  }
  await new Promise<void>((resolve) => profileWaiters.push(resolve));
  activeProfileFetches += 1;
}

function releaseProfileSlot(): void {
  activeProfileFetches -= 1;
  const next = profileWaiters.shift();
  if (next) next();
}

function withTimeout<T>(promise: Promise<T>, milliseconds: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('channel profile timeout')), milliseconds);
    timer.unref?.();
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

/**
 * Raw channel profile, cached so repeated searches do not refetch the same
 * channel page. Fetching is bounded and fails soft: a slow channel must not
 * stall every search result.
 */
function loadChannelProfile(id: string, lang: Language): Promise<ChannelProfile | null> {
  const key = `${lang}:${id}`;
  const cached = profileCache.get(key);
  if (cached) return Promise.resolve(cached);

  const pending = profileRequests.get(key);
  if (pending) return pending;

  const request = (async (): Promise<ChannelProfile | null> => {
    await acquireProfileSlot();
    try {
      const page = await withTimeout(getChannel(id, lang), PROFILE_TIMEOUT_MS);
      if (!page) return null;
      const profile = channelProfileFromPage(page);
      profileCache.set(key, profile);
      return profile;
    } finally {
      releaseProfileSlot();
    }
  })().finally(() => {
    profileRequests.delete(key);
  });

  profileRequests.set(key, request);
  return request;
}

export interface ChannelVerdict {
  blocked: boolean;
  descriptionMatched: boolean;
}

/** `null` when the channel could not be inspected; callers fail open. */
export async function channelVerdict(
  id: string | null | undefined,
  lang: Language,
  rules: readonly BlockRule[],
  channels: readonly string[] = [],
): Promise<ChannelVerdict> {
  if (!id) return { blocked: false, descriptionMatched: false };
  if (channels.includes(id)) return { blocked: true, descriptionMatched: false };
  if (rules.length === 0) return { blocked: false, descriptionMatched: false };

  try {
    const profile = await loadChannelProfile(id, lang);
    if (!profile) return { blocked: false, descriptionMatched: false };
    const verdict = classifyChannel(profile, rules);
    return { blocked: verdict.blocked, descriptionMatched: verdict.descriptionMatched };
  } catch {
    // A channel lookup failure must not hide unrelated results.
    return { blocked: false, descriptionMatched: false };
  }
}

export function isResultBlocked(
  result: SearchResult,
  rules: readonly BlockRule[],
  channels: readonly string[] = [],
): boolean {
  if (result.channel.id && channels.includes(result.channel.id)) return true;
  return isBlockedByRules([result.title, result.channel.name], rules);
}

function filterResults(
  results: SearchResult[],
  rules: readonly BlockRule[],
  channels: readonly string[] = [],
): SearchResult[] {
  return results.filter((result) => !isResultBlocked(result, rules, channels));
}

export async function filterSearchResponse(
  response: SearchResponse,
  rules: readonly BlockRule[],
  options: { lang: Language; channels?: readonly string[] },
): Promise<SearchResponse> {
  const channels = options.channels ?? [];
  if (rules.length === 0 && channels.length === 0) return response;

  const individually = response.results.filter(
    (result) => !isResultBlocked(result, rules, channels),
  );
  if (rules.length === 0 || individually.length === 0) {
    return { ...response, results: individually };
  }

  const ids = [
    ...new Set(
      individually
        .map((result) => result.channel.id)
        .filter((id): id is string => id != null && id.length > 0),
    ),
  ];
  const blocked = new Set<string>();
  await Promise.all(
    ids.map(async (id) => {
      const verdict = await channelVerdict(id, options.lang, rules, channels);
      if (verdict.blocked) blocked.add(id);
    }),
  );

  return {
    ...response,
    results: individually.filter(
      (result) => result.channel.id == null || !blocked.has(result.channel.id),
    ),
  };
}

export async function filterChannelSearch(
  response: ChannelSearchResponse,
  rules: readonly BlockRule[],
  options: { lang: Language; channels?: readonly string[] },
): Promise<ChannelSearchResponse> {
  const channels = options.channels ?? [];
  if (rules.length === 0 && channels.length === 0) return response;

  const checked = await Promise.all(
    response.results.map(async (channel): Promise<ChannelSummary | null> => {
      if (channels.includes(channel.id)) return null;
      if (isBlockedByRules([channel.name, channel.handle], rules)) return null;
      if (rules.length === 0) return channel;

      const verdict = await channelVerdict(channel.id, options.lang, rules, channels);
      if (verdict.blocked) return null;
      const descriptionMatched =
        verdict.descriptionMatched || isDescriptionBlocked(channel.description, rules);
      return descriptionMatched ? { ...channel, description: null } : channel;
    }),
  );

  return {
    ...response,
    results: checked.filter((channel): channel is ChannelSummary => channel !== null),
  };
}

export async function filterPlaylistSearch(
  response: PlaylistSearchResponse,
  rules: readonly BlockRule[],
  options: { lang: Language; channels?: readonly string[] },
): Promise<PlaylistSearchResponse> {
  const channels = options.channels ?? [];
  if (rules.length === 0 && channels.length === 0) return response;

  const checked = await Promise.all(
    response.results.map(async (playlist): Promise<PlaylistSummary | null> => {
      if (playlist.channel.id && channels.includes(playlist.channel.id)) return null;
      if (isBlockedByRules([playlist.title, playlist.channel.name], rules)) return null;
      if (rules.length === 0) return playlist;

      const verdict = await channelVerdict(playlist.channel.id, options.lang, rules, channels);
      return verdict.blocked ? null : playlist;
    }),
  );

  return {
    ...response,
    results: checked.filter((playlist): playlist is PlaylistSummary => playlist !== null),
  };
}

export function classifyChannelPage(
  page: ChannelPage,
  rules: readonly BlockRule[],
): ChannelClassification {
  return classifyChannel(channelProfileFromPage(page), rules);
}

/** The channel page itself is hidden when the channel verdict says so; lists are filtered. */
export function isChannelPageBlocked(page: ChannelPage, rules: readonly BlockRule[]): boolean {
  return classifyChannelPage(page, rules).blocked;
}

export function filterChannelPage(
  page: ChannelPage,
  rules: readonly BlockRule[],
  descriptionMatched = isDescriptionBlocked(page.description, rules),
): ChannelPage {
  if (rules.length === 0) return page;
  return {
    ...page,
    description: descriptionMatched ? null : page.description,
    videos: filterResults(page.videos, rules),
    shorts: filterResults(page.shorts, rules),
    playlists: page.playlists.filter((item) => !isBlockedByRules([item.title], rules)),
    posts: page.posts.filter((post) => !isBlockedByRules([post.text], rules)),
  };
}

export function isPlaylistBlocked(
  playlist: Playlist,
  rules: readonly BlockRule[],
  channels: readonly string[] = [],
): boolean {
  if (playlist.channel.id && channels.includes(playlist.channel.id)) return true;
  return isBlockedByRules([playlist.title, playlist.description, playlist.channel.name], rules);
}

export async function isPlaylistBlockedForRequest(
  playlist: Playlist,
  lang: Language,
  rules: readonly BlockRule[],
  channels: readonly string[] = [],
): Promise<boolean> {
  if (isPlaylistBlocked(playlist, rules, channels)) return true;
  const verdict = await channelVerdict(playlist.channel.id, lang, rules, channels);
  return verdict.blocked;
}

export function filterPlaylist(
  playlist: Playlist,
  rules: readonly BlockRule[],
  channels: readonly string[] = [],
): Playlist {
  if (rules.length === 0 && channels.length === 0) return playlist;
  return { ...playlist, videos: filterResults(playlist.videos, rules, channels) };
}

export function isVideoBlocked(
  video: Video,
  rules: readonly BlockRule[],
  channels: readonly string[] = [],
): boolean {
  if (video.channel.id && channels.includes(video.channel.id)) return true;
  return isBlockedByRules([video.title, video.description, video.channel.name], rules);
}

export async function isVideoBlockedForRequest(
  video: Video,
  lang: Language,
  rules: readonly BlockRule[],
  channels: readonly string[] = [],
): Promise<boolean> {
  if (isVideoBlocked(video, rules, channels)) return true;
  const verdict = await channelVerdict(video.channel.id, lang, rules, channels);
  return verdict.blocked;
}

export function isExternalBlocked(info: ExternalInfo, rules: readonly BlockRule[]): boolean {
  return isBlockedByRules([info.title, info.uploader, info.description], rules);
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
  channels: readonly string[] = [],
): Promise<boolean> {
  if (rules.length === 0 && channels.length === 0) return false;

  const key = `${lang}:${id}`;
  const cached = metadataCache.get(key);
  if (cached !== undefined) return isVideoBlockedForRequest(cached, lang, rules, channels);

  const video = await getVideo(id, lang);
  if (video) metadataCache.set(key, video);
  return video ? isVideoBlockedForRequest(video, lang, rules, channels) : false;
}
