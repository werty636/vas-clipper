import React from "react";

export const FX_GROUPS = [
  { id: "all", label: "Все" },
  { id: "rings", label: "Кольца" },
  { id: "tracks", label: "Трассы" },
  { id: "battle", label: "Битвы" },
];

export const FX_GROUP: Record<string, string> = {
  ring_escape: "rings",
  duplicator_traps: "rings",
  core_rings: "rings",
  neon_rings: "rings",
  spike_shaft: "tracks",
  spiral_pipe: "tracks",
  breaker_cluster: "battle",
  laser_battle: "battle",
};

const dots = [10, 22, 34].flatMap((x) => [10, 22, 34].map((y) => [x, y]));

const GLYPHS: Record<string, React.ReactNode> = {
  ring_escape: <><circle cx="22" cy="22" r="18" /><circle cx="22" cy="22" r="12" /></>,
  duplicator_traps: <g fill="currentColor" stroke="none">{dots.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2.6" />)}</g>,
  spike_shaft: <path d="M4 30l6-12 6 12zM16 30l6-12 6 12zM28 30l6-12 6 12z" fill="currentColor" stroke="none" />,
  spiral_pipe: <path d="M22 22a3 3 0 0 1 6 0 7 7 0 0 1-14 0 11 11 0 0 1 22 0 15 15 0 0 1-30 0 18 18 0 0 1 14-18" />,
  breaker_cluster: <g fill="currentColor" stroke="none">{dots.map(([x, y]) => <rect key={`${x}-${y}`} x={x - 4.5} y={y - 4.5} width="9" height="9" rx="1.5" />)}</g>,
  laser_battle: <><circle cx="22" cy="22" r="9" /><path d="M22 3v13M22 28v13M3 22h13M28 22h13" /></>,
  core_rings: <><circle cx="22" cy="22" r="18" /><circle cx="22" cy="22" r="11" /><circle cx="22" cy="22" r="4" fill="currentColor" /></>,
  neon_rings: <circle cx="22" cy="22" r="15" style={{ filter: "drop-shadow(0 0 4px currentColor)" }} />,
};

export const FxGlyph: React.FC<{ id: string }> = ({ id }) => (
  <svg viewBox="0 0 44 44" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    {GLYPHS[id] || <circle cx="22" cy="22" r="15" />}
  </svg>
);
