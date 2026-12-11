'use client';

import { SignInMethods } from '@omniop/contracts';
import { type FormEvent, useEffect, useId, useState } from 'react';
import { apiRequest } from '../../lib/api';
import {
  sendSignInCode,
  signInErrorMessage,
  startSocialSignIn,
  verifySignInCode,
} from '../../lib/auth-client';
import { en } from '../../lib/i18n/en';

type Props = { next: string; initialEmail: string; initialError: string | null };

const field =
  'block min-h-11 w-full rounded-xl border border-line-strong bg-surface px-4 text-fg placeholder:text-faint focus-visible:border-focus';
const primary =
  'flex min-h-11 w-full items-center justify-center rounded-full bg-accent px-5 font-medium text-on-accent disabled:opacity-60';
const quiet =
  'inline-flex min-h-11 items-center rounded-full px-3 text-muted text-sm hover:text-fg';

export function SignInForm({ next, initialEmail, initialError }: Props) {
  const t = en.auth;
  const id = useId();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(initialError?.toLowerCase() ?? null);
  const [methods, setMethods] = useState<SignInMethods | null>(null);
  // Until the methods arrive, assume email works (the usual case) so the form doesn't flash.
  const emailEnabled = methods ? methods.email : true;

  useEffect(() => {
    let active = true;
    void apiRequest('/v1/sign-in-methods', {}, SignInMethods).then((result) => {
      if (active && result.ok) setMethods(result.data);
    });
    return () => {
      active = false;
    };
  }, []);

  async function sendCode(event?: FormEvent) {
    event?.preventDefault();
    setBusy(true);
    setErrorCode(null);
    const result = await sendSignInCode(email);
    setBusy(false);
    if (!result.ok) {
      setErrorCode(result.code);
      return;
    }
    setCode('');
    setStep('code');
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrorCode(null);
    const result = await verifySignInCode(email, code);
    if (!result.ok) {
      setBusy(false);
      setErrorCode(result.code);
      return;
    }
    window.location.assign(next);
  }

  return (
    <div className="space-y-6">
      {errorCode ? (
        <div className="space-y-1">
          <p role="alert" className="text-danger-fg text-sm">
            {signInErrorMessage(errorCode)}
          </p>
          {errorCode === 'invite_required' ? (
            <a href="/waitlist" className="text-accent-fg text-sm underline underline-offset-4">
              {t.joinWaitlist}
            </a>
          ) : null}
        </div>
      ) : null}

      {!emailEnabled ? null : step === 'email' ? (
        <form onSubmit={sendCode} className="space-y-3">
          <label htmlFor={`${id}-email`} className="block font-medium text-sm">
            {t.emailLabel}
          </label>
          <input
            id={`${id}-email`}
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={field}
          />
          <button type="submit" disabled={busy} className={primary}>
            {busy ? t.sending : t.sendCode}
          </button>
        </form>
      ) : (
        <form onSubmit={verify} className="space-y-3">
          <p role="status" className="text-muted text-sm">
            {t.codeSent}
          </p>
          {methods?.signup === 'open' ? null : (
            <p className="text-muted text-sm">
              {t.noInvite}{' '}
              <a href="/waitlist" className="text-accent-fg underline underline-offset-4">
                {t.joinWaitlist}
              </a>
            </p>
          )}
          <label htmlFor={`${id}-code`} className="block font-medium text-sm">
            {t.codeLabel}
          </label>
          <input
            id={`${id}-code`}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            required
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
            className={`${field} font-mono text-lg tracking-[0.3em]`}
          />
          <button type="submit" disabled={busy} className={primary}>
            {busy ? t.verifying : t.verify}
          </button>
          <div className="flex flex-wrap justify-between gap-2">
            <button type="button" onClick={() => void sendCode()} className={quiet}>
              {t.resend}
            </button>
            <button
              type="button"
              onClick={() => {
                setStep('email');
                setErrorCode(null);
              }}
              className={quiet}
            >
              {t.changeEmail}
            </button>
          </div>
        </form>
      )}

      {methods && !methods.email && !methods.google && !methods.github ? (
        <p role="status" className="text-muted text-sm">
          {t.noMethods}
        </p>
      ) : null}

      {methods && (methods.google || methods.github) ? (
        <div className="space-y-3">
          {emailEnabled ? <p className="text-center text-faint text-sm">{t.or}</p> : null}
          {(['google', 'github'] as const)
            .filter((provider) => methods[provider])
            .map((provider) => (
              <button
                key={provider}
                type="button"
                onClick={() => void startSocialSignIn(provider, next)}
                className="flex min-h-11 w-full items-center justify-center rounded-full border border-line-strong px-5 font-medium text-fg hover:bg-raised"
              >
                {t.continueWith[provider]}
              </button>
            ))}
        </div>
      ) : null}

      <p className="text-muted text-xs">
        {t.agree}{' '}
        <a href="/terms" className="underline underline-offset-4 hover:text-fg">
          {t.termsLink}
        </a>{' '}
        {t.and}{' '}
        <a href="/privacy" className="underline underline-offset-4 hover:text-fg">
          {t.privacyLink}
        </a>
        .
      </p>
    </div>
  );
}
