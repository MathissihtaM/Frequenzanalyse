"use client";

type LegendItem = {
  key: string;
  label: string;
  color: string;
};

type Props = {
  items: readonly LegendItem[];
  hiddenKeys: ReadonlySet<string>;
  onToggle: (key: string) => void;
  className?: string;
};

/** Klickbare Legende außerhalb von Recharts (Wind, Grenzflüsse). */
export default function ClickableSeriesLegend({ items, hiddenKeys, onToggle, className }: Props) {
  return (
    <div className={className ?? "flex flex-wrap items-center gap-x-4 gap-y-2"}>
      {items.map((item) => {
        const hidden = hiddenKeys.has(item.key);
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onToggle(item.key)}
            className="flex cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-xs text-neutral-700 dark:text-neutral-200"
            aria-pressed={!hidden}
          >
            <span
              className="inline-block size-2 shrink-0 rounded-full"
              style={{ backgroundColor: hidden ? "#a3a3a3" : item.color, opacity: hidden ? 0.45 : 1 }}
              aria-hidden
            />
            <span style={{ opacity: hidden ? 0.45 : 1, color: hidden ? "#a3a3a3" : undefined }}>
              {item.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
