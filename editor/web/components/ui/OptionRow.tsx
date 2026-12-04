import type { ReactNode } from "react";

type Props = {
  type?: "checkbox" | "radio";
  name?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  swatchColor?: string;
  statusLabel?: string;
  statusOn?: boolean;
  className?: string;
};

export default function OptionRow({
  type = "checkbox",
  name,
  checked,
  onChange,
  title,
  description,
  swatchColor,
  statusLabel,
  statusOn,
  className = "",
}: Props) {
  const isOn = statusOn ?? checked;
  const struck = checked === false && !!statusLabel;

  return (
    <label
      className={`flex cursor-pointer items-start gap-2.5 px-3.5 py-2.5 transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800/50 ${className}`}
    >
      <input
        type={type}
        name={name}
        checked={checked}
        onChange={(e) => onChange(type === "radio" ? true : e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-neutral-900 dark:accent-neutral-100"
      />
      {swatchColor ? (
        <span
          className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: swatchColor }}
          aria-hidden
        />
      ) : null}
      <span className="min-w-0 flex-1">
        <span
          className={`block text-sm font-medium ${
            struck
              ? "text-neutral-400 line-through dark:text-neutral-500"
              : "text-neutral-800 dark:text-neutral-200"
          }`}
        >
          {title}
        </span>
        {description ? (
          <span className="mt-0.5 block text-xs text-neutral-500 dark:text-neutral-400">{description}</span>
        ) : null}
      </span>
      {statusLabel ? (
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            isOn
              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400"
              : "bg-neutral-100 text-neutral-400 dark:bg-neutral-800 dark:text-neutral-500"
          }`}
        >
          {statusLabel}
        </span>
      ) : null}
    </label>
  );
}
