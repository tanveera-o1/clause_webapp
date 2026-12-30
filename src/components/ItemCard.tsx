"use client";

import { forwardRef, useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, CircleDashed, HelpCircle, Quote, X, Zap } from "lucide-react";
import type { ReviewItem, Status } from "../lib/types";

export const STATUS_META: Record<
  Status,
  { icon: typeof CheckCircle2; label: string; text: string; bg: string; activeChip: string }
> = {
  confirmed: {
    icon: CheckCircle2,
    label: "Confirmed",
    text: "text-emerald-300",
    bg: "bg-emerald-400/10",
    activeChip: "bg-emerald-400/20 text-emerald-200 border-emerald-300/40",
  },
  unclear: {
    icon: HelpCircle,
    label: "Unclear",
    text: "text-amber-300",
    bg: "bg-amber-400/10",
    activeChip: "bg-amber-400/20 text-amber-200 border-amber-300/40",
  },
  missing: {
    icon: CircleDashed,
    label: "Missing",
    text: "text-zinc-300",
    bg: "bg-white/5",
    activeChip: "bg-zinc-400/20 text-zinc-200 border-zinc-300/40",
  },
  conflict: {
    icon: Zap,
    label: "Conflict",
    text: "text-rose-300",
    bg: "bg-rose-400/10",
    activeChip: "bg-rose-400/20 text-rose-200 border-rose-300/40",
  },
};

const STATUS_ORDER: Status[] = ["confirmed", "unclear", "missing", "conflict"];

interface Props {
  item: ReviewItem;
  active: boolean;
  onActivate: (item: ReviewItem) => void;
  onStatus: (id: string, status: Status) => void;
  onDismiss: (id: string) => void;
  onTitleChange: (id: string, title: string) => void;
}

const ItemCard = forwardRef<HTMLDivElement, Props>(function ItemCard({ item, active, onActivate, onStatus, onDismiss, onTitleChange }: Props, ref) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.title);
  const meta = STATUS_META[item.status];
  const Icon = meta.icon;

  const commit = () => {
    setEditing(false);
    const t = draft.trim();
    if (t && t !== item.title) onTitleChange(item.id, t);
    else setDraft(item.title);
  };

  return (
    <motion.div
      ref={ref}
      id={`item-${item.id}`}
      layout
      initial={{ opacity: 0, y: 14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96, filter: "blur(3px)" }}
      transition={{ type: "spring", stiffness: 380, damping: 30 }}
      className={`group rounded-xl border p-3 transition-colors duration-200 ${
        item.status === "missing" ? "border-dashed border-white/12" : "border-white/8"
      } ${active ? "border-violet-400/45 bg-violet-400/[0.07]" : "bg-white/[0.03] hover:bg-white/[0.05]"}`}
    >
      <div className="flex items-start gap-2.5">
        <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg ${meta.bg}`}>
          <Icon className={`h-4 w-4 ${meta.text}`} />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {editing ? (
              <input
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commit();
                  if (e.key === "Escape") {
                    setDraft(item.title);
                    setEditing(false);
                  }
                }}
                className="glass-input w-full max-w-[280px] rounded-md px-2 py-0.5 text-[13px] font-medium text-white"
                aria-label="Edit item title"
              />
            ) : (
              <button
                onClick={() => {
                  setDraft(item.title);
                  setEditing(true);
                }}
                title="Click to rename"
                className="min-w-0 truncate rounded text-left text-[13px] font-medium text-white transition hover:text-violet-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70"
              >
                {item.title}
              </button>
            )}
            <span className="rounded-full bg-white/5 px-1.5 py-px text-[9px] font-semibold uppercase tracking-wider text-white/40">
              {item.category}
            </span>
          </div>

          {item.quote && (
            <button
              onClick={() => onActivate(item)}
              title="Jump to quote in the request"
              className={`mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-lg border border-white/8 bg-white/[0.04] px-2 py-1 text-left text-[11.5px] italic text-white/60 transition hover:border-violet-400/40 hover:text-violet-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 ${active ? "border-violet-400/50 text-violet-200" : ""}`}
            >
              <Quote className="h-3 w-3 shrink-0 not-italic" />
              <span className="truncate">“{item.quote.text}”</span>
            </button>
          )}

          {item.status === "missing" && (
            <p className="mt-1 text-[11px] font-medium text-white/35">To be confirmed</p>
          )}

          {item.detail && item.status !== "missing" && (
            <p className="mt-1 text-[11.5px] leading-relaxed text-white/45">{item.detail}</p>
          )}

          {item.question && (
            <p className="mt-1.5 flex items-start gap-1 text-[11px] leading-snug text-cyan-200/80">
              <span className="mt-px font-semibold uppercase tracking-wider text-cyan-300/60" style={{ fontSize: 9 }}>
                Ask
              </span>
              {item.question}
            </p>
          )}
        </div>

        <button
          onClick={() => onDismiss(item.id)}
          title="Dismiss item"
          aria-label={`Dismiss ${item.title}`}
          className="min-h-[24px] min-w-[24px] shrink-0 rounded-md p-0.5 text-white/25 opacity-0 transition hover:bg-white/10 hover:text-white focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 group-hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* status triage */}
      <div className="mt-2.5 flex flex-wrap items-center gap-1 pl-9 max-sm:pl-0">
        {STATUS_ORDER.map((s) => {
          const m = STATUS_META[s];
          const I = m.icon;
          const isActive = item.status === s;
          return (
            <button
              key={s}
              onClick={() => onStatus(item.id, s)}
              title={`Mark as ${m.label}`}
              aria-pressed={isActive}
              className={`inline-flex min-h-[24px] items-center gap-1 rounded-md border px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 ${
                isActive
                  ? m.activeChip
                  : "border-transparent text-white/30 hover:bg-white/5 hover:text-white/60"
              }`}
            >
              <I className="h-3 w-3" />
              {m.label}
            </button>
          );
        })}
      </div>
    </motion.div>
  );
});

export default ItemCard;