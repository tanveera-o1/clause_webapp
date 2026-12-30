"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  CheckCircle2,
  CircleAlert,
  Copy,
  Info,
  MessageSquareReply,
  Sparkles,
} from "lucide-react";
import type { ReplyOutcome } from "../lib/reconcile";

interface Props {
  onApply: (reply: string) => ReplyOutcome;
  onClose: () => void;
}

export default function ReplyDialog({ onApply, onClose }: Props) {
  const [reply, setReply] = useState("");
  const [outcome, setOutcome] = useState<ReplyOutcome | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const resolved =
    outcome?.changes.filter((c) => !/^Conflict|^New:/i.test(c)) ?? [];

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add client reply"
        className="panel-solid max-h-[86vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-violet-400/25 p-6 text-[var(--text-primary)] shadow-2xl">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-500/15 text-violet-500">
            <MessageSquareReply className="h-5 w-5" />
          </span>
          <div className="flex-1">
            <h2 className="text-base font-semibold">
              {!outcome
                ? "Add client reply"
                : resolved.length > 0
                  ? "Brief updated"
                  : outcome.newConflicts.length > 0
                    ? "New conflict found"
                    : "Nothing resolved yet"}
            </h2>
            <p className="mt-0.5 text-xs opacity-60">
              {outcome
                ? outcome.summary
                : "Paste the answer your client sent you — any wording works."}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 opacity-60 hover:opacity-100">
            <X />
          </button>
        </div>

        {outcome ? (
          <div className="mt-5 space-y-4">
            {outcome.changes.length > 0 && (
              <section>
                <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">
                  <Sparkles className="h-3.5 w-3.5 text-violet-400" />
                  What changed
                </h3>
                <ul className="space-y-2 text-sm">
                  {outcome.changes.map((c) => {
                    const isConflict = /^Conflict:/i.test(c);
                    const isNew = /^New:/i.test(c);
                    return (
                      <li
                        key={c}
                        className={`flex gap-2.5 rounded-xl p-3 ${
                          isConflict
                            ? "bg-rose-500/10 border border-rose-400/20 text-rose-200"
                            : isNew
                              ? "bg-violet-500/10 border border-violet-400/20 text-violet-200"
                              : "bg-violet-500/10 border border-violet-400/20 text-violet-200"
                        }`}>
                        {isConflict ? (
                          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                        ) : isNew ? (
                          <Info className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
                        ) : (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
                        )}
                        <span>{c.replace(/^Conflict:\s*/i, "")}</span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {outcome.stillOpen.length > 0 && (
              <section>
                <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">
                  <Info className="h-3.5 w-3.5 text-white/40" />
                  Still open ({outcome.stillOpen.length})
                </h3>
                <ul className="space-y-2 text-sm">
                  {outcome.stillOpen.map((q) => (
                    <li
                      key={q}
                      className="flex items-start gap-2.5 rounded-xl bg-white/[0.04] border border-white/10 p-3 text-white/70">
                      <span className="flex-1">{q}</span>
                      <button
                        onClick={() => {
                          navigator.clipboard?.writeText(q).catch(() => {});
                        }}
                        aria-label="Copy question"
                        className="rounded-lg p-1 text-white/30 transition hover:bg-white/10 hover:text-white">
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {outcome.changes.length === 0 && outcome.stillOpen.length === 0 && (
              <p className="rounded-xl bg-violet-500/10 border border-violet-400/20 p-3 text-sm text-violet-200">
                The reply was read, but it did not state anything concrete
                enough to close an open item.
              </p>
            )}
          </div>
        ) : (
          <>
            <textarea
              autoFocus
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              rows={6}
              placeholder="Example: Budget is ₹30,000. We need it live by 15 January. We'll provide all the photos ourselves."
              className="mt-5 w-full resize-none rounded-xl border border-violet-400/30 bg-violet-500/5 p-3 text-sm focus:border-violet-500 focus:outline-none"
            />
            <p className="mt-2 text-[11px] leading-relaxed text-white/40">
              Numbers, dates, page counts, feature names and content ownership
              are understood — the exact words your client used become the proof
              shown in the brief.
            </p>
          </>
        )}

        <div className="mt-5 flex justify-end gap-2 text-sm font-semibold">
          <button
            onClick={onClose}
            className="rounded-xl px-4 py-2.5 opacity-70 hover:bg-violet-500/10 hover:opacity-100">
            {outcome ? "Done" : "Cancel"}
          </button>
          {!outcome && (
            <button
              disabled={!reply.trim()}
              onClick={() => setOutcome(onApply(reply.trim()))}
              className="btn-gradient rounded-xl px-5 py-2.5 text-white disabled:opacity-40">
              Update brief
            </button>
          )}
          {outcome && resolved.length > 0 && (
            <button
              onClick={onClose}
              className="btn-gradient rounded-xl px-5 py-2.5 text-white">
              Back to brief
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function X() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2">
      <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
    </svg>
  );
}
