"use client";

import { motion } from "framer-motion";
import type { Decision } from "../lib/types";
import { readiness } from "../lib/engine";

const DOT: Record<string, string> = {
  confirmed: "bg-emerald-400",
  unclear: "bg-amber-400",
  missing: "bg-white/20",
  conflict: "bg-rose-400",
};

export default function ScoreRing({ decisions }: { decisions: Decision[] }) {
  const r = readiness(decisions);
  const pct = r.confirmed / r.total;
  const R = 34;
  const C = 2 * Math.PI * R;
  const tone =
    r.tone === "good"
      ? "text-emerald-400"
      : r.tone === "mid"
        ? "text-amber-400"
        : "text-white/70";
  const stroke =
    r.tone === "good" ? "#34d399" : r.tone === "mid" ? "#fbbf24" : "#a78bfa";

  return (
    <div className="glass flex items-center gap-4 rounded-2xl p-4">
      <div className="relative h-20 w-20 shrink-0">
        <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
          <circle cx="40" cy="40" r={R} fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="7" />
          <motion.circle
            cx="40"
            cy="40"
            r={R}
            fill="none"
            stroke={stroke}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={C}
            initial={{ strokeDashoffset: C }}
            animate={{ strokeDashoffset: C * (1 - pct) }}
            transition={{ type: "spring", stiffness: 60, damping: 16 }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-xl font-bold text-white">{r.confirmed}<span className="text-sm text-white/40">/{r.total}</span></span>
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/40">Brief readiness</p>
        <p className={`font-display text-sm font-semibold ${tone}`}>{r.label}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {decisions.map((d) => (
            <span
              key={d.key}
              title={`${d.label}: ${d.status}`}
              className="inline-flex items-center gap-1 rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-medium text-white/60"
            >
              <span className={`h-1.5 w-1.5 rounded-full ${DOT[d.status]}`} />
              {d.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}