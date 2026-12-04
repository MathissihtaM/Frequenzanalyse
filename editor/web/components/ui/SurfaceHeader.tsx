import type { ReactNode } from "react";

import Icon, { type IconName } from "@/components/ui/Icon";

type Props = {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** Optional icon in bordered square (28×28). */
  icon?: IconName;
  /** Zusatz neben dem Titel (z. B. Favoriten-Stern). */
  titleAddon?: ReactNode;
  sticky?: boolean;
  className?: string;
  /** Nur bei sticky: max-width-Container-Klasse (default max-w-2xl). */
  containerClassName?: string;
};

function TitleHeading({ title, compact }: { title: ReactNode; compact?: boolean }) {
  if (typeof title !== "string") return <>{title}</>;
  const cls = compact
    ? "text-lg font-semibold text-[var(--fg-strong)]"
    : "text-2xl font-semibold text-[var(--fg-strong)]";
  return <h1 className={cls}>{title}</h1>;
}

function DescriptionBlock({ description }: { description: ReactNode }) {
  if (!description) return null;
  if (typeof description === "string") {
    return (
      <p className="max-w-3xl text-[15px] text-[var(--fg-subtle)]">{description}</p>
    );
  }
  return <>{description}</>;
}

/**
 * Gemeinsame Kopfzeile für Statistik-Detailseiten, Analytics und Map-Settings/-Appearance.
 */
export default function SurfaceHeader({
  title,
  description,
  actions,
  icon,
  titleAddon,
  sticky,
  className = "",
  containerClassName = "max-w-2xl",
}: Props) {
  const titleBlock = (
    <div className="min-w-0 flex-1">
      <div className="mb-1 flex flex-wrap items-center gap-3">
        {icon ? (
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-surface-muted)] text-[var(--fg-muted)]">
            <Icon name={icon} size={15} />
          </span>
        ) : null}
        <TitleHeading title={title} compact={sticky} />
        {titleAddon}
      </div>
      <DescriptionBlock description={description} />
    </div>
  );

  if (sticky) {
    return (
      <header
        className={`sticky top-0 z-10 border-b border-[var(--border-default)] bg-[var(--bg-surface)]/95 backdrop-blur ${className}`}
      >
        <div
          className={`mx-auto flex ${containerClassName} items-center justify-between gap-3 px-4 py-3`}
        >
          <TitleHeading title={title} compact />
          {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
        </div>
      </header>
    );
  }

  return (
    <div className={className}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        {titleBlock}
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}
