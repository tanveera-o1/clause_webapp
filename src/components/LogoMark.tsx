"use client";

import { useId } from "react";

export default function LogoMark({ className = "h-8 w-8" }: { className?: string }) {
  const id = useId();
  const gradC = `${id}-c`;
  const gradLine = `${id}-l`;

  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradC} x1="4" y1="6" x2="28" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8b5cf6" />
          <stop offset="100%" stopColor="#6366f1" />
        </linearGradient>
        <linearGradient id={gradLine} x1="14" y1="16" x2="26" y2="16" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22d3ee" />
          <stop offset="100%" stopColor="#06b6d4" />
        </linearGradient>
      </defs>

      <path
        d="M23 23A10 10 0 1 1 23 9"
        stroke={`url(#${gradC})`}
        strokeWidth="5"
        strokeLinecap="round"
      />

      <path
        d="M15 16H26"
        stroke={`url(#${gradLine})`}
        strokeWidth="4.5"
        strokeLinecap="round"
      />

      <circle cx="9" cy="11" r="1.5" fill="white" fillOpacity="0.2" />
    </svg>
  );
}