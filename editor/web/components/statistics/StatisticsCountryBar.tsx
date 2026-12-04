"use client";

import CountrySelector from "@/components/CountrySelector";

type Props = {
  className?: string;
};

export default function StatisticsCountryBar({ className = "" }: Props) {
  return (
    <div
      className={`flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-3 md:px-6 ${className}`}
    >
      <CountrySelector className="min-w-[220px]" />
    </div>
  );
}
