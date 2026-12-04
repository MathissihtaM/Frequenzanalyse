"use client";

import { useRef, useState } from "react";
import { createPortal } from "react-dom";

import LegalFooterLinks from "@/components/legal/LegalFooterLinks";
import Icon from "@/components/ui/Icon";
import ModeTabs from "@/components/ui/ModeTabs";
import { useAuth } from "@/lib/auth-context";
import { trackEvent } from "@/lib/analytics";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { useModalFocus } from "@/lib/use-modal-focus";

type Mode = "signin" | "signup";

type Props = {
  open: boolean;
  onClose: () => void;
  initialMode?: Mode;
  onAuthenticated?: () => void;
};

export default function AuthModal({ open, onClose, onAuthenticated = onClose, initialMode = "signin" }: Props) {
  if (!open) return null;
  if (typeof document === "undefined") return null;
  return createPortal(
    <AuthModalInner key={String(initialMode)} onClose={onClose} onAuthenticated={onAuthenticated} initialMode={initialMode} />,
    document.body,
  );
}

function AuthModalInner({
  onClose,
  onAuthenticated,
  initialMode,
}: {
  onClose: () => void;
  initialMode: Mode;
  onAuthenticated: () => void;
}) {
  const { signInEmail, signUpEmail, signInGoogle, resetPassword, configured } = useAuth();
  const { messages } = useLocale();
  const t = useTranslations();
  const [mode, setMode] = useState<Mode | "reset">(initialMode);
  const [resetSent, setResetSent] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pendingRef = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const close = () => {
    if (!pendingRef.current) onClose();
  };
  useModalFocus(dialogRef, true, close);

  const describeError = (err: unknown): string => {
    if (typeof err === "object" && err !== null && "code" in err && typeof err.code === "string") {
      const authErrors = messages.authErrors as Record<string, string>;
      return authErrors[err.code] ?? t("common.authFailed");
    }
    if (err instanceof Error) return err.message;
    return t("common.unknownError");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (pendingRef.current) return;
    pendingRef.current = true;
    setBusy(true);
    setError(null);
    try {
      if (mode === "reset") {
        await resetPassword(email.trim());
        setResetSent(true);
        return;
      }
      if (mode === "signin") {
        await signInEmail(email.trim(), password);
        void trackEvent({ name: "auth_login", params: { method: "email" } });
      } else {
        await signUpEmail(email.trim(), password, displayName);
        void trackEvent({ name: "auth_signup", params: { method: "email" } });
      }
      onAuthenticated();
    } catch (err) {
      setError(describeError(err));
    } finally {
      pendingRef.current = false;
      setBusy(false);
    }
  };

  const onGoogle = async () => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setBusy(true);
    setError(null);
    try {
      await signInGoogle();
      void trackEvent({ name: "auth_login", params: { method: "google" } });
      onAuthenticated();
    } catch (err) {
      setError(describeError(err));
    } finally {
      pendingRef.current = false;
      setBusy(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) close();
      }}
      onClick={(e) => e.stopPropagation()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="my-auto w-full max-w-sm shrink-0 rounded-xl border border-neutral-200 bg-white p-6 shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
        <div className="mb-4 flex items-center justify-between">
          <h2
            id="auth-modal-title"
            className="text-base font-semibold text-neutral-900 dark:text-neutral-100"
          >
            {mode === "reset" ? t("common.resetPassword") : mode === "signin" ? t("common.signIn") : t("common.signUp")}
          </h2>
          <button
            type="button"
            onClick={close}
            disabled={busy}
            className="rounded-md p-1 text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
            aria-label={t("common.close")}
          >
            <Icon name="close" size={16} strokeWidth={1.75} />
          </button>
        </div>

        {!configured ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
            {t("common.authNotConfigured")}
          </div>
        ) : (
          <>
            {mode !== "reset" && <ModeTabs
              ariaLabel={t("common.signIn")}
              role="tablist"
              value={mode}
              onChange={(m) => {
                if (pendingRef.current) return;
                setMode(m);
                setError(null);
              }}
              options={[
                { id: "signin" as const, label: t("common.signIn") },
                { id: "signup" as const, label: t("common.signUp") },
              ]}
              className="mb-4 w-full [&>button]:flex-1"
            />}

            {resetSent ? (
              <p role="status" className="text-sm">{t("common.resetEmailConfirmation")}</p>
            ) : <form onSubmit={submit} className="flex flex-col gap-3">
              {mode === "signup" && (
                <label className="flex flex-col gap-1 text-xs">
                  <span className="text-neutral-600 dark:text-neutral-400">
                    {t("common.displayNameOptional")}
                  </span>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    autoComplete="name"
                    className="rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-sm text-neutral-900 outline-none focus:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:focus:border-neutral-500"
                  />
                </label>
              )}
              <label className="flex flex-col gap-1 text-xs">
                <span className="text-neutral-600 dark:text-neutral-400">{t("common.email")}</span>
                <input
                  type="email"
                  readOnly={busy}
                  data-modal-autofocus
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                  className="rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-sm text-neutral-900 outline-none focus:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:focus:border-neutral-500"
                />
              </label>
              {mode !== "reset" && <label className="flex flex-col gap-1 text-xs">
                <span className="text-neutral-600 dark:text-neutral-400">{t("common.password")}</span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  className="rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-sm text-neutral-900 outline-none focus:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:focus:border-neutral-500"
                />
              </label>}
              {mode === "signin" && (
                <button type="button" disabled={busy} className="self-end text-xs underline"
                  onClick={() => {
                    setMode("reset");
                    setPassword("");
                    setError(null);
                    dialogRef.current?.querySelector<HTMLInputElement>('input[type="email"]')?.focus();
                  }}>
                  {t("common.forgotPassword")}
                </button>
              )}

              {error && (
                <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-100">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="mt-1 rounded-md bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-neutral-800 disabled:opacity-60 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-white"
              >
                {busy ? "…" : mode === "reset" ? t("common.sendResetLink") : mode === "signin" ? t("common.signIn") : t("common.createAccount")}
              </button>
            </form>}

            {mode === "reset" ? (
              <button type="button" disabled={busy} className="mt-4 text-sm underline"
                onClick={() => {
                  setResetSent(false);
                  setError(null);
                  setMode("signin");
                }}>
                {t("common.backToSignIn")}
              </button>
            ) : <>
            <div className="my-4 flex items-center gap-2 text-[11px] uppercase tracking-wide text-neutral-400">
              <span className="h-px flex-1 bg-neutral-200 dark:bg-neutral-700" />
              {t("common.or")}
              <span className="h-px flex-1 bg-neutral-200 dark:bg-neutral-700" />
            </div>

            <button
              type="button"
              onClick={onGoogle}
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm font-medium text-neutral-800 transition-colors hover:bg-neutral-50 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800"
            >
              <GoogleIcon />
              {t("common.continueWithGoogle")}
            </button>
            </>}

            <LegalFooterLinks className="mt-4 justify-center border-t border-neutral-200 pt-4 text-xs dark:border-neutral-700" />
          </>
        )}
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A10.96 10.96 0 001 12c0 1.77.42 3.45 1.18 4.93l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}
