import type { ReactNode } from "react";

type Props = {
  divided?: boolean;
  children: ReactNode;
  className?: string;
};

export default function SettingsCard({ divided = false, children, className = "" }: Props) {
  if (divided) {
    return (
      <div
        className={`overflow-hidden rounded-lg border border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-900 ${className}`}
      >
        {Array.isArray(children)
          ? children.map((child, i) => (
              <div
                key={i}
                className={i > 0 ? "border-t border-neutral-200 dark:border-neutral-800" : undefined}
              >
                {child}
              </div>
            ))
          : children}
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col gap-3.5 rounded-lg border border-neutral-200 bg-white p-4 dark:border-neutral-700 dark:bg-neutral-900 ${className}`}
    >
      {children}
    </div>
  );
}
