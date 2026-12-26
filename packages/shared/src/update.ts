import { z } from 'zod';

/**
 * Update metadata shared by the web UI and the release tooling.
 *
 * Two signed documents live under the GitHub Pages `updates/` directory:
 * - `latest.json`: which app build is current (per platform, with size and
 *   SHA-256) and the release notes in both UI languages;
 * - `bundle.json`: the live web bundle (the Vite `dist/` zip) with a monotonic
 *   `bundleVersion` and a minimum compatible app version.
 *
 * Both are signed with Ed25519 by the owner key; the private key never enters
 * the repository. Android and the web UI only embed the public key below.
 */

export const UPDATE_PUBLIC_KEY_BASE64 = 'slBSxnTxzWextwqDEnK9N8SKrmwQodIlU8ph9SGvFiA=';

export const UPDATE_MANIFEST_BASE_URL = 'https://subhan-mammadli.github.io/murakebe/updates';

export const UpdateChannelSchema = z.enum(['stable', 'beta']);
export type UpdateChannel = z.infer<typeof UpdateChannelSchema>;

export const UpdatePlatformSchema = z.enum(['android', 'windows', 'linux']);
export type UpdatePlatform = z.infer<typeof UpdatePlatformSchema>;

const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;
const SHA256_PATTERN = /^[0-9a-f]{64}$/i;
const PUBLISHED_AT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;

export const VersionStringSchema = z.string().regex(VERSION_PATTERN, 'Invalid version');

export const Sha256Schema = z.string().regex(SHA256_PATTERN, 'Invalid sha256');

export const LocalizedNotesSchema = z.object({
  tr: z.string().max(8000).default(''),
  en: z.string().max(8000).default(''),
});
export type LocalizedNotes = z.infer<typeof LocalizedNotesSchema>;

export const UpdateAssetSchema = z.object({
  url: z
    .string()
    .min(1)
    .max(2048)
    .refine((value) => value.startsWith('https://'), 'Update asset URLs must use https'),
  size: z
    .number()
    .int()
    .positive()
    .max(512 * 1024 * 1024),
  sha256: Sha256Schema,
});
export type UpdateAsset = z.infer<typeof UpdateAssetSchema>;

export const LatestManifestSchema = z.object({
  schema: z.literal(1),
  version: VersionStringSchema,
  channel: UpdateChannelSchema,
  minSupportedVersion: VersionStringSchema,
  publishedAt: z.string().regex(PUBLISHED_AT_PATTERN, 'Invalid timestamp'),
  notes: LocalizedNotesSchema,
  platforms: z.object({
    android: UpdateAssetSchema.optional(),
    windows: UpdateAssetSchema.optional(),
    linux: UpdateAssetSchema.optional(),
  }),
});
export type LatestManifest = z.infer<typeof LatestManifestSchema>;

/** A relative bundle zip name or an absolute https URL; nothing else. */
export function isAllowedBundleUrl(value: string): boolean {
  if (value.startsWith('https://')) return true;
  if (value.startsWith('http://')) return false;
  // Relative URL: must not carry a scheme, be protocol-relative, or climb out.
  return (
    value.length > 0 &&
    value.length <= 2048 &&
    !value.startsWith('//') &&
    !/^[a-z][a-z0-9+.-]*:/i.test(value) &&
    !value.split('/').includes('..')
  );
}

export const BundleManifestSchema = z.object({
  schema: z.literal(1),
  channel: UpdateChannelSchema,
  version: VersionStringSchema,
  bundleVersion: z.number().int().positive(),
  minAppVersion: VersionStringSchema,
  publishedAt: z.string().regex(PUBLISHED_AT_PATTERN, 'Invalid timestamp'),
  url: z.string().min(1).max(2048).refine(isAllowedBundleUrl, 'Invalid bundle url'),
  size: z
    .number()
    .int()
    .positive()
    .max(128 * 1024 * 1024),
  sha256: Sha256Schema,
});
export type BundleManifest = z.infer<typeof BundleManifestSchema>;

/**
 * `0.1.5` vs `v0.1.4` -> positive when the first is newer. Pre-release/build
 * suffixes are ignored, matching the previous update check behaviour.
 */
export function compareSemver(left: string, right: string): number {
  const parse = (value: string) =>
    value
      .trim()
      .replace(/^v/i, '')
      .split('.')
      .map((part) => Number.parseInt(part.replace(/[^0-9].*$/, ''), 10) || 0);
  const a = parse(left);
  const b = parse(right);
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const diff = (a[index] ?? 0) - (b[index] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}
