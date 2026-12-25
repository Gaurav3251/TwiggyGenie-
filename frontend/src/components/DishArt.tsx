import type { ReactNode } from "react";

/** One drawing per cuisine, so the app needs no photos. */
const ART: Record<string, { bg: string; art: ReactNode }> = {
  "South Indian": {
    bg: "#f6d58f",
    art: (
      <>
        <path d="M18 62 74 34c6-3 11 5 6 9L36 72c-8 5-24-5-18-10Z" fill="#c9782c" />
        <path d="M22 62 74 37" stroke="#8f4c17" strokeWidth="3" strokeLinecap="round" />
        <circle cx="66" cy="68" r="11" fill="#fffaf0" /><circle cx="66" cy="68" r="7.5" fill="#a9c766" />
        <circle cx="34" cy="34" r="10" fill="#fffaf0" /><circle cx="34" cy="34" r="6.5" fill="#d8572a" />
      </>
    ),
  },
  "North Indian": {
    bg: "#f3b28a",
    art: (
      <>
        <path d="M20 44h56c0 20-12 32-28 32S20 64 20 44Z" fill="#6d3b24" />
        <ellipse cx="48" cy="44" rx="28" ry="9" fill="#e2622b" />
        <rect x="32" y="38" width="10" height="8" rx="2" fill="#fff3d9" /><rect x="50" y="41" width="10" height="8" rx="2" fill="#fff3d9" />
        <path d="M44 36c2-6 8-6 9-2" stroke="#4d7a2a" strokeWidth="3" strokeLinecap="round" />
      </>
    ),
  },
  Biryani: {
    bg: "#f2cf6b",
    art: (
      <>
        <path d="M24 46h48l-5 24c-1 4-4 6-8 6H37c-4 0-7-2-8-6l-5-24Z" fill="#a84f22" />
        <path d="M24 46c2-16 12-23 24-23s22 7 24 23Z" fill="#fff4d2" />
        <path d="m34 40 5-4M45 32l5 4M56 42l5-5M42 43l5-3" stroke="#dc8a1f" strokeWidth="3" strokeLinecap="round" />
        <path d="M52 27c4-6 9-5 9-5s0 6-7 7" fill="#5c8a35" />
      </>
    ),
  },
  Chinese: {
    bg: "#f2a08d",
    art: (
      <>
        <path d="M22 46h52c0 17-11 28-26 28S22 63 22 46Z" fill="#b4261f" />
        <path d="M28 46c0-9 8-9 8 0 0-12 10-12 10 0 0-12 10-12 10 0 0-9 9-9 9 0" fill="none" stroke="#fbdc8c" strokeWidth="4.5" strokeLinecap="round" />
        <path d="m52 40 22-22M59 42l22-19" stroke="#6b3a1d" strokeWidth="3" strokeLinecap="round" />
      </>
    ),
  },
  "Street Food": {
    bg: "#bfd98a",
    art: (
      <>
        <path d="M22 54h52l-5 18H27l-5-18Z" fill="#fffaf0" />
        <circle cx="36" cy="46" r="11" fill="#d7912f" /><circle cx="58" cy="46" r="11" fill="#d7912f" /><circle cx="47" cy="36" r="11" fill="#e6a645" />
        <circle cx="47" cy="33" r="4" fill="#64852f" /><circle cx="36" cy="43" r="3.5" fill="#b8401f" /><circle cx="59" cy="43" r="3.5" fill="#b8401f" />
      </>
    ),
  },
  Healthy: {
    bg: "#a9d8b0",
    art: (
      <>
        <path d="M20 46h56c0 18-12 30-28 30S20 64 20 46Z" fill="#fffaf0" />
        <path d="M24 46c2-14 12-16 18-8 4-14 20-10 20 2 6-2 10 1 10 6Z" fill="#4d8a3a" />
        <circle cx="38" cy="43" r="5" fill="#dc4a32" /><circle cx="60" cy="44" r="5" fill="#f3b63f" />
      </>
    ),
  },
  Seafood: {
    bg: "#9fd3dc",
    art: (
      <>
        <ellipse cx="48" cy="60" rx="32" ry="12" fill="#fffaf0" />
        <path d="M22 50c10-16 32-16 44-3l12-9v25l-12-9c-12 13-34 12-44-4Z" fill="#e9774c" />
        <circle cx="34" cy="48" r="2.5" fill="#3b2114" />
        <path d="M46 42c3 5 3 11 0 16M55 43c2 4 2 10 0 14" stroke="#c4552c" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      </>
    ),
  },
  Desserts: {
    bg: "#eab8cf",
    art: (
      <>
        <path d="M30 44h36l-8 32H38l-8-32Z" fill="#fffaf0" />
        <path d="M26 44c0-10 8-12 11-9 2-11 19-11 21 0 5-3 13 0 12 9Z" fill="#b65c7d" />
        <circle cx="48" cy="25" r="5" fill="#c92e2e" /><path d="M48 20c1-5 5-6 8-6" stroke="#4d7a2a" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        <path d="M36 54h24" stroke="#e2a7bd" strokeWidth="4" strokeLinecap="round" />
      </>
    ),
  },
};

export function DishArt({ cuisine, className = "size-16" }: { cuisine: string; className?: string }) {
  const { bg, art } = ART[cuisine] ?? ART.Healthy;
  return (
    <svg viewBox="0 0 96 96" className={`shrink-0 rounded-[28%] ${className}`} aria-hidden="true">
      <rect width="96" height="96" fill={bg} />
      {art}
    </svg>
  );
}
