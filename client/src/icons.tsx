import type { SVGProps } from "react";

/** Authored line-icon set: one 24px grid, 1.5 stroke, round caps. */
type P = SVGProps<SVGSVGElement>;
const base = (p: P) => ({
  width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 1.5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true, ...p,
});
const I = (d: string | string[]) => (p: P) => (
  <svg {...base(p)}>{(Array.isArray(d) ? d : [d]).map((x, i) => <path key={i} d={x} />)}</svg>
);

export const Heart = ({ filled, ...p }: P & { filled?: boolean }) => (
  <svg {...base(p)} fill={filled ? "currentColor" : "none"}><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21.2l7.8-7.7 1-1.1a5.5 5.5 0 0 0 0-7.8z" /></svg>
);
export const Bookmark = ({ filled, ...p }: P & { filled?: boolean }) => (
  <svg {...base(p)} fill={filled ? "currentColor" : "none"}><path d="M18 21l-6-4.5L6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z" /></svg>
);
export const Star = ({ filled, ...p }: P & { filled?: boolean }) => (
  <svg {...base(p)} fill={filled ? "currentColor" : "none"}><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z" /></svg>
);
export const Flag = ({ filled, ...p }: P & { filled?: boolean }) => (
  <svg {...base(p)}><path d="M5 21V4" /><path d="M5 4h11l-2 4 2 4H5" fill={filled ? "currentColor" : "none"} /></svg>
);
export const Grid = I(["M4 4h7v7H4z", "M13 4h7v7h-7z", "M4 13h7v7H4z", "M13 13h7v7h-7z"]);
export const MapIcon = I(["M3 6.5l6-3 6 3 6-3v14l-6 3-6-3-6 3z", "M9 3.5v14", "M15 6.5v14"]);
export const Search = (p: P) => <svg {...base(p)}><circle cx="11" cy="11" r="7" /><path d="M20.5 20.5l-4.2-4.2" /></svg>;
export const ArrowLeft = I(["M19 12H5", "M11 18l-6-6 6-6"]);
export const ArrowRight = I(["M5 12h14", "M13 6l6 6-6 6"]);
export const ArrowUpRight = I(["M7 17L17 7", "M8 7h9v9"]);
export const ChevronDown = I("M6 9l6 6 6-6");
export const ChevronLeft = I("M15 6l-6 6 6 6");
export const ChevronRight = I("M9 6l6 6-6 6");
export const Check = I("M20 6L9 17l-5-5");
export const Close = I(["M18 6L6 18", "M6 6l12 12"]);
export const Plus = I(["M12 5v14", "M5 12h14"]);
export const Minus = I("M5 12h14");
export const Pin = (p: P) => <svg {...base(p)}><path d="M12 21s7-6.1 7-11.5A7 7 0 0 0 5 9.5C5 14.9 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>;
export const Peak = (p: P) => <svg {...base({ strokeWidth: 1.6, ...p })}><path d="M2.5 19.5L9 8l3.5 6 2.5-4 6.5 9.5z" /><path d="M7.4 10.8l1.6 1.4 1.5-1.6" /></svg>;
export const Image = (p: P) => <svg {...base(p)}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 16l5-5 4 4 3-3 6 6" /><circle cx="15.5" cy="8.5" r="1.5" /></svg>;
export const Share = I(["M12 3v12", "M8 7l4-4 4 4", "M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"]);
export const Expand = I(["M4 9V4h5", "M20 9V4h-5", "M4 15v5h5", "M20 15v5h-5"]);
export const Reset = I(["M4 12a8 8 0 1 0 2.3-5.7", "M4 4v4h4"]);
export const Shuffle = I(["M3 7h3c4 0 6 10 10 10h4", "M17 14l3 3-3 3", "M3 17h3c1.5 0 2.7-1.4 3.7-3.2", "M14.3 9.2C15.3 7.4 16.5 7 18 7h2", "M17 4l3 3-3 3"]);
export const Sun = (p: P) => <svg {...base(p)}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>;
export const Moon = I("M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z");
export const Globe = (p: P) => <svg {...base(p)}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" /></svg>;
export const User = (p: P) => <svg {...base(p)}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>;
export const Menu = I(["M4 7h16", "M4 12h16", "M4 17h16"]);
export const Logout = I(["M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3", "M10 16l-4-4 4-4", "M6 12h10"]);
export const Lab = I(["M9 3h6", "M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3", "M7 15h10"]);
export const Lightbulb = I(["M9 18h6", "M10 21h4", "M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"]);
export const Shield = I("M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z");
export const Layers = I(["M12 3l9 5-9 5-9-5z", "M3 13l9 5 9-5"]);
export const Folder = I("M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z");
export const Trash = I(["M4 7h16", "M9 7V4h6v3", "M6 7l1 13h10l1-13"]);
export const Edit = I(["M4 20h4L19 9l-4-4L4 16z", "M13.5 6.5l4 4"]);
export const Play = I("M7 4l13 8-13 8z");
export const Pause = I(["M8 5v14", "M16 5v14"]);
export const StepFwd = I(["M5 5l10 7-10 7z", "M19 5v14"]);
export const Trophy = I(["M8 4h8v5a4 4 0 0 1-8 0z", "M5 5H3v2a3 3 0 0 0 3 3", "M19 5h2v2a3 3 0 0 1-3 3", "M10 17h4", "M12 13v4", "M8 21h8"]);

/* ---- category line icons (Explore) ---- */
export const CategoryIcon = ({ name, ...p }: P & { name: string }) => {
  const paths: Record<string, string[]> = {
    all: ["M4 4h7v7H4z", "M13 4h7v7h-7z", "M4 13h7v7H4z", "M13 13h7v7h-7z"],
    mountain: ["M2.5 19.5L9 8l3.5 6 2.5-4 6.5 9.5z"],
    lake: ["M3 15c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0", "M3 19c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0", "M5 11l4-5 3 4 2-2 4 3"],
    waterfall: ["M4 4h16", "M8 4v11", "M12 4v13", "M16 4v11", "M4 19c2.7-1.5 5.3-1.5 8 0s5.3 1.5 8 0"],
    forest: ["M7 3l4 7H3z", "M7 10l4 7H3z", "M7 17v4", "M17 5l3.5 6h-7z", "M17 11l3.5 6h-7z", "M17 17v4"],
    rainforest: ["M12 21V9", "M12 9c-3-4-7-4-9-2 3 0 6 1 9 2z", "M12 9c3-4 7-4 9-2-3 0-6 1-9 2z", "M12 14c-2-2-5-2-7 0", "M12 14c2-2 5-2 7 0"],
    desert: ["M3 18c3-4 6-4 9-2s6 1 9-3", "M17 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6z", "M3 21h18"],
    "salt-flat": ["M3 14h18", "M6 18h12", "M9 21h6", "M7 10l5-6 5 6"],
    coast: ["M3 16c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0", "M3 20c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0", "M16 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"],
    island: ["M3 18c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0", "M8 15c1-4 5-4 6 0", "M11 11c-1-3 1-6 4-7", "M11 11c1-2 4-3 6-2"],
    glacier: ["M3 19l5-9 3 4 3-8 7 13z", "M8 10l1.5 3", "M14 6l1 5"],
    canyon: ["M3 6h5l2 6h4l2-6h5", "M3 6v14", "M21 6v14", "M10 12l-1 8", "M14 12l1 8"],
    volcano: ["M3 20l6-10h6l6 10z", "M9 10l1.5-3", "M15 10l-1.5-3", "M12 6V3", "M9.5 4.5L8 3", "M14.5 4.5L16 3"],
    river: ["M7 3c0 4 6 4 6 8s-6 4-6 10", "M15 3c0 4 6 4 6 8"],
    fjord: ["M3 20l5-12 3 5", "M21 20l-5-14-3 7", "M9 20c1-1 2-1 3 0s2 1 3 0"],
    reef: ["M12 21v-7", "M12 14c-3 0-4-3-4-6", "M12 14c3 0 4-3 4-6", "M8 8c-1.5 0-2.5-1.5-2.5-3", "M16 8c1.5 0 2.5-1.5 2.5-3", "M4 21h16"],
    wildlife: ["M6 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4z", "M18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4z", "M9.5 6a2 2 0 1 0 0-.1", "M14.5 6a2 2 0 1 0 0-.1", "M12 11c-3 0-5 3-5 6 0 2 2 3 5 3s5-1 5-3c0-3-2-6-5-6z"],
    wetland: ["M3 18c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0", "M7 15V7", "M7 7c-1 0-2-1-2-2.5", "M12 15V5", "M17 15V9", "M17 9c1 0 2-1 2-2.5"],
    savanna: ["M3 20h18", "M12 20v-8", "M5 12c3-2 11-2 14 0z", "M8 12c0-2 2-3 4-3s4 1 4 3"],
    cliff: ["M3 21V8l5-3v4l4-2v14", "M12 21h9", "M15 17c1.5 1 3 1 4.5 0"],
    geology: ["M4 20l3-9 4 2 3-7 6 14z", "M7 11l3 9", "M14 6l-1 14"],
    "national-park": ["M12 3l7 9h-4l4 5H5l4-5H5z", "M12 17v4"],
    trek: ["M13 4a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z", "M9 21l2-6 3 3v4", "M11 15l1-5 4 3h3", "M12 10l-3 1-2 3", "M18 13l1 8"],
  };
  const d = paths[name] ?? paths.mountain;
  return <svg {...base(p)}>{d.map((x, i) => <path key={i} d={x} />)}</svg>;
};
