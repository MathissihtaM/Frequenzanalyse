import Icon, { type IconName } from "@/components/ui/Icon";
import type { StatisticsDashboardSection } from "@/lib/statistics-sidebar-nav";

export const STATISTICS_SECTION_ICON_NAME: Record<
  Exclude<StatisticsDashboardSection, "overview">,
  IconName
> = {
  markt: "trending",
  erzeugung: "feedIn",
  last: "consumption",
  international: "globe",
  netz: "gridNetwork",
};

type SectionProps = {
  section: Exclude<StatisticsDashboardSection, "overview">;
  size?: number;
  className?: string;
};

export function StatisticsSectionIcon({ section, size, className }: SectionProps) {
  return <Icon name={STATISTICS_SECTION_ICON_NAME[section]} size={size} className={className} />;
}

export function SectionIconTrending() {
  return <Icon name="trending" />;
}

export function SectionIconBolt() {
  return <Icon name="bolt" />;
}

export function SectionIconConsumption() {
  return <Icon name="consumption" />;
}

export function SectionIconFeedIn() {
  return <Icon name="feedIn" />;
}

export function SectionIconGlobe() {
  return <Icon name="globe" />;
}

export function SectionIconGrid() {
  return <Icon name="gridNetwork" />;
}
