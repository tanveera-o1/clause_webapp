"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { motion } from "framer-motion";
import { Ban, PencilLine, ScanSearch, Upload } from "lucide-react";
import type { Analysis, ReviewItem } from "../lib/types";
import { SAMPLES, type Sample } from "../lib/samples";
import MarkedText from "./MarkedText";

const MAX = 20000;

const TAG_STYLE: Record<string, string> = {
  vague: "text-amber-300 border-amber-400/25 bg-amber-400/10",
  incomplete: "text-sky-300 border-sky-400/25 bg-sky-400/10",
  conflict: "text-rose-300 border-rose-400/25 bg-rose-400/10",
};

interface Props {
  request: string;
  setRequest: (v: string) => void;
  analysis: Analysis | null;
  analyzedRequest: string | null;
  analyzing: boolean;
  activeId: string | null;
  onAnalyze: () => void;
  onCancel: () => void;
  onLoadSample: (s: Sample) => void;
  onMarkClick: (item: ReviewItem) => void;
}

export default function RequestPane({
  request,
  setRequest,
  analysis,
  analyzedRequest,
  analyzing,
  activeId,
  onAnalyze,
  onCancel,
  onLoadSample,
  onMarkClick,
}: Props) {
  const [editing, setEditing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const stale =
    analysis !== null &&
    analyzedRequest !== null &&
    analyzedRequest !== request;
  const showView = analysis !== null && !editing;

  const citedCounts = analysis
    ? {
        confirmed: analysis.items.filter(
          (i) => i.status === "confirmed" && i.quote,
        ).length,
        unclear: analysis.items.filter((i) => i.status === "unclear" && i.quote)
          .length,
        conflict: analysis.items.filter(
          (i) => i.status === "conflict" && (i.quote || i.quote2),
        ).length,
      }
    : null;

  const sectionRef = useRef<HTMLElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  /* open the text box with the cursor at the end */
  const startEditing = () => {
    flushSync(() => setEditing(true));
    const box = textRef.current;
    box?.focus();
    box?.setSelectionRange(box.value.length, box.value.length);
  };

  /* Backspace / Delete on the analyzed message makes it editable */
  useEffect(() => {
    if (!showView) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Backspace" && e.key !== "Delete") return;
      const pane = sectionRef.current;
      const target = e.target as Node;
      // skip the hidden mobile/desktop copy, and keys typed elsewhere
      if (!pane || pane.offsetParent === null) return;
      if (target !== document.body && !pane.contains(target)) return;
      startEditing();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showView]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 512 * 1024) {
      return;
    }
    try {
      const content = (await file.text()).slice(0, MAX);
      setRequest(content);
      setEditing(true);
    } catch {}
  };

  return (
    <section
      ref={sectionRef}
      className="glass flex h-full min-h-0 flex-col overflow-hidden rounded-2xl"
      aria-label="Client request">
      {/* header */}
      <div className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2">
        <div className="flex items-center gap-2">
          <h2 className="font-display text-sm font-semibold text-white">
            Client message
          </h2>
          {showView && (
            <span className="rounded-full bg-violet-400/15 px-2 py-0.5 text-[10px] font-medium text-violet-300">
              original
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.md,.eml,text/plain"
            onChange={handleFile}
            className="hidden"
          />
          <button
            onClick={() => fileRef.current?.click()}
            title="Import a .txt, .md, or .eml request"
            className="inline-flex min-h-[28px] items-center gap-1.5 rounded-lg bg-white/5 px-2.5 text-xs font-medium text-white/65 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70">
            <Upload className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Import</span>
          </button>
          {showView && (
            <button
              onClick={startEditing}
              className="inline-flex min-h-[28px] items-center gap-1.5 rounded-lg bg-white/5 px-2.5 text-xs font-medium text-white/70 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70">
              <PencilLine className="h-3.5 w-3.5" />
              Edit
            </button>
          )}
        </div>
      </div>

      {/* sample pills */}
      {!analysis && (
        <div className="flex flex-wrap items-center gap-1.5 px-4 pb-2.5">
          <span className="mr-1 text-[10px] font-medium text-white/40">
            Try example:
          </span>
          {SAMPLES.map((s) => (
            <button
              key={s.id}
              onClick={() => {
                setEditing(false);
                onLoadSample(s);
              }}
              className="glass-soft group flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium text-white/70 transition hover:border-violet-400/40 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70">
              <span
                className={`rounded-full border px-1.5 py-px text-[9px] font-semibold uppercase tracking-wider ${TAG_STYLE[s.tag]}`}>
                {s.tag}
              </span>
              {s.label}
            </button>
          ))}
        </div>
      )}

      {/* highlight legend when analyzed */}
      {showView && citedCounts && (
        <div className="flex flex-wrap items-center gap-3 px-4 pb-2 text-[10px] font-medium text-white/50">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm bg-emerald-400/75" />
            {citedCounts.confirmed} confirmed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm bg-amber-400/75" />
            {citedCounts.unclear} unclear
          </span>
          {citedCounts.conflict > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm bg-rose-400/80" />
              {citedCounts.conflict} conflict
            </span>
          )}
        </div>
      )}

      {/* body */}
      <div className="flex min-h-0 flex-1 flex-col px-4">
        {showView ? (
          <div
            tabIndex={0}
            onClick={(e) => {
              // highlights still jump to their card; anywhere else edits
              if (
                !(e.target as HTMLElement).closest("mark") &&
                !window.getSelection()?.toString()
              )
                startEditing();
            }}
            className="glass-input nice-scroll min-h-0 flex-1 cursor-text overflow-y-auto rounded-xl p-4">
            <MarkedText
              text={analyzedRequest ?? request}
              items={analysis.items}
              activeId={activeId}
              onMarkClick={onMarkClick}
            />
          </div>
        ) : (
          <textarea
            ref={textRef}
            value={request}
            onChange={(e) => setRequest(e.target.value.slice(0, MAX))}
            onKeyDown={(e) => {
              if (
                (e.metaKey || e.ctrlKey) &&
                e.key === "Enter" &&
                request.trim()
              ) {
                e.preventDefault();
                setEditing(false);
                onAnalyze();
              }
            }}
            maxLength={MAX}
            placeholder="Paste the client's email, chat message, or project request here..."
            aria-label="Client request text"
            className="glass-input nice-scroll min-h-0 flex-1 resize-none rounded-xl p-4 text-[13.5px] leading-[1.75] text-white/85"
          />
        )}
      </div>

      {/* footer */}
      <div className="flex flex-col gap-2 px-4 pt-2.5 pb-4">
        <div className="flex items-center justify-between text-[10px] text-white/35">
          <span>
            {showView
              ? "Click text to edit, highlight to jump"
              : "Ctrl + Enter to analyze"}
          </span>
          <span className="tabular-nums">
            {request.length.toLocaleString()} / {MAX.toLocaleString()}
          </span>
        </div>

        {analyzing ? (
          <div className="flex gap-2">
            <button
              disabled
              className="btn-gradient flex h-11 flex-1 cursor-wait items-center justify-center gap-2 rounded-xl text-sm font-semibold text-white">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              <span>Analyzing...</span>
            </button>
            <button
              onClick={onCancel}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-white/5 px-4 text-sm font-medium text-white/70 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70">
              <Ban className="h-4 w-4" />
              Cancel
            </button>
          </div>
        ) : (
          <motion.button
            whileTap={request.trim() ? { scale: 0.985 } : undefined}
            onClick={() => {
              setEditing(false);
              onAnalyze();
            }}
            disabled={!request.trim()}
            className="btn-gradient flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">
            <ScanSearch className="h-4 w-4" />
            Analyze message
          </motion.button>
        )}
      </div>
    </section>
  );
}
