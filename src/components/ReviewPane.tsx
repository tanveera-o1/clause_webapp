"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Highlighter, Plus, X, Zap } from "lucide-react";
import type { Analysis, Decision, ReviewItem, Status } from "../lib/types";
import ItemCard, { STATUS_META } from "./ItemCard";
import ScoreRing from "./ScoreRing";

type Filter = "all" | Status;

interface Props {
  analysis: Analysis | null;
  analyzing: boolean;
  activeId: string | null;
  decisions: Decision[];
  onActivate: (item: ReviewItem) => void;
  onStatus: (id: string, status: Status) => void;
  onDismiss: (id: string) => void;
  onTitleChange: (id: string, title: string) => void;
  onAddItem?: (title: string, status: Status, category: string) => void;
}

const GROUP_ORDER: Status[] = ["conflict", "unclear", "missing", "confirmed"];

export default function ReviewPane({
  analysis,
  analyzing,
  activeId,
  decisions,
  onActivate,
  onStatus,
  onDismiss,
  onTitleChange,
  onAddItem,
}: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newStatus, setNewStatus] = useState<Status>("confirmed");
  const [newCategory, setNewCategory] = useState("Scope");

  const counts = useMemo(() => {
    const c: Record<Status, number> = { confirmed: 0, unclear: 0, missing: 0, conflict: 0 };
    analysis?.items.forEach((i) => {
      c[i.status] += 1;
    });
    return c;
  }, [analysis]);

  const visible = useMemo(() => {
    if (!analysis) return [];
    return analysis.items.filter((i) => filter === "all" || i.status === filter);
  }, [analysis, filter]);

  const submitItem = () => {
    const t = newTitle.trim();
    if (!t || !onAddItem) return;
    onAddItem(t, newStatus, newCategory);
    setNewTitle("");
    setAdding(false);
  };

  return (
    <section className="glass flex h-full min-h-0 flex-col overflow-hidden rounded-2xl" aria-label="Review">
      <div className="px-4 pt-3.5 pb-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-sm font-semibold text-white">Review</h2>
            {analysis && (
              <span className="text-[10.5px] tabular-nums text-white/35">
                {analysis.items.length} items
              </span>
            )}
          </div>
          {analysis && onAddItem && (
            <button
              onClick={() => setAdding((v) => !v)}
              className="inline-flex min-h-[26px] items-center gap-1 rounded-lg bg-white/5 px-2 text-[11px] font-medium text-white/65 transition hover:bg-white/10 hover:text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Add item
            </button>
          )}
        </div>

        {/* quick add form */}
        <AnimatePresence>
          {adding && analysis && onAddItem && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="mt-2 space-y-2 rounded-xl border border-white/10 bg-black/30 p-2.5">
                <input
                  autoFocus
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") submitItem();
                    if (e.key === "Escape") setAdding(false);
                  }}
                  placeholder="Requirement or decision..."
                  className="glass-input h-8 w-full rounded-lg px-2.5 text-xs text-white"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as Status)}
                    className="glass-input panel-solid h-7 rounded-lg px-2 text-[11px] text-white/85"
                    aria-label="Status"
                  >
                    <option value="confirmed">Confirmed</option>
                    <option value="unclear">Unclear</option>
                    <option value="missing">Missing</option>
                    <option value="conflict">Conflict</option>
                  </select>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="glass-input panel-solid h-7 rounded-lg px-2 text-[11px] text-white/85"
                    aria-label="Category"
                  >
                    <option value="Scope">Scope</option>
                    <option value="Features">Features</option>
                    <option value="Timeline">Timeline</option>
                    <option value="Budget">Budget</option>
                    <option value="Content">Content</option>
                    <option value="Handover">Handover</option>
                  </select>
                  <div className="ml-auto flex items-center gap-1">
                    <button
                      onClick={() => setAdding(false)}
                      className="h-7 rounded-lg px-2 text-[11px] text-white/45 hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={submitItem}
                      disabled={!newTitle.trim()}
                      className="h-7 rounded-lg bg-violet-500/30 px-2.5 text-[11px] font-semibold text-violet-100 transition hover:bg-violet-500/45 disabled:opacity-40"
                    >
                      Save
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* filter pills */}
        <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto">
          <FilterChip active={filter === "all"} label="All" count={analysis?.items.length ?? 0} onClick={() => setFilter("all")} />
          {GROUP_ORDER.map((s) => (
            <FilterChip
              key={s}
              active={filter === s}
              label={STATUS_META[s].label}
              count={counts[s]}
              dotClass={STATUS_META[s].text}
              onClick={() => setFilter(s)}
            />
          ))}
        </div>
      </div>

      <div className="nice-scroll min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {analyzing ? (
          <div className="flex flex-col gap-2.5 pt-1" aria-label="Analyzing">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="shimmer h-[74px] rounded-xl" style={{ animationDelay: `${i * 90}ms` }} />
            ))}
          </div>
        ) : !analysis ? (
          <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-white/10 px-6 text-center">
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 260, damping: 20 }}
              className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-violet-500/30 to-cyan-400/20"
            >
              <Highlighter className="h-5 w-5 text-violet-300" />
            </motion.div>
            <p className="font-display mt-4 text-sm font-semibold text-white">Ready to review</p>
            <p className="mt-1.5 max-w-[250px] text-xs leading-relaxed text-white/50">
              1. Paste a client message on the left
              <br />
              2. Click <span className="font-semibold text-white/80">Analyze message</span>
              <br />
              3. Review, edit, and send your brief
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3.5 pt-1">
            <ScoreRing decisions={decisions} />

            {counts.conflict > 0 && filter === "all" && (
              <button
                onClick={() => setFilter("conflict")}
                className="flex items-center justify-between gap-2 rounded-xl border border-rose-400/30 bg-rose-400/10 px-3 py-2 text-left text-xs font-medium text-rose-200 transition hover:bg-rose-400/15"
              >
                <span className="flex items-center gap-2">
                  <Zap className="h-3.5 w-3.5 shrink-0 text-rose-300" />
                  {counts.conflict} contradiction{counts.conflict > 1 ? "s" : ""} found in this request
                </span>
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-rose-300">Filter</span>
              </button>
            )}

            {GROUP_ORDER.map((s) => {
              const group = visible.filter((i) => i.status === s);
              if (!group.length) return null;
              const meta = STATUS_META[s];
              const Icon = meta.icon;
              return (
                <div key={s}>
                  <div className="mb-1.5 flex items-center gap-1.5 px-1">
                    <Icon className={`h-3.5 w-3.5 ${meta.text}`} />
                    <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-white/45">
                      {meta.label}
                    </span>
                    <span className="text-[10px] tabular-nums text-white/25">{group.length}</span>
                  </div>
                  <div className="flex flex-col gap-2">
                    <AnimatePresence mode="popLayout">
                      {group.map((item) => (
                        <ItemCard
                          key={item.id}
                          item={item}
                          active={activeId === item.id}
                          onActivate={onActivate}
                          onStatus={onStatus}
                          onDismiss={onDismiss}
                          onTitleChange={onTitleChange}
                        />
                      ))}
                    </AnimatePresence>
                  </div>
                </div>
              );
            })}
            {visible.length === 0 && (
              <div className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center">
                <p className="text-xs text-white/40">
                  {filter === "conflict" ? "No conflicts found in this request." : `No ${filter !== "all" ? STATUS_META[filter as Status].label.toLowerCase() : ""} items in this view.`}
                </p>
                {filter !== "all" && (
                  <button
                    onClick={() => setFilter("all")}
                    className="mt-2 inline-flex min-h-[28px] items-center gap-1 rounded-lg bg-white/5 px-2.5 text-xs font-medium text-white/70 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70"
                  >
                    <X className="h-3 w-3" />
                    Show all
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function FilterChip({
  active,
  label,
  count,
  dotClass,
  onClick,
}: {
  active: boolean;
  label: string;
  count: number;
  dotClass?: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 ${
        active
          ? "border-violet-400/50 bg-violet-400/15 text-violet-200"
          : "border-white/8 bg-white/[0.03] text-white/45 hover:border-white/20 hover:text-white/75"
      }`}
    >
      {dotClass && <span className={`h-1.5 w-1.5 rounded-full bg-current ${dotClass}`} />}
      {label}
      <span className="tabular-nums text-white/35">{count}</span>
    </button>
  );
}