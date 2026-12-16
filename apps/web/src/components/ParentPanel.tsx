import { checkBlockRule, parseBlockRules } from '@murakebe/shared';
import { Eye, Loader2, Lock, LockOpen, Plus, RotateCcw, X } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api } from '@/lib/api';
import {
  countBlockedResults,
  hasPassword,
  lockBlockPanel,
  PROTECTED_TERMS,
  removeBlockedChannel,
  resetBlocking,
  setBlockPassword,
  setBlockRules,
  touchBlockPanel,
  unlockBlockPanel,
  useBlocking,
  useBlockLock,
} from '@/lib/blocking';
import { translateError } from '@/lib/errors';
import { formatClock } from '@/lib/utils';

const INPUT =
  'w-full rounded-lg border border-line bg-surface/55 px-3.5 py-2 text-[13px] text-fg outline-none transition-colors placeholder:text-faint focus:border-gold/40';

const SECONDARY =
  'inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[11.5px] font-medium text-muted transition-colors hover:border-gold/35 hover:text-gold-bright';

interface Preview {
  hidden: number;
  total: number;
  query: string;
}

/**
 * The parent panel. Locked by a PBKDF2 verifier, unlocked for five minutes of
 * activity, and reset by deleting the stored state (no recovery by design).
 * Rules are saved as the parent adds them; the preview shows the effect first.
 */
export function ParentPanel() {
  const { t } = useTranslation();
  const state = useBlocking();
  const { locked, secondsLeft } = useBlockLock();

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [unlockPassword, setUnlockPassword] = useState('');
  const [input, setInput] = useState('');
  const [previewQuery, setPreviewQuery] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const rules = state.rules;
  const channels = state.channels;

  const setup = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (password.length < 4) {
      setError(t('parent.tooShort'));
      return;
    }
    if (password !== confirm) {
      setError(t('parent.mismatch'));
      return;
    }
    setBusy(true);
    try {
      await setBlockPassword(password);
      setPassword('');
      setConfirm('');
    } catch {
      setError(t('parent.cryptoError'));
    } finally {
      setBusy(false);
    }
  };

  const unlock = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const ok = await unlockBlockPanel(unlockPassword);
      if (!ok) setError(t('parent.wrongPassword'));
      else setUnlockPassword('');
    } catch {
      setError(t('parent.cryptoError'));
    } finally {
      setBusy(false);
    }
  };

  if (!hasPassword(state)) {
    return (
      <form onSubmit={(event) => void setup(event)} className="max-w-md space-y-3">
        <p className="text-[13px] font-medium text-fg">{t('parent.setupTitle')}</p>
        <p className="text-[12px] leading-relaxed text-muted">{t('parent.setupIntro')}</p>
        <input
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder={t('parent.password')}
          aria-label={t('parent.password')}
          className={INPUT}
        />
        <input
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          placeholder={t('parent.confirm')}
          aria-label={t('parent.confirm')}
          className={INPUT}
        />
        {error ? (
          <p role="alert" className="text-[11.5px] leading-relaxed text-danger">
            {error}
          </p>
        ) : null}
        <button type="submit" disabled={busy} className="btn-gold disabled:opacity-60">
          {busy ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : null}
          {t('parent.setPassword')}
        </button>
      </form>
    );
  }

  if (locked) {
    return (
      <form onSubmit={(event) => void unlock(event)} className="max-w-md space-y-3">
        <p className="flex items-center gap-2 text-[13px] font-medium text-fg">
          <Lock size={13} strokeWidth={1.8} className="text-gold/80" aria-hidden="true" />
          {t('parent.unlockTitle')}
        </p>
        <p className="text-[12px] leading-relaxed text-muted">
          {t('parent.unlockIntro')}{' '}
          {rules.length > 0 ? t('parent.activeCount', { count: rules.length }) : null}
          {rules.length > 0 && channels.length > 0 ? ' · ' : null}
          {channels.length > 0 ? t('parent.activeChannelCount', { count: channels.length }) : null}
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="password"
            autoComplete="current-password"
            value={unlockPassword}
            onChange={(event) => setUnlockPassword(event.target.value)}
            placeholder={t('parent.password')}
            aria-label={t('parent.password')}
            className={INPUT}
          />
          <button type="submit" disabled={busy} className="btn-gold shrink-0 disabled:opacity-60">
            {busy ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : null}
            {t('parent.unlock')}
          </button>
        </div>
        {error ? (
          <p role="alert" className="text-[11.5px] leading-relaxed text-danger">
            {error}
          </p>
        ) : null}
      </form>
    );
  }

  const draft = input.trim() ? checkBlockRule(input, PROTECTED_TERMS) : null;
  const effectiveRules = [...rules, ...(draft?.ok ? [draft.rule.raw] : [])];

  const addRule = (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setPreview(null);
    if (!draft) {
      setError(t('parent.emptyError'));
      return;
    }
    if (!draft.ok) {
      setError(
        draft.reason === 'protected'
          ? t('parent.protectedError', { term: draft.protectedTerm ?? '' })
          : t('parent.emptyError'),
      );
      return;
    }
    if (rules.includes(draft.rule.raw)) {
      setError(t('parent.duplicateError'));
      return;
    }
    setBlockRules([...rules, draft.rule.raw]);
    setInput('');
  };

  const removeRule = (rule: string) => {
    setPreview(null);
    setBlockRules(rules.filter((item) => item !== rule));
  };

  const runPreview = async (event: FormEvent) => {
    event.preventDefault();
    const query = previewQuery.trim();
    if (query.length === 0) return;
    setError(null);
    setPreviewing(true);
    try {
      // Fetch unfiltered on purpose: the panel counts what the rules hide.
      const response = await api.search(query, null, []);
      const hidden = countBlockedResults(
        response.results,
        parseBlockRules(effectiveRules),
        channels,
      );
      setPreview({ hidden, total: response.results.length, query });
    } catch (previewError) {
      setError(translateError(t, previewError) || t('parent.previewError'));
    } finally {
      setPreviewing(false);
    }
  };

  const reset = () => {
    if (!window.confirm(t('parent.resetConfirm'))) return;
    resetBlocking();
    setPassword('');
    setConfirm('');
    setInput('');
    setPreview(null);
    setError(null);
  };

  return (
    <fieldset
      aria-label={t('parent.section')}
      className="m-0 min-w-0 max-w-lg space-y-4 border-0 p-0"
      onPointerDown={touchBlockPanel}
      onKeyDown={touchBlockPanel}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-[12.5px] font-medium text-fg">
          <LockOpen size={13} strokeWidth={1.8} className="text-gold/80" aria-hidden="true" />
          {t('parent.activeCount', { count: rules.length })}
          {channels.length > 0 ? (
            <span className="text-[11.5px] font-normal text-muted">
              · {t('parent.activeChannelCount', { count: channels.length })}
            </span>
          ) : null}
        </p>
        <div className="flex items-center gap-3 text-[11px] text-faint">
          <span className="tabular-nums">
            {t('parent.locksIn', { time: formatClock(secondsLeft) })}
          </span>
          <button type="button" onClick={lockBlockPanel} className={SECONDARY}>
            {t('parent.lockNow')}
          </button>
        </div>
      </div>

      {rules.length === 0 ? (
        <p className="text-[12px] leading-relaxed text-muted">{t('parent.noRules')}</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {rules.map((rule) => (
            <li
              key={rule}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/55 py-1 pl-3 pr-1.5 text-[12px] text-fg"
            >
              <span>{rule}</span>
              <button
                type="button"
                onClick={() => removeRule(rule)}
                aria-label={t('parent.remove', { rule })}
                title={t('parent.remove', { rule })}
                className="grid h-5 w-5 place-items-center rounded-full text-faint transition-colors hover:bg-surface hover:text-danger"
              >
                <X size={11} strokeWidth={2} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={addRule} className="space-y-2">
        <label className="block text-[11.5px] font-medium text-muted" htmlFor="parent-rule">
          {t('parent.addLabel')}
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="parent-rule"
            value={input}
            onChange={(event) => {
              setInput(event.target.value);
              setError(null);
              setPreview(null);
            }}
            placeholder={t('parent.addPlaceholder')}
            className={INPUT}
          />
          <button type="submit" className="btn-gold shrink-0">
            <Plus size={13} strokeWidth={2} aria-hidden="true" />
            {t('parent.add')}
          </button>
        </div>
        {error ? (
          <p role="alert" className="text-[11.5px] leading-relaxed text-danger">
            {error}
          </p>
        ) : null}
      </form>

      <div className="space-y-2">
        <p className="text-[11.5px] font-medium text-muted">{t('parent.channelsTitle')}</p>
        {channels.length === 0 ? (
          <p className="text-[12px] leading-relaxed text-muted">{t('parent.noChannels')}</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {channels.map((channel) => (
              <li
                key={channel.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/55 py-1 pl-3 pr-1.5 text-[12px] text-fg"
              >
                <span>{channel.name}</span>
                <button
                  type="button"
                  onClick={() => {
                    setPreview(null);
                    removeBlockedChannel(channel.id);
                  }}
                  aria-label={t('parent.removeChannel', { channel: channel.name })}
                  title={t('parent.removeChannel', { channel: channel.name })}
                  className="grid h-5 w-5 place-items-center rounded-full text-faint transition-colors hover:bg-surface hover:text-danger"
                >
                  <X size={11} strokeWidth={2} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-[11px] leading-relaxed text-muted/85">{t('parent.channelsNote')}</p>
      </div>

      <form
        onSubmit={(event) => void runPreview(event)}
        className="space-y-2 border-t border-line pt-4"
      >
        <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-muted">
          <Eye size={12} strokeWidth={1.8} aria-hidden="true" />
          {t('parent.previewTitle')}
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={previewQuery}
            onChange={(event) => {
              setPreviewQuery(event.target.value);
              setPreview(null);
            }}
            placeholder={t('parent.previewPlaceholder')}
            aria-label={t('parent.previewPlaceholder')}
            className={INPUT}
          />
          <button
            type="submit"
            disabled={previewing}
            className={`${SECONDARY} shrink-0 justify-center`}
          >
            {previewing ? (
              <Loader2 size={12} strokeWidth={2} className="animate-spin" aria-hidden="true" />
            ) : (
              <Eye size={12} strokeWidth={1.8} aria-hidden="true" />
            )}
            {t('parent.preview')}
          </button>
        </div>
        {preview ? (
          <p role="status" className="text-[11.5px] leading-relaxed text-gold-bright">
            {t('parent.previewResult', {
              count: preview.hidden,
              hidden: preview.hidden,
              total: preview.total,
              query: preview.query,
            })}
          </p>
        ) : null}
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="max-w-sm text-[11px] leading-relaxed text-muted/85">
          {t('parent.storageNote')}
        </p>
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[11px] text-muted transition-colors hover:border-danger/40 hover:text-danger"
        >
          <RotateCcw size={12} strokeWidth={1.8} aria-hidden="true" />
          {t('parent.reset')}
        </button>
      </div>
    </fieldset>
  );
}
