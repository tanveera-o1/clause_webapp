"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "../lib/router";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  CopyPlus,
  Download,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import {
  deleteBrief,
  exportBriefsJson,
  importBriefsJson,
  listBriefs,
  saveBrief,
  type SavedBrief,
} from "../lib/briefs";
import { decisionsFromItems, readiness } from "../lib/engine";
import { saveSession } from "../lib/storage";

const EASE = [0.22, 1, 0.36, 1] as const;

type SortBy = "recent" | "readiness";

function timeAgo(ts: number): string {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(ts).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function countBy(items: SavedBrief["analysis"]["items"], status: string) {
  return items.filter((i) => i.status === status).length;
}

function scoreOf(b: SavedBrief) {
  return readiness(decisionsFromItems(b.analysis.items));
}

export default function History() {
  const navigate = useNavigate();
  const importRef = useRef<HTMLInputElement>(null);

  const [briefs, setBriefs] = useState<SavedBrief[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortBy>("recent");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setBriefs(await listBriefs());
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Couldn't load saved briefs.",
      );
      setBriefs([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!briefs) return null;
    const q = query.trim().toLowerCase();
    const list = q
      ? briefs.filter(
          (b) =>
            b.name.toLowerCase().includes(q) ||
            b.request.toLowerCase().includes(q) ||
            b.analysis.brief.summary.toLowerCase().includes(q),
        )
      : [...briefs];
    if (sortBy === "readiness") {
      list.sort(
        (a, b) =>
          scoreOf(b).confirmed - scoreOf(a).confirmed ||
          b.updatedAt - a.updatedAt,
      );
    } else {
      list.sort((a, b) => b.updatedAt - a.updatedAt);
    }
    return list;
  }, [briefs, query, sortBy]);

  const open = (b: SavedBrief) => {
    saveSession(b.request, b.analysis, b.id);
    navigate("/workspace");
  };

  const duplicate = async (b: SavedBrief) => {
    try {
      const copy = await saveBrief({
        name: `${b.name} (Copy)`,
        request: b.request,
        analysis: {
          ...b.analysis,
          brief: { ...b.analysis.brief, name: `${b.name} (Copy)` },
        },
      });
      setBriefs((cur) => (cur ? [copy, ...cur] : [copy]));
    } catch (err) {}
  };

  const remove = async (b: SavedBrief) => {
    setDeletingId(b.id);
    try {
      await deleteBrief(b.id);
      setBriefs((cur) => (cur ? cur.filter((x) => x.id !== b.id) : cur));
    } catch (err) {
    } finally {
      setDeletingId(null);
      setConfirmId(null);
    }
  };

  const handleExportBackup = async () => {
    try {
      const json = await exportBriefsJson();
      const blob = new Blob([json], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `clause-briefs-backup.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {}
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const raw = await file.text();
      const { added, updated } = await importBriefsJson(raw);
      await load();
    } catch (err) {}
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6">
      {/* header */}
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: EASE }}
        className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.22em] text-violet-300/80">
            <FileText className="h-3.5 w-3.5" /> Library
          </p>
          <h1 className="font-serif text-4xl text-white sm:text-5xl">
            Saved <span className="italic text-gradient">briefs</span>
          </h1>
          <p className="mt-2 max-w-md text-[13px] leading-relaxed text-white/50">
            Reopen any brief anytime, back up your library to JSON, or move it
            between devices.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportBackup}
            className="hidden"
          />
          <button
            onClick={() => importRef.current?.click()}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 text-xs font-semibold text-white/75 transition hover:border-violet-400/40 hover:text-white"
            title="Import briefs from a JSON backup">
            <Upload className="h-4 w-4" /> Import
          </button>
          <button
            onClick={() => void handleExportBackup()}
            disabled={!briefs || briefs.length === 0}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 text-xs font-semibold text-white/75 transition hover:border-violet-400/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
            title="Download all saved briefs as JSON">
            <Download className="h-4 w-4" /> Export
          </button>
          <Link
            to="/workspace"
            className="btn-gradient inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold text-white">
            <Plus className="h-4 w-4" /> New analysis
          </Link>
        </div>
      </motion.div>

      {/* search & sort controls */}
      {briefs !== null && briefs.length > 0 && (
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search briefs..."
              aria-label="Search saved briefs"
              className="glass-input h-10 w-full rounded-xl pl-10 pr-4 text-sm text-white"
            />
          </div>
          <div className="flex items-center gap-1 rounded-xl border border-white/8 bg-white/[0.03] p-1">
            {(["recent", "readiness"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setSortBy(s)}
                className={`h-8 rounded-lg px-3 text-xs font-semibold capitalize transition ${
                  sortBy === s
                    ? "bg-white/10 text-white"
                    : "text-white/45 hover:text-white/80"
                }`}>
                {s === "recent" ? "Most recent" : "Readiness"}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* error state */}
      {error && (
        <div
          role="alert"
          className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-rose-400/25 bg-rose-400/10 px-4 py-3 text-[13px] text-rose-100">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300" />
          <span className="min-w-0 flex-1">{error}</span>
          <button
            onClick={() => void load()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-300/30 px-3 text-xs font-semibold text-rose-100 transition hover:bg-rose-400/10">
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      )}

      {/* loading skeletons */}
      {briefs === null && (
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="glass rounded-2xl p-5">
              <div className="shimmer h-5 w-2/3 rounded-md" />
              <div className="shimmer mt-3 h-3.5 w-full rounded-md" />
              <div className="shimmer mt-2 h-3.5 w-4/5 rounded-md" />
              <div className="mt-4 flex gap-2">
                <div className="shimmer h-6 w-20 rounded-full" />
                <div className="shimmer h-6 w-20 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* empty state */}
      {briefs !== null && briefs.length === 0 && !error && (
        <div className="glass mt-8 flex flex-col items-center rounded-3xl px-6 py-20 text-center">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-violet-500/25 to-cyan-400/15">
            <FileText className="h-6 w-6 text-violet-300" />
          </div>
          <h2 className="font-display mt-5 text-lg font-bold text-white">
            No saved briefs yet
          </h2>
          <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-white/45">
            Analyze a client message in the workspace. It is saved here
            automatically, in your browser.
          </p>
          <Link
            to="/workspace"
            className="btn-gradient mt-6 inline-flex h-11 items-center gap-2 rounded-xl px-6 text-sm font-semibold text-white">
            Open the workspace <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      {/* no search matches */}
      {filtered !== null &&
        briefs !== null &&
        briefs.length > 0 &&
        filtered.length === 0 && (
          <div className="glass mt-8 rounded-2xl px-6 py-12 text-center">
            <p className="text-sm text-white/60">No briefs match “{query}”.</p>
            <button
              onClick={() => setQuery("")}
              className="mt-3 rounded-lg bg-white/8 px-3 py-1.5 text-xs font-medium text-white/80 hover:bg-white/15">
              Clear search
            </button>
          </div>
        )}

      {/* brief cards */}
      {filtered !== null && filtered.length > 0 && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <AnimatePresence mode="popLayout">
            {filtered.map((b, i) => {
              const confirmed = countBy(b.analysis.items, "confirmed");
              const unclear = countBy(b.analysis.items, "unclear");
              const missing = countBy(b.analysis.items, "missing");
              const conflict = countBy(b.analysis.items, "conflict");
              const r = scoreOf(b);
              const pct = (r.confirmed / r.total) * 100;
              const confirmingDelete = confirmId === b.id;
              return (
                <motion.article
                  key={b.id}
                  layout
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: false, amount: 0.2 }}
                  exit={{
                    opacity: 0,
                    scale: 0.95,
                    transition: { duration: 0.2 },
                  }}
                  whileHover={{
                    y: -3,
                    transition: { duration: 0.3, ease: EASE },
                  }}
                  transition={{
                    duration: 0.55,
                    delay: (i % 2) * 0.08,
                    ease: EASE,
                  }}
                  className="glass group flex flex-col rounded-2xl p-5 transition-colors hover:border-violet-400/25">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2
                        className="font-display truncate text-[16px] font-bold tracking-tight text-white"
                        title={b.name}>
                        {b.name}
                      </h2>
                      <p className="mt-0.5 text-[10.5px] font-medium uppercase tracking-[0.16em] text-white/35">
                        Updated {timeAgo(b.updatedAt)} ·{" "}
                        {b.analysis.items.length} items
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                        r.tone === "good"
                          ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-300"
                          : r.tone === "mid"
                            ? "border-amber-400/25 bg-amber-400/10 text-amber-300"
                            : "border-violet-400/25 bg-violet-400/10 text-violet-300"
                      }`}>
                      {r.confirmed}/{r.total} ready
                    </span>
                  </div>

                  {/* mini readiness bar */}
                  <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/[0.06]">
                    <motion.div
                      initial={{ width: 0 }}
                      whileInView={{ width: `${pct}%` }}
                      transition={{ duration: 0.8, delay: 0.2, ease: EASE }}
                      className={`h-full rounded-full ${
                        r.tone === "good"
                          ? "bg-emerald-400"
                          : r.tone === "mid"
                            ? "bg-amber-400"
                            : "bg-gradient-to-r from-violet-500 to-cyan-400"
                      }`}
                    />
                  </div>

                  <p className="mt-3 line-clamp-2 text-[12.5px] leading-relaxed text-white/55">
                    {b.analysis.brief.summary}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-1.5">
                    <StatusPill
                      tone="emerald"
                      label={`${confirmed} confirmed`}
                    />
                    <StatusPill tone="amber" label={`${unclear} unclear`} />
                    <StatusPill tone="zinc" label={`${missing} missing`} />
                    {conflict > 0 && (
                      <StatusPill
                        tone="rose"
                        label={`${conflict} conflict${conflict > 1 ? "s" : ""}`}
                      />
                    )}
                  </div>

                  <div className="mt-auto flex items-center justify-between gap-2 pt-5">
                    <button
                      onClick={() => open(b)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-violet-400/30 bg-violet-400/10 px-4 text-[12px] font-semibold text-violet-200 transition hover:border-violet-400/50 hover:bg-violet-400/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70">
                      Open in workspace <ArrowRight className="h-3.5 w-3.5" />
                    </button>

                    {confirmingDelete ? (
                      <span className="flex items-center gap-1.5">
                        <button
                          onClick={() => void remove(b)}
                          disabled={deletingId === b.id}
                          className="inline-flex h-9 items-center gap-1 rounded-xl border border-rose-400/40 bg-rose-400/15 px-3 text-[11px] font-semibold text-rose-200 transition hover:bg-rose-400/25 disabled:opacity-60">
                          {deletingId === b.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                          Delete
                        </button>
                        <button
                          onClick={() => setConfirmId(null)}
                          className="h-9 rounded-xl border border-white/10 px-3 text-[11px] font-medium text-white/50 transition hover:text-white">
                          Keep
                        </button>
                      </span>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => void duplicate(b)}
                          aria-label={`Duplicate ${b.name}`}
                          title="Duplicate brief"
                          className="grid h-9 w-9 place-items-center rounded-xl border border-white/8 text-white/40 transition hover:border-violet-400/40 hover:text-violet-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60">
                          <CopyPlus className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setConfirmId(b.id)}
                          aria-label={`Delete ${b.name}`}
                          title="Delete brief"
                          className="grid h-9 w-9 place-items-center rounded-xl border border-white/8 text-white/40 transition hover:border-rose-400/40 hover:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

function StatusPill({
  tone,
  label,
}: {
  tone: "emerald" | "amber" | "zinc" | "rose";
  label: string;
}) {
  const styles = {
    emerald: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300",
    amber: "border-amber-400/25 bg-amber-400/10 text-amber-300",
    zinc: "border-white/10 bg-white/[0.04] text-white/45",
    rose: "border-rose-400/25 bg-rose-400/10 text-rose-300",
  }[tone];
  return (
    <span
      className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${styles}`}>
      {label}
    </span>
  );
}
