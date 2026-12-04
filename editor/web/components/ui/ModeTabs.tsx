"use client";

export type ModeTabOption<T extends string = string> = {
  id: T;
  label: string;
  disabled?: boolean;
  title?: string;
  /** Outline style when active (e.g. „Benutzerdefiniert“ preset). */
  activeStyle?: "filled" | "outline";
};

type Props<T extends string> = {
  ariaLabel: string;
  options: readonly ModeTabOption<T>[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
  role?: "tablist" | "group";
  size?: "sm" | "md" | "lg";
};

function modeTabsSizeClass(size: "sm" | "md" | "lg"): string {
  if (size === "sm") return " mode-tabs-sm";
  if (size === "lg") return " mode-tabs-lg";
  return "";
}

export default function ModeTabs<T extends string>({
  ariaLabel,
  options,
  value,
  onChange,
  className = "",
  role = "tablist",
  size = "md",
}: Props<T>) {
  return (
    <div
      className={`mode-tabs${modeTabsSizeClass(size)} ${className}`}
      role={role}
      aria-label={ariaLabel}
    >
      {options.map((opt) => {
        const active = value === opt.id;
        const isOutline = opt.activeStyle === "outline";
        const btnClass = active
          ? isOutline
            ? "mode-tab mode-tab-outline-active"
            : "mode-tab mode-tab-active"
          : "mode-tab";

        return (
          <button
            key={opt.id}
            type="button"
            role={role === "tablist" ? "tab" : undefined}
            aria-selected={role === "tablist" ? active : undefined}
            disabled={opt.disabled}
            title={opt.title}
            onClick={() => onChange(opt.id)}
            className={btnClass}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
