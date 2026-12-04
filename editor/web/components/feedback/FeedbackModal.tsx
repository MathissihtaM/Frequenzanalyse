"use client";

import "./feedback.css";

import { useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";

import Icon from "@/components/ui/Icon";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { useModalFocus } from "@/lib/use-modal-focus";
import { feedbackSection, sendWebFeedback, type FeedbackCategory } from "@/lib/web-feedback";

export default function FeedbackModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open || typeof document === "undefined") return null;
  return createPortal(<FeedbackForm onClose={onClose} />, document.body);
}

function FeedbackForm({ onClose }: { onClose: () => void }) {
  const t = useTranslations();
  const { locale } = useLocale();
  const dialogRef = useRef<HTMLDivElement>(null);
  const pendingRef = useRef(false);
  const [category, setCategory] = useState<FeedbackCategory>("idea");
  const [text, setText] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const close = () => { if (!pendingRef.current) onClose(); };
  useModalFocus(dialogRef, true, close);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pendingRef.current) return;
    pendingRef.current = true;
    setBusy(true);
    setError("");
    try {
      await sendWebFeedback({ category, text: text.trim(), contactEmail: contactEmail.trim(),
        language: locale, section: feedbackSection(window.location.pathname), website });
      setSent(true);
    } catch (reason) {
      const code = reason && typeof reason === "object" && "code" in reason ? String(reason.code) : "";
      setError(reason instanceof Error && reason.message === "feedback-unavailable"
        ? t("feedback.unavailable")
        : code.endsWith("resource-exhausted") ? t("feedback.rateLimited") : t("feedback.sendFailed"));
    } finally {
      pendingRef.current = false;
      setBusy(false);
    }
  };

  return <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="pm-feedback-title"
    className="pm-feedback-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
    <div className="pm-feedback-dialog">
      <div className="pm-feedback-head">
        <div><h2 id="pm-feedback-title">{t("feedback.title")}</h2><p>{t("feedback.description")}</p></div>
        <button type="button" className="pm-feedback-close" onClick={close} aria-label={t("common.close")}><Icon name="close" size={18} /></button>
      </div>
      {sent ? <div className="pm-feedback-done" role="status">
        <p>{t("feedback.thanks")}</p>
        <button type="button" onClick={close}>{t("common.close")}</button>
      </div> : <form onSubmit={submit} className="pm-feedback-form">
        <fieldset><legend>{t("feedback.category")}</legend><div className="pm-feedback-options">
          {(["bug", "idea", "other"] as const).map((value) => <label key={value}>
            <input type="radio" name="feedback-category" value={value} checked={category === value} onChange={() => setCategory(value)} />
            {t(`feedback.${value}`)}
          </label>)}
        </div></fieldset>
        <label className="pm-feedback-field">{t("feedback.message")}
          <textarea data-modal-autofocus value={text} onChange={(event) => setText(event.target.value)}
            minLength={10} maxLength={2000} required rows={5} placeholder={t("feedback.messagePlaceholder")} />
        </label>
        <label className="pm-feedback-field">{t("feedback.contactEmail")}
          <input type="email" value={contactEmail} onChange={(event) => setContactEmail(event.target.value)}
            maxLength={254} autoComplete="email" placeholder={t("feedback.contactPlaceholder")} />
        </label>
        <label className="pm-feedback-trap" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} /></label>
        <p className="pm-feedback-note">{t("feedback.privacyNote")}</p>
        {error && <p className="pm-feedback-error" role="alert">{error}</p>}
        <div className="pm-feedback-actions"><button type="button" onClick={close}>{t("common.cancel")}</button>
          <button type="submit" disabled={busy}>{busy ? t("feedback.sending") : t("feedback.send")}</button>
        </div>
      </form>}
    </div>
  </div>;
}
