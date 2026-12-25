import type { Theme } from '@murakebe/shared';
import { Check, Download, Moon, Pencil, Plus, Sun, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  allThemes,
  deleteCustomTheme,
  exportTheme,
  parseImportedTheme,
  saveCustomTheme,
  setTheme,
  useTheme,
} from '@/lib/theme';
import { cn } from '@/lib/utils';

const INPUT =
  'w-full rounded-lg border border-line bg-surface/55 px-3.5 py-2 text-[13px] text-fg outline-none transition-colors placeholder:text-faint focus:border-gold/40';

const SMALL =
  'inline-flex min-h-8 items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-[10.5px] font-medium text-muted transition-colors hover:border-gold/35 hover:text-gold-bright';

const FONTS = ['cormorant', 'geist'] as const;
const PATTERNS = ['girih', 'iznik', 'album', 'tezhip', 'none'] as const;
const ORNAMENTS = ['none', 'hairline', 'tezhip', 'seal'] as const;

const COLOR_FIELDS: Array<{ key: keyof Theme['colors']; label: string }> = [
  { key: 'bg', label: 'Zemin' },
  { key: 'surface', label: 'Yüzey' },
  { key: 'fg', label: 'Metin' },
  { key: 'muted', label: 'Soluk metin' },
  { key: 'primary', label: 'Vurgu (altın)' },
  { key: 'primaryBright', label: 'Vurgu parlak' },
  { key: 'secondary', label: 'İkincil' },
  { key: 'deep', label: 'Derin' },
  { key: 'danger', label: 'Tehlike' },
];

function blankTheme(base: Theme, id: string): Theme {
  return { ...base, id, name: `${base.name} kopya` };
}

function ThemePreview({ theme }: { theme: Theme }) {
  return (
    <div
      className="flex h-[74px] w-full flex-col justify-between overflow-hidden rounded-[8px] border p-2"
      style={{
        background: theme.colors.bg,
        borderColor: `${theme.colors.primary}55`,
        color: theme.colors.fg,
      }}
    >
      <div className="flex items-center gap-1">
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: theme.colors.primary }} />
        <span
          className="h-1 w-10 rounded-full"
          style={{ background: theme.colors.fg, opacity: 0.75 }}
        />
        <span
          className="ml-auto h-1 w-4 rounded-full"
          style={{ background: theme.colors.secondary }}
        />
      </div>
      <div className="space-y-1">
        <span
          className="block h-1.5 w-16 rounded-full"
          style={{ background: theme.colors.primary }}
        />
        <span className="block h-1 w-12 rounded-full" style={{ background: theme.colors.muted }} />
      </div>
      <div
        className="h-3 rounded-[3px]"
        style={{ background: theme.colors.surface, border: `1px solid ${theme.colors.primary}44` }}
      />
    </div>
  );
}

/**
 * Theme gallery and editor. Only data is stored: colours, a bundled font, a
 * pattern and an ornament style, all validated before being applied.
 */
export function ThemeGallery() {
  const { t } = useTranslation();
  const state = useTheme();
  const [editing, setEditing] = useState<Theme | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const themes = allThemes(state.custom);

  const startNew = () => {
    setError(null);
    setStatus(null);
    const nextIndex = state.custom.length + 1;
    setEditing(blankTheme(state.theme, `tema-${nextIndex}-${Date.now().toString(36)}`));
  };

  const save = () => {
    if (!editing) return;
    const result = saveCustomTheme(editing);
    if (!result.ok) {
      setError(
        result.error === 'reserved'
          ? t('themeEditor.reserved')
          : result.error === 'full'
            ? t('themeEditor.full')
            : t('themeEditor.invalid'),
      );
      return;
    }
    setError(null);
    setEditing(null);
    setStatus(t('themeEditor.saved'));
  };

  const remove = (theme: Theme) => {
    if (!window.confirm(t('themeEditor.removeConfirm', { name: theme.name }))) return;
    deleteCustomTheme(theme.id);
    if (editing?.id === theme.id) setEditing(null);
  };

  const importFile = async (file: File) => {
    setError(null);
    setStatus(null);
    const parsed = parseImportedTheme(await file.text());
    if (!parsed.theme) {
      setError(parsed.error === 'reserved' ? t('themeEditor.reserved') : t('themeEditor.invalid'));
      return;
    }
    setEditing(parsed.theme);
    setStatus(t('themeEditor.imported'));
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {themes.map(({ theme, builtin }) => {
          const active = theme.id === state.theme.id;
          return (
            <div
              key={theme.id}
              className={cn(
                'rounded-[12px] border p-2 transition-colors',
                active ? 'border-gold/55 bg-gold/[0.06]' : 'border-line bg-surface/35',
              )}
            >
              <button
                type="button"
                onClick={() => setTheme(theme.id)}
                aria-pressed={active}
                aria-label={t('themeEditor.apply', { name: theme.name })}
                className="block w-full text-left"
              >
                <ThemePreview theme={theme} />
                <span className="mt-2 flex items-center gap-1.5 px-0.5">
                  {theme.mode === 'dark' ? (
                    <Moon size={10} strokeWidth={2} className="text-faint" aria-hidden="true" />
                  ) : (
                    <Sun size={10} strokeWidth={2} className="text-faint" aria-hidden="true" />
                  )}
                  <span className="truncate text-[11.5px] font-medium text-fg">{theme.name}</span>
                  {active ? (
                    <Check
                      size={11}
                      strokeWidth={2.4}
                      className="ml-auto text-gold"
                      aria-hidden="true"
                    />
                  ) : null}
                </span>
              </button>
              <div className="mt-1.5 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStatus(null);
                    setEditing(
                      builtin
                        ? blankTheme(theme, `${theme.id}-kopya-${Date.now().toString(36)}`)
                        : theme,
                    );
                  }}
                  className={SMALL}
                >
                  <Pencil size={9} strokeWidth={2} aria-hidden="true" />
                  {builtin ? t('themeEditor.duplicate') : t('themeEditor.edit')}
                </button>
                <button type="button" onClick={() => download(theme)} className={SMALL}>
                  <Download size={9} strokeWidth={2} aria-hidden="true" />
                </button>
                {builtin ? null : (
                  <button
                    type="button"
                    onClick={() => remove(theme)}
                    aria-label={t('themeEditor.remove', { name: theme.name })}
                    className={`${SMALL} hover:border-danger/40 hover:text-danger`}
                  >
                    <Trash2 size={9} strokeWidth={2} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={startNew} className={SMALL}>
          <Plus size={10} strokeWidth={2.2} aria-hidden="true" />
          {t('themeEditor.new')}
        </button>
        <button type="button" onClick={() => importRef.current?.click()} className={SMALL}>
          <Upload size={10} strokeWidth={2.2} aria-hidden="true" />
          {t('themeEditor.import')}
        </button>
        <input
          ref={importRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void importFile(file);
          }}
        />
        {status ? <span className="text-[11px] text-gold-bright">{status}</span> : null}
      </div>

      {editing ? (
        <ThemeEditor
          theme={editing}
          onChange={setEditing}
          onCancel={() => setEditing(null)}
          onSave={save}
          error={error}
          custom={state.custom.some((item) => item.id === editing.id)}
          onDelete={() => remove(editing)}
        />
      ) : null}
    </div>
  );
}

function ThemeEditor({
  theme,
  onChange,
  onCancel,
  onSave,
  error,
  custom,
  onDelete,
}: {
  theme: Theme;
  onChange: (theme: Theme) => void;
  onCancel: () => void;
  onSave: () => void;
  error: string | null;
  custom: boolean;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const setColor = (key: keyof Theme['colors'], value: string) =>
    onChange({ ...theme, colors: { ...theme.colors, [key]: value } });

  return (
    <div className="rounded-[14px] border border-gold/30 bg-surface/45 p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12.5px] font-medium text-fg">{t('themeEditor.title')}</p>
        <span className="text-[10.5px] uppercase tracking-[0.14em] text-faint">
          {theme.mode === 'dark' ? t('theme.dark') : t('theme.light')}
        </span>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block text-[11px] text-muted">
          {t('themeEditor.name')}
          <input
            value={theme.name}
            maxLength={40}
            onChange={(event) => onChange({ ...theme, name: event.target.value })}
            className={`${INPUT} mt-1`}
          />
        </label>
        <label className="block text-[11px] text-muted">
          {t('themeEditor.id')}
          <input
            value={theme.id}
            readOnly={custom}
            onChange={(event) =>
              onChange({
                ...theme,
                id: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''),
              })
            }
            className={`${INPUT} mt-1 font-mono text-[12px]`}
          />
        </label>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {(['light', 'dark'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => onChange({ ...theme, mode })}
            aria-pressed={theme.mode === mode}
            className={cn(
              'rounded-full border px-3 py-1 text-[11px] transition-colors',
              theme.mode === mode
                ? 'border-gold/60 bg-gold/10 text-gold-bright'
                : 'border-line text-muted hover:text-fg',
            )}
          >
            {mode === 'dark' ? t('theme.dark') : t('theme.light')}
          </button>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {COLOR_FIELDS.map(({ key, label }) => (
          <label
            key={key}
            className="flex items-center gap-2 rounded-lg border border-line px-2 py-1.5 text-[10.5px] text-muted"
          >
            <input
              type="color"
              value={theme.colors[key]}
              onChange={(event) => setColor(key, event.target.value)}
              aria-label={label}
              className="h-5 w-5 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
            />
            <span className="min-w-0 truncate">{label}</span>
            <span className="ml-auto hidden font-mono text-[9px] text-faint sm:inline">
              {theme.colors[key]}
            </span>
          </label>
        ))}
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <label className="block text-[11px] text-muted">
          {t('themeEditor.font')}
          <select
            value={theme.font}
            onChange={(event) => onChange({ ...theme, font: event.target.value as Theme['font'] })}
            className={`${INPUT} mt-1`}
          >
            {FONTS.map((font) => (
              <option key={font} value={font}>
                {font}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-[11px] text-muted">
          {t('themeEditor.pattern')}
          <select
            value={theme.pattern}
            onChange={(event) =>
              onChange({ ...theme, pattern: event.target.value as Theme['pattern'] })
            }
            className={`${INPUT} mt-1`}
          >
            {PATTERNS.map((pattern) => (
              <option key={pattern} value={pattern}>
                {pattern}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-[11px] text-muted">
          {t('themeEditor.ornament')}
          <select
            value={theme.ornament}
            onChange={(event) =>
              onChange({ ...theme, ornament: event.target.value as Theme['ornament'] })
            }
            className={`${INPUT} mt-1`}
          >
            {ORNAMENTS.map((ornament) => (
              <option key={ornament} value={ornament}>
                {ornament}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-4">
        <ThemePreview theme={theme} />
      </div>

      {error ? (
        <p role="alert" className="mt-3 text-[11.5px] leading-relaxed text-danger">
          {error}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" onClick={onSave} className="btn-gold">
          {t('themeEditor.save')}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full border border-line px-3 py-1.5 text-[11.5px] text-muted transition-colors hover:text-fg"
        >
          {t('common.cancel')}
        </button>
        {custom ? (
          <button
            type="button"
            onClick={onDelete}
            className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[11px] text-muted transition-colors hover:border-danger/40 hover:text-danger"
          >
            <Trash2 size={11} strokeWidth={2} aria-hidden="true" />
            {t('themeEditor.delete')}
          </button>
        ) : null}
        {theme.id ? (
          <button
            type="button"
            onClick={() => download(theme)}
            className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[11px] text-muted transition-colors hover:border-gold/35 hover:text-gold-bright"
          >
            <Download size={11} strokeWidth={2} aria-hidden="true" />
            {t('themeEditor.export')}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function download(theme: Theme): void {
  const blob = new Blob([exportTheme(theme)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${theme.id}.murakebe-theme.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
