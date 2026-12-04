"use client";
import "@/lib/i18n/ns/map";

import Link from "next/link";
import { RedispatchMapLoader } from "@/figures/RedispatchMapLoader";
import { useTranslations } from "@/lib/i18n/locale-context";
import styles from "@/figures/RedispatchMapPanel.module.css";

export default function RedispatchPageBody() {
  const t = useTranslations();
  return (
    <div className={styles.page}>
      <header className="pm-maps-head">
        <h1>{t("map.redispatchMapTitle")}</h1>
        <div className={styles.headerActions}>
          <Link href="/statistics/grid/redispatch-events">{t("map.redispatchTimeseriesLink")}</Link>
          <span className="pm-badge pm-badge-de">{t("common.coverageDe")}</span>
        </div>
      </header>
      <section className={styles.card} aria-label={t("map.redispatchMapAria")}>
        <RedispatchMapLoader layout="fullscreen" />
      </section>
    </div>
  );
}
