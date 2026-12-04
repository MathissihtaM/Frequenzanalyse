import { formatNumber } from "@/lib/i18n/format";

type Props = {
  label: string;
  value: number;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
  className?: string;
};

export default function LabeledSlider({
  label,
  value,
  unit = "%",
  min = 0,
  max = 100,
  step = 1,
  onChange,
  className = "",
}: Props) {
  const display =
    unit === "%" ? `${Math.round(value)}${unit}` : `${formatNumber(value, { minimumFractionDigits: unit === "px" ? 1 : 0, maximumFractionDigits: unit === "px" ? 1 : 0, useGrouping: false })}${unit}`;

  return (
    <label className={`flex flex-col gap-1.5 ${className}`}>
      <span className="text-xs text-neutral-500 dark:text-neutral-400">
        {label}{" "}
        <span className="font-mono text-neutral-400 dark:text-neutral-500">({display})</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-neutral-900 dark:accent-neutral-100"
      />
    </label>
  );
}
