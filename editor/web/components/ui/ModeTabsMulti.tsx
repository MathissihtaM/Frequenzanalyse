"use client";

export type ModeTabMultiOption = {
  value: string | number;
  label: string;
};

type Props = {
  ariaLabel?: string;
  options: readonly ModeTabMultiOption[];
  values: (string | number)[];
  onToggle?: (value: string | number, active: boolean) => void;
  className?: string;
  size?: "sm" | "md";
};

/**
 * Multi-select sibling of ModeTabs — same segmented visual language
 * but each segment toggles independently (0..n active).
 */
export default function ModeTabsMulti({
  ariaLabel,
  options,
  values,
  onToggle,
  className = "",
  size = "md",
}: Props) {
  const active = new Set(values);

  return (
    <div
      className={`mode-tabs${size === "sm" ? " mode-tabs-sm" : ""} ${className}`}
      role="group"
      aria-label={ariaLabel}
    >
      {options.map((opt) => {
        const isActive = active.has(opt.value);
        return (
          <button
            key={String(opt.value)}
            type="button"
            aria-pressed={isActive}
            onClick={() => onToggle?.(opt.value, !isActive)}
            className={isActive ? "mode-tab mode-tab-active" : "mode-tab"}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
