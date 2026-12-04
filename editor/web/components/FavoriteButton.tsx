"use client";

import { useEffect, useRef, useState } from "react";

import AuthModal from "@/components/auth/AuthModal";
import Icon from "@/components/ui/Icon";
import { useAuth } from "@/lib/auth-context";
import {
  addFavorite,
  favoriteIdForHref,
  removeFavorite,
  subscribeFavorites,
  type UserFavorite,
} from "@/lib/user-data";
import { dataLoadFailedMessage } from "@/lib/user-facing-messages";
import { trackEvent } from "@/lib/analytics";
import { favoriteStatParams, shouldTrackGuestSaveIntent } from "@/lib/favorite-analytics-params";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";

type Props = {
  href: string;
  label: string;
  className?: string;
  /** Nur Stern-Icon, ohne Text — für Kacheln in der Übersicht. */
  compact?: boolean;
};

/**
 * Stern-Button zum Favorisieren der aktuellen Seite. Zeigt bei nicht
 * eingeloggten Nutzern ein Auth-Modal beim Klick.
 */
export default function FavoriteButton({ href, label, className, compact }: Props) {
  const { user, configured } = useAuth();
  const { locale } = useLocale();
  const t = useTranslations();
  const [favorites, setFavorites] = useState<UserFavorite[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const guestIntentSentRef = useRef(false);

  useEffect(() => {
    if (!user) {
      setFavorites(null);
      return;
    }
    const unsub = subscribeFavorites(user.uid, setFavorites);
    return () => unsub();
  }, [user]);

  const isFav = !!favorites?.some((f) => f.id === favoriteIdForHref(href));

  const onClick = async () => {
    setError(null);
    if (!configured) {
      setError(t("favorites.unavailable"));
      return;
    }
    if (!user) {
      if (shouldTrackGuestSaveIntent(guestIntentSentRef.current)) {
        void trackEvent({
          name: "favorite_save_intent",
          params: favoriteStatParams(href),
        });
        guestIntentSentRef.current = true;
      }
      setAuthOpen(true);
      return;
    }
    setBusy(true);
    try {
      const statParams = favoriteStatParams(href);
      if (isFav) {
        await removeFavorite(user.uid, href);
        void trackEvent({ name: "favorite_removed", params: statParams });
      } else {
        await addFavorite(user.uid, href, label);
        void trackEvent({ name: "favorite_added", params: statParams });
      }
    } catch (err) {
      setError(dataLoadFailedMessage(err instanceof Error ? err.message : null, locale));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        title={
          !user
            ? t("favorites.signInToSave")
            : isFav
              ? t("favorites.remove")
              : t("favorites.save")
        }
        aria-pressed={isFav}
        className={`inline-flex items-center gap-1.5 rounded-md border transition-colors disabled:opacity-60 ${
          compact ? "border-transparent bg-transparent p-0.5 hover:bg-[var(--bg-hover)]" : "px-2 py-1 text-xs"
        } ${
          isFav
            ? compact
              ? "text-amber-700 dark:text-amber-300"
              : "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-100"
            : compact
              ? "text-[var(--fg-faint)] hover:text-[var(--fg-muted)]"
              : "border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800"
        } ${className ?? ""}`}
      >
        <Icon name="star" size={14} strokeWidth={1.5} fill={isFav ? "currentColor" : "none"} className="h-3.5 w-3.5" />
        {!compact ? <span>{t("favorites.label")}</span> : null}
      </button>
      {error && (
        <span className="ml-2 text-xs text-amber-700 dark:text-amber-300">{error}</span>
      )}
      <AuthModal
        open={authOpen}
        onClose={() => {
          setAuthOpen(false);
          guestIntentSentRef.current = false;
        }}
        initialMode="signin"
      />
    </>
  );
}
