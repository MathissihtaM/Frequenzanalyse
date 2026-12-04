import Icon, { type IconName } from "@/components/ui/Icon";

type Props = {
  icon: IconName;
  label: string;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  className?: string;
  size?: "sm" | "md" | "lg";
};

const SIZE_CLASS = {
  sm: "h-7 w-7",
  md: "h-8 w-8",
  lg: "h-9 w-9",
} as const;

const ICON_SIZE = {
  sm: 15,
  md: 16,
  lg: 18,
} as const;

export default function IconButton({
  icon,
  label,
  onClick,
  active = false,
  disabled,
  className = "",
  size = "sm",
}: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      className={`grid ${SIZE_CLASS[size]} shrink-0 place-items-center rounded-[var(--radius-md)] border-0 bg-transparent text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--fg-strong)] disabled:cursor-not-allowed disabled:opacity-40 ${
        active ? "bg-[var(--bg-active)] text-[var(--fg-strong)]" : ""
      } ${className}`}
    >
      <Icon name={icon} size={ICON_SIZE[size]} />
    </button>
  );
}
