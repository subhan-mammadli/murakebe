import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { isKidsEdition } from '@/lib/native';
import {
  isUsernameAsked,
  saveUsername,
  skipUsername,
  USERNAME_MAX_LENGTH,
  useUsername,
} from '@/lib/username';

/**
 * Asked exactly once, on the first launch. There is no required value and no
 * way to get stuck: an empty field, Skip, Escape or a backdrop click all close
 * the prompt for good. The name is local-only; it is never sent to the usage
 * counter or anywhere else.
 */
export function UsernameOnboarding() {
  const { t } = useTranslation();
  const username = useUsername();
  const [value, setValue] = useState('');
  const [canAutoFocus] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: fine)').matches,
  );
  const titleId = useId();
  const privacyId = useId();
  const inputId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const show = !username.asked && !isKidsEdition();

  useEffect(() => {
    if (!show) return;
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    if (canAutoFocus) {
      inputRef.current?.focus();
    } else {
      // Focus the heading on touch so the keyboard does not cover the prompt.
      titleRef.current?.focus();
    }
  }, [show, canAutoFocus]);

  if (!show) return null;

  const commit = () => {
    saveUsername(value);
  };

  const skip = () => {
    skipUsername();
  };

  const trimmed = value.trim();

  return (
    <dialog
      ref={dialogRef}
      className="username-dialog"
      aria-labelledby={titleId}
      onClose={() => {
        // Escape closes the dialog natively; treat it like Skip, once.
        if (!isUsernameAsked()) skipUsername();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) skip();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          skip();
        }
      }}
    >
      <div className="nisbet-modal">
        <div className="nisbet-modal-inner">
          <p className="nisbet-overline" style={{ margin: '0 0 6px' }}>
            {t('onboarding.eyebrow')}
          </p>
          <h2
            id={titleId}
            ref={titleRef}
            tabIndex={-1}
            className="nisbet-modal-title"
            style={{ outline: 'none' }}
          >
            {t('onboarding.title')}
          </h2>
          <p className="nisbet-modal-desc" style={{ marginBottom: 0 }}>
            {t('onboarding.description')}
          </p>
          <form
            className="username-form"
            onSubmit={(event) => {
              event.preventDefault();
              commit();
            }}
          >
            <label className="nisbet-field" htmlFor={inputId}>
              <span className="nisbet-field-label">{t('onboarding.label')}</span>
              <span className="nisbet-input">
                <input
                  id={inputId}
                  ref={inputRef}
                  type="text"
                  value={value}
                  onChange={(event) => setValue(event.target.value)}
                  placeholder={t('onboarding.placeholder')}
                  maxLength={USERNAME_MAX_LENGTH}
                  autoComplete="nickname"
                  autoCapitalize="words"
                  enterKeyHint="done"
                  spellCheck={false}
                  aria-describedby={privacyId}
                />
              </span>
            </label>
            <p id={privacyId} className="username-note">
              {t('onboarding.privacyNote')}
            </p>
            <div className="username-actions">
              {trimmed ? (
                <>
                  <button type="button" className="nisbet-btn nisbet-btn--ghost" onClick={skip}>
                    {t('onboarding.skip')}
                  </button>
                  <button type="submit" className="nisbet-btn nisbet-btn--primary">
                    {t('onboarding.save')}
                  </button>
                </>
              ) : (
                <button type="button" className="nisbet-btn nisbet-btn--primary" onClick={skip}>
                  {t('onboarding.skip')}
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </dialog>
  );
}
