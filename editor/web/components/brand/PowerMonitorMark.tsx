/** PowerMonitor grid mark (four nodes, one red). Dark nodes use currentColor so the mark follows the theme. */
export default function PowerMonitorMark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="120 190 790 640" width={size} height={size} className={className} aria-hidden focusable="false">
      <g stroke="currentColor" strokeWidth={24} strokeLinecap="round">
        <line x1="216" y1="290" x2="660" y2="437" />
        <line x1="216" y1="290" x2="364" y2="586" />
        <line x1="364" y1="586" x2="660" y2="437" />
        <line x1="660" y1="437" x2="808" y2="734" />
        <line x1="364" y1="586" x2="808" y2="734" />
      </g>
      <g fill="currentColor">
        <circle cx="660" cy="437" r="74" />
        <circle cx="364" cy="586" r="74" />
        <circle cx="808" cy="734" r="74" />
      </g>
      <circle cx="216" cy="290" r="74" fill="#dc2626" />
    </svg>
  );
}
