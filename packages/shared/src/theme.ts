import { z } from 'zod';

/**
 * A theme package is data, never code. It may only choose colours, one of the
 * bundled fonts, a pattern and an ornament style; the web app applies the
 * values through CSS custom properties. This keeps imported themes safe.
 */
const HEX_COLOUR = /^#[0-9a-fA-F]{6}$/;

export const ThemeModeSchema = z.enum(['light', 'dark']);
export type ThemeMode = z.infer<typeof ThemeModeSchema>;

// NISBET uses one type system: Inter for UI, JetBrains Mono for labels.
export const ThemeFontSchema = z.enum(['nisbet']);
export type ThemeFont = z.infer<typeof ThemeFontSchema>;

export const ThemePatternSchema = z.enum(['girih', 'none']);
export type ThemePattern = z.infer<typeof ThemePatternSchema>;

export const ThemeOrnamentSchema = z.enum(['none', 'hairline']);
export type ThemeOrnament = z.infer<typeof ThemeOrnamentSchema>;

const colour = z.string().regex(HEX_COLOUR, 'Use a #rrggbb colour');

export const ThemeColorsSchema = z
  .object({
    bg: colour,
    bgDeep: colour,
    surface: colour,
    surface2: colour,
    elevated: colour,
    fg: colour,
    fgSoft: colour,
    muted: colour,
    faint: colour,
    primary: colour,
    primaryBright: colour,
    secondary: colour,
    deep: colour,
    danger: colour,
  })
  .strict();

export type ThemeColors = z.infer<typeof ThemeColorsSchema>;

export const THEME_COLOR_KEYS = Object.keys(ThemeColorsSchema.shape) as Array<keyof ThemeColors>;

export const ThemeSchema = z
  .object({
    version: z.literal(1),
    id: z.string().regex(/^[a-z0-9][a-z0-9-]{1,39}$/, 'Use lowercase letters, digits and dashes'),
    name: z.string().trim().min(1).max(40),
    mode: ThemeModeSchema,
    colors: ThemeColorsSchema,
    font: ThemeFontSchema,
    pattern: ThemePatternSchema,
    ornament: ThemeOrnamentSchema,
  })
  .strict();

export type Theme = z.infer<typeof ThemeSchema>;

export const MAX_CUSTOM_THEMES = 24;

/** Validate an imported/saved package without trusting any extra fields. */
export function parseThemePackage(input: unknown): Theme | null {
  const parsed = ThemeSchema.safeParse(input);
  return parsed.success ? parsed.data : null;
}

export function isHexColour(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOUR.test(value);
}
