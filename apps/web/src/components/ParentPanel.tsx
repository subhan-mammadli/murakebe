import { checkBlockRule, parseBlockRules } from '@murakebe/shared';
import { Eye, EyeOff, Loader2, Lock, LockOpen, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { type FormEvent, type ReactNode, useState } from 'react';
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

interface Preview {
  hidden: number;
  total: number;
  query: string;
}

function ErrorLine({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="warm-text" style={{ margin: 0, fontSize: 11.5, lineHeight: 1.6 }}>
      {children}
    </p>
  );
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  visible,
  onToggle,
  toggleLabel,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  visible: boolean;
  onToggle: () => void;
  toggleLabel: string;
}) {
  return (
    <div className="nisbet-field">
      <label className="nisbet-field-label" htmlFor={id}>
        {label}
      </label>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span className="nisbet-input" style={{ flex: 1 }}>
          <Lock size={14} strokeWidth={1.8} aria-hidden="true" />
          <input
            id={id}
            type={visible ? 'text' : 'password'}
            autoComplete={autoComplete}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        </span>
        <button
          type="button"
          onClick={onToggle}
          aria-label={toggleLabel}
          title={toggleLabel}
          aria-pressed={visible}
          className="nisbet-btn nisbet-btn--icon nisbet-btn--ghost page-icon-btn"
        >
          {visible ? (
            <EyeOff size={16} strokeWidth={1.8} aria-hidden="true" />
          ) : (
            <Eye size={16} strokeWidth={1.8} aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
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
  const [showSetup, setShowSetup] = useState(false);
  const [showUnlock, setShowUnlock] = useState(false);
  const [input, setInput] = useState('');
  const [previewQuery, setPreviewQuery] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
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
      setShowSetup(false);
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
      else {
        setUnlockPassword('');
        setShowUnlock(false);
      }
    } catch {
      setError(t('parent.cryptoError'));
    } finally {
      setBusy(false);
    }
  };

  if (!hasPassword(state)) {
    return (
      <form
        onSubmit={(event) => void setup(event)}
        style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12, maxWidth: 460 }}
      >
        <p
          style={{
            margin: 0,
            fontSize: 13.5,
            fontWeight: 500,
            lineHeight: 1.45,
            color: 'var(--nb-text-primary)',
          }}
        >
          {t('parent.setupTitle')}
        </p>
        <p
          style={{
            margin: 0,
            fontSize: 12,
            lineHeight: 1.65,
            color: 'var(--nb-text-secondary)',
          }}
        >
          {t('parent.setupIntro')}
        </p>
        <PasswordField
          id="parent-password"
          label={t('parent.password')}
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          visible={showSetup}
          onToggle={() => setShowSetup((value) => !value)}
          toggleLabel={showSetup ? t('parent.hidePassword') : t('parent.showPassword')}
        />
        <PasswordField
          id="parent-confirm"
          label={t('parent.confirm')}
          value={confirm}
          onChange={setConfirm}
          autoComplete="new-password"
          visible={showSetup}
          onToggle={() => setShowSetup((value) => !value)}
          toggleLabel={showSetup ? t('parent.hidePassword') : t('parent.showPassword')}
        />
        <ErrorLine>{error}</ErrorLine>
        <div>
          <button type="submit" disabled={busy} className="nisbet-btn nisbet-btn--primary">
            {busy ? (
              <Loader2 size={14} strokeWidth={2} aria-hidden="true" className="page-spin" />
            ) : (
              <Lock size={14} strokeWidth={1.8} aria-hidden="true" />
            )}
            {t('parent.setPassword')}
          </button>
        </div>
      </form>
    );
  }

  if (locked) {
    const activeSummary = [
      rules.length > 0 ? t('parent.activeCount', { count: rules.length }) : null,
      channels.length > 0 ? t('parent.activeChannelCount', { count: channels.length }) : null,
    ]
      .filter(Boolean)
      .join(' · ');

    return (
      <form
        onSubmit={(event) => void unlock(event)}
        style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12, maxWidth: 460 }}
      >
        <p
          style={{
            margin: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 13.5,
            fontWeight: 500,
            lineHeight: 1.45,
            color: 'var(--nb-text-primary)',
          }}
        >
          <Lock size={14} strokeWidth={1.8} className="gold-text" aria-hidden="true" />
          {t('parent.unlockTitle')}
        </p>
        <p
          style={{
            margin: 0,
            fontSize: 12,
            lineHeight: 1.65,
            color: 'var(--nb-text-secondary)',
          }}
        >
          {t('parent.unlockIntro')}
          {activeSummary ? ` ${activeSummary}` : null}
        </p>
        <PasswordField
          id="parent-unlock"
          label={t('parent.password')}
          value={unlockPassword}
          onChange={setUnlockPassword}
          autoComplete="current-password"
          visible={showUnlock}
          onToggle={() => setShowUnlock((value) => !value)}
          toggleLabel={showUnlock ? t('parent.hidePassword') : t('parent.showPassword')}
        />
        <ErrorLine>{error}</ErrorLine>
        <div>
          <button type="submit" disabled={busy} className="nisbet-btn nisbet-btn--primary">
            {busy ? (
              <Loader2 size={14} strokeWidth={2} aria-hidden="true" className="page-spin" />
            ) : (
              <LockOpen size={14} strokeWidth={1.8} aria-hidden="true" />
            )}
            {t('parent.unlock')}
          </button>
        </div>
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
    setPreviewError(null);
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
    } catch (previewFailure) {
      setPreviewError(translateError(t, previewFailure) || t('parent.previewError'));
    } finally {
      setPreviewing(false);
    }
  };

  const reset = () => {
    if (!window.confirm(t('parent.resetConfirm'))) return;
    resetBlocking();
    setPassword('');
    setConfirm('');
    setUnlockPassword('');
    setInput('');
    setPreviewQuery('');
    setPreview(null);
    setError(null);
    setPreviewError(null);
  };

  const labelStyle = {
    display: 'block',
    marginBottom: 6,
  } as const;

  return (
    <fieldset
      aria-label={t('parent.section')}
      style={{
        margin: 0,
        padding: 0,
        border: 0,
        minWidth: 0,
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr)',
        gap: 16,
      }}
      onPointerDown={touchBlockPanel}
      onKeyDown={touchBlockPanel}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <p
          style={{
            margin: 0,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 8,
            fontSize: 12.5,
            fontWeight: 500,
            lineHeight: 1.5,
            color: 'var(--nb-text-primary)',
          }}
        >
          <LockOpen size={14} strokeWidth={1.8} className="gold-text" aria-hidden="true" />
          {t('parent.activeCount', { count: rules.length })}
          {channels.length > 0 ? (
            <span style={{ fontWeight: 400, color: 'var(--nb-text-secondary)' }}>
              · {t('parent.activeChannelCount', { count: channels.length })}
            </span>
          ) : null}
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          <span
            className="nisbet-mono nisbet-nums"
            style={{ fontSize: 11, color: 'var(--nb-text-secondary)' }}
          >
            {t('parent.locksIn', { time: formatClock(secondsLeft) })}
          </span>
          <button
            type="button"
            onClick={lockBlockPanel}
            className="nisbet-btn nisbet-btn--secondary nisbet-btn--sm"
          >
            <span>{t('parent.lockNow')}</span>
          </button>
        </div>
      </div>

      <div>
        <p className="nisbet-overline" style={{ margin: 0 }}>
          {t('parent.rulesTitle')}
        </p>
        {rules.length === 0 ? (
          <p
            style={{
              margin: '8px 0 0',
              fontSize: 12.5,
              lineHeight: 1.6,
              color: 'var(--nb-text-secondary)',
            }}
          >
            {t('parent.noRules')}
          </p>
        ) : (
          <ul
            className="page-list page-list--tight"
            aria-label={t('parent.rulesTitle')}
            style={{ marginTop: 2 }}
          >
            {rules.map((rule) => (
              <li key={rule} style={{ alignItems: 'center', gap: 8 }}>
                <span
                  style={{
                    minWidth: 0,
                    flex: 1,
                    fontSize: 12.5,
                    lineHeight: 1.55,
                    color: 'var(--nb-text-primary)',
                    overflowWrap: 'anywhere',
                  }}
                >
                  {rule}
                </span>
                <button
                  type="button"
                  onClick={() => removeRule(rule)}
                  aria-label={t('parent.remove', { rule })}
                  title={t('parent.remove', { rule })}
                  className="nisbet-btn nisbet-btn--icon nisbet-btn--ghost page-icon-btn"
                  style={{ color: 'var(--nb-text-secondary)' }}
                >
                  <Trash2 size={14} strokeWidth={1.8} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <form
        onSubmit={addRule}
        style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8 }}
      >
        <label className="nisbet-field-label" htmlFor="parent-rule" style={labelStyle}>
          {t('parent.addLabel')}
        </label>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <span className="nisbet-input" style={{ flex: '1 1 220px' }}>
            <input
              id="parent-rule"
              value={input}
              onChange={(event) => {
                setInput(event.target.value);
                setError(null);
                setPreview(null);
              }}
              placeholder={t('parent.addPlaceholder')}
              autoComplete="off"
              dir="auto"
            />
          </span>
          <button
            type="submit"
            className="nisbet-btn nisbet-btn--primary"
            style={{ flexShrink: 0 }}
          >
            <Plus size={14} strokeWidth={2} aria-hidden="true" />
            {t('parent.add')}
          </button>
        </div>
        <ErrorLine>{error}</ErrorLine>
      </form>

      <div>
        <p className="nisbet-overline" style={{ margin: 0 }}>
          {t('parent.channelsTitle')}
        </p>
        {channels.length === 0 ? (
          <p
            style={{
              margin: '8px 0 0',
              fontSize: 12.5,
              lineHeight: 1.6,
              color: 'var(--nb-text-secondary)',
            }}
          >
            {t('parent.noChannels')}
          </p>
        ) : (
          <ul
            className="page-list page-list--tight"
            aria-label={t('parent.channelsTitle')}
            style={{ marginTop: 2 }}
          >
            {channels.map((channel) => (
              <li key={channel.id} style={{ alignItems: 'center', gap: 8 }}>
                <span
                  style={{
                    minWidth: 0,
                    flex: 1,
                    fontSize: 12.5,
                    lineHeight: 1.55,
                    color: 'var(--nb-text-primary)',
                    overflowWrap: 'anywhere',
                  }}
                >
                  {channel.name}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPreview(null);
                    removeBlockedChannel(channel.id);
                  }}
                  aria-label={t('parent.removeChannel', { channel: channel.name })}
                  title={t('parent.removeChannel', { channel: channel.name })}
                  className="nisbet-btn nisbet-btn--icon nisbet-btn--ghost page-icon-btn"
                  style={{ color: 'var(--nb-text-secondary)' }}
                >
                  <Trash2 size={14} strokeWidth={1.8} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="settings-note">{t('parent.channelsNote')}</p>
      </div>

      <form
        onSubmit={(event) => void runPreview(event)}
        className="settings-divider-top"
        style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8 }}
      >
        <p
          style={{
            margin: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 12,
            fontWeight: 500,
            lineHeight: 1.5,
            color: 'var(--nb-text-primary)',
          }}
        >
          <Eye size={14} strokeWidth={1.8} className="gold-text" aria-hidden="true" />
          {t('parent.previewTitle')}
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <span className="nisbet-input" style={{ flex: '1 1 220px' }}>
            <input
              value={previewQuery}
              onChange={(event) => {
                setPreviewQuery(event.target.value);
                setPreview(null);
                setPreviewError(null);
              }}
              placeholder={t('parent.previewPlaceholder')}
              aria-label={t('parent.previewPlaceholder')}
              autoComplete="off"
              type="search"
            />
          </span>
          <button
            type="submit"
            disabled={previewing}
            className="nisbet-btn nisbet-btn--secondary"
            style={{ flexShrink: 0 }}
          >
            <span>
              {previewing ? (
                <Loader2 size={13} strokeWidth={2} aria-hidden="true" className="page-spin" />
              ) : (
                <Eye size={13} strokeWidth={1.8} aria-hidden="true" />
              )}
              {t('parent.preview')}
            </span>
          </button>
        </div>
        {preview ? (
          <p
            role="status"
            className="gold-text"
            style={{ margin: 0, fontSize: 11.5, lineHeight: 1.6, overflowWrap: 'anywhere' }}
          >
            {t('parent.previewResult', {
              count: preview.hidden,
              hidden: preview.hidden,
              total: preview.total,
              query: preview.query,
            })}
          </p>
        ) : null}
        <ErrorLine>{previewError}</ErrorLine>
      </form>

      <div
        className="settings-divider-top"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <p className="settings-note" style={{ margin: 0, maxWidth: '28rem' }}>
          {t('parent.storageNote')}
        </p>
        <button
          type="button"
          onClick={reset}
          className="nisbet-btn nisbet-btn--ghost nisbet-btn--sm"
        >
          <RotateCcw size={13} strokeWidth={1.8} aria-hidden="true" />
          {t('parent.reset')}
        </button>
      </div>
    </fieldset>
  );
}
