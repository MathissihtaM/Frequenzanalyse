import type { CSSProperties, ReactNode } from "react";

type IconDef = {
  viewBox?: string;
  strokeWidth?: number;
  content: ReactNode;
};

const ZONE_COMPARISON_STAR_RING_PATH =
  "M10.00,0.45L10.69,1.85L12.23,2.07L11.12,3.16L11.38,4.70L10.00,3.97L8.62,4.70L8.88,3.16L7.77,2.07L9.31,1.85Z M15.09,2.56L15.78,3.96L17.33,4.18L16.21,5.27L16.47,6.81L15.09,6.08L13.71,6.81L13.97,5.27L12.86,4.18L14.40,3.96Z M17.20,7.65L17.89,9.05L19.43,9.27L18.32,10.36L18.58,11.90L17.20,11.18L15.82,11.90L16.08,10.36L14.97,9.27L16.51,9.05Z M15.09,12.74L15.78,14.14L17.33,14.36L16.21,15.45L16.47,16.99L15.09,16.27L13.71,16.99L13.97,15.45L12.86,14.36L14.40,14.14Z M10.00,14.85L10.69,16.25L12.23,16.47L11.12,17.56L11.38,19.10L10.00,18.38L8.62,19.10L8.88,17.56L7.77,16.47L9.31,16.25Z M4.91,12.74L5.60,14.14L7.14,14.36L6.03,15.45L6.29,16.99L4.91,16.27L3.53,16.99L3.79,15.45L2.67,14.36L4.22,14.14Z M2.80,7.65L3.49,9.05L5.03,9.27L3.92,10.36L4.18,11.90L2.80,11.18L1.42,11.90L1.68,10.36L0.57,9.27L2.11,9.05Z M4.91,2.56L5.60,3.96L7.14,4.18L6.03,5.27L6.29,6.81L4.91,6.08L3.53,6.81L3.79,5.27L2.67,4.18L4.22,3.96Z";

const ICONS: Record<string, IconDef> = {
  trash: { content: <><path d="M4 6h12M8 3h4l1 3M5.5 6l.8 11h7.4l.8-11M8.5 9v5M11.5 9v5"/></> },
  pause: {
    content: <><path d="M7 4v12M13 4v12" /></>,
  },
  play: {
    content: <path d="M6 3.5l10 6.5-10 6.5z" />,
  },
  dashboard: {
    content: (
      <>
        <rect x="3" y="3" width="6.5" height="6.5" rx="1.2" />
        <rect x="10.5" y="3" width="6.5" height="6.5" rx="1.2" />
        <rect x="3" y="10.5" width="6.5" height="6.5" rx="1.2" />
        <rect x="10.5" y="10.5" width="6.5" height="6.5" rx="1.2" />
      </>
    ),
  },
  mapAtlas: {
    content: <><path d="M2.5 4.5l5-2 5 2 5-2v13l-5 2-5-2-5 2z" /><path d="M7.5 2.5v13M12.5 4.5v13" /></>,
  },
  powerFlows: {
    content: <><path d="M3 6h13l-3-3M16 6l-3 3M17 14H4l3-3M4 14l3 3" /></>,
  },
  powerPlant: {
    content: <><path d="M3 17V9l5 3V9l5 3V5h3v12zM13 3h3M6 15h1M10 15h1" /></>,
  },
  renewablePlants: {
    content: (
      <>
        <circle cx="6" cy="6.5" r="1" />
        <path d="M6 5.5V1.8M6.9 7l3.7 2.2M5.1 7L1.5 9.2M6 7.5v10M3.8 17.5h4.4" />
        <path d="M11 11h5.5l1.5 5.5H9.5zM12.8 11l-.6 5.5M14.7 11l.6 5.5M10.3 13.8h6.9M12 16.5v1M16 16.5v1" />
      </>
    ),
  },
  redispatch: {
    content: <><path d="M3.5 7a7 7 0 0111-3l2 2M16.5 3v3h-3M16.5 13a7 7 0 01-11 3l-2-2M3.5 17v-3h3" /><path d="M10.5 6.5l-3 4h3l-1 3 3-4h-3z" /></>,
  },
  mapPin: {
    content: (
      <>
        <path d="M10 10.5a2.25 2.25 0 100-4.5 2.25 2.25 0 000 4.5z" />
        <path d="M16.25 8.25c0 4.5-6.25 9-6.25 9S3.75 12.75 3.75 8.25a6.25 6.25 0 1112.5 0z" />
      </>
    ),
  },
  mapLayers: {
    content: (
      <>
        <path d="M10 3L3.5 6.5 10 10l6.5-3.5L10 3z" />
        <path d="M3.5 10L10 13.5 16.5 10" />
        <path d="M3.5 13.5L10 17l6.5-3.5" />
      </>
    ),
  },
  lineChart: {
    content: (
      <>
        <path d="M3 14l4.5-5 3 3.5L17 6" />
        <path d="M3 17h14" />
      </>
    ),
  },
  chartBars: {
    content: (
      <>
        <rect x="3.5" y="12" width="3" height="4.5" rx="0.6" />
        <rect x="8.5" y="4" width="3" height="12.5" rx="0.6" />
        <rect x="13.5" y="8" width="3" height="8.5" rx="0.6" />
      </>
    ),
  },
  chartSmall: {
    content: (
      <>
        <path d="M5 13v4M10 9v8M15 6v11" />
        <path d="M3 17h14" />
      </>
    ),
  },
  overview: {
    content: (
      <>
        <rect x="3" y="3" width="14" height="5" rx="1" />
        <path d="M3 11h6v6H3zM11 11h6v3h-6zM11 15h6v2h-6z" />
      </>
    ),
  },
  feedIn: {
    content: (
      <>
        <path d="M10 4v9M6.5 8.5L10 5l3.5 3.5" />
        <path d="M4 16h12" />
      </>
    ),
  },
  plus: {
    content: <path d="M10 4v12M4 10h12" />,
  },
  folder: {
    content: <path d="M3.5 6.5h4l1.5 2h8v8.5h-13.5z" />,
  },
  book: {
    content: (
      <>
        <path d="M5 4.5h5a2 2 0 012 2v11a2 2 0 00-2-2H5zM15 4.5h-5a2 2 0 00-2 2v11a2 2 0 012-2h5z" />
      </>
    ),
  },
  sparkles: {
    content: (
      <path d="M10 3v3M10 14v3M3 10h3M14 10h3M5.2 5.2l2.1 2.1M12.7 12.7l2.1 2.1M5.2 14.8l2.1-2.1M12.7 7.3l2.1-2.1" />
    ),
  },
  trending: {
    content: (
      <>
        <path d="M4 14l4-4 3 3 5-6" />
        <path d="M13 7h4v4" />
      </>
    ),
  },
  bolt: {
    content: <path d="M11 3L6 11h4l-1 6 7-9h-4l1-5z" />,
  },
  consumption: {
    content: (
      <>
        <path d="M10 4v9M6.5 9.5L10 13l3.5-3.5" />
        <path d="M4 16h12" />
      </>
    ),
  },
  globe: {
    content: (
      <>
        <circle cx="10" cy="10" r="7" />
        <path d="M3.6 7.3h12.8M3.6 12.7h12.8" />
        <path d="M10 3c1.6 2 2.4 5 2.4 7s-.8 5-2.4 7c-1.6-2-2.4-5-2.4-7s.8-5 2.4-7z" />
      </>
    ),
  },
  zoneComparison: {
    viewBox: "0 0 20 20",
    strokeWidth: 0,
    content: (
      <g transform="translate(10 10) scale(1.06) translate(-10 -10)">
        <path d={ZONE_COMPARISON_STAR_RING_PATH} fill="currentColor" stroke="none" />
      </g>
    ),
  },
  gridNetwork: {
    content: (
      <>
        <circle cx="5" cy="6" r="1.8" />
        <circle cx="15" cy="6" r="1.8" />
        <circle cx="10" cy="14" r="1.8" />
        <path d="M6.5 7l2.5 5M13.5 7l-2.5 5M6 6h8" />
      </>
    ),
  },
  menu: {
    content: (
      <>
        <path d="M2.5 4.5h11" />
        <path d="M2.5 8h11" />
        <path d="M2.5 11.5h11" />
      </>
    ),
  },
  search: {
    content: (
      <>
        <circle cx="7" cy="7" r="4.5" />
        <path d="M10.5 10.5L14 14" strokeLinecap="round" />
      </>
    ),
  },
  feedback: {
    content: <><path d="M3 3.5h14v10H8l-4.5 3v-3H3z" /><path d="M6 7h8M6 10h5" /></>,
  },
  user: {
    content: (
      <>
        <circle cx="10" cy="7" r="3.25" />
        <path d="M3.5 16.5c.7-2.6 3.2-4.5 6.5-4.5s5.8 1.9 6.5 4.5" />
      </>
    ),
  },
  chevron: {
    content: <path d="M6 4l4 4-4 4" />,
  },
  star: {
    content: (
      <path d="M10 2.5l2.39 4.84 5.34.78-3.86 3.76.91 5.32L10 14.77 5.22 17.2l.91-5.32-3.86-3.76 5.34-.78L10 2.5z" />
    ),
  },
  arrow: {
    content: <path d="M3 8h10M9 4l4 4-4 4" />,
  },
  close: {
    content: <path d="M5 5l10 10M15 5l-10 10" />,
  },
  link: {
    content: (
      <>
        <circle cx="5" cy="10" r="1.8" />
        <circle cx="14" cy="4.5" r="1.8" />
        <circle cx="14" cy="15.5" r="1.8" />
        <path d="M6.6 9.1l6-3.6M6.6 10.9l6 3.6" />
      </>
    ),
  },
  table: {
    content: (
      <>
        <path d="M6 3.5h6l3 3v10a1 1 0 01-1 1H6a1 1 0 01-1-1v-12a1 1 0 011-1z" />
        <path d="M12 3.5v3h3" />
        <path d="M10 9v5M8 12l2 2 2-2" />
      </>
    ),
  },
  image: {
    content: (
      <>
        <path d="M4 7.5h2.5l1-2h5l1 2H16a1 1 0 011 1v6.5a1 1 0 01-1 1H4a1 1 0 01-1-1V8.5a1 1 0 011-1z" />
        <circle cx="10" cy="11" r="2.6" />
      </>
    ),
  },
  warning: {
    viewBox: "0 0 16 16",
    strokeWidth: 1.5,
    content: (
      <>
        <path d="M8 1.5L14.5 13H1.5L8 1.5Z" strokeLinejoin="round" />
        <path d="M8 6v3.5" strokeLinecap="round" />
        <circle cx="8" cy="11.5" r="0.75" fill="currentColor" stroke="none" />
      </>
    ),
  },
  mapSearch: {
    viewBox: "0 0 24 24",
    strokeWidth: 2.2,
    content: (
      <>
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </>
    ),
  },
  mapPalette: {
    viewBox: "0 0 24 24",
    strokeWidth: 2,
    content: (
      <>
        <circle cx="13.5" cy="6.5" r="0.5" fill="currentColor" />
        <circle cx="17.5" cy="10.5" r="0.5" fill="currentColor" />
        <circle cx="8.5" cy="7.5" r="0.5" fill="currentColor" />
        <circle cx="6.5" cy="12" r="0.5" fill="currentColor" />
        <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.672 0-.437-.18-.835-.437-1.184-.22-.303-.35-.634-.35-1.016 0-.828.672-1.5 1.5-1.5H16c3.314 0 6-2.686 6-6 0-4.5-4.5-8.5-10-8.5z" />
      </>
    ),
  },
  mapSettings: {
    viewBox: "0 0 24 24",
    strokeWidth: 2,
    content: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </>
    ),
  },
  myLocation: {
    viewBox: "0 0 24 24",
    strokeWidth: 0,
    content: <path d="M3 11l19-9-9 19-2-8-8-2z" fill="currentColor" stroke="none" />,
  },
};

export type IconName =
  | "play"
  | "pause"
  | "dashboard"
  | "mapAtlas"
  | "powerFlows"
  | "powerPlant"
  | "renewablePlants"
  | "redispatch"
  | "mapPin"
  | "mapLayers"
  | "lineChart"
  | "chartBars"
  | "chartSmall"
  | "overview"
  | "feedIn"
  | "plus"
  | "folder"
  | "book"
  | "sparkles"
  | "trending"
  | "bolt"
  | "consumption"
  | "globe"
  | "zoneComparison"
  | "gridNetwork"
  | "menu"
  | "search"
  | "feedback"
  | "user"
  | "chevron"
  | "star"
  | "arrow"
  | "close"
  | "link"
  | "table"
  | "image"
  | "warning"
  | "chevronUp"
  | "pencil"
  | "trash"
  | "mapSearch"
  | "mapPalette"
  | "mapSettings"
  | "myLocation";

export const ICON_NAMES = Object.keys(ICONS) as IconName[];

type Props = {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  className?: string;
  style?: CSSProperties;
  fill?: string;
};

export default function Icon({
  name,
  size = 20,
  strokeWidth,
  className,
  style,
  fill = "none",
}: Props) {
  const def = ICONS[name];
  if (!def) return null;

  const vb = def.viewBox ?? "0 0 20 20";
  const sw = strokeWidth ?? def.strokeWidth ?? 1.6;

  return (
    <svg
      viewBox={vb}
      width={size}
      height={size}
      fill={fill}
      stroke="currentColor"
      strokeWidth={sw}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
      aria-hidden
    >
      {def.content}
    </svg>
  );
}
