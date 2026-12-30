"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "../lib/router";
import { motion } from "framer-motion";
import { Panel, PanelGroup, PanelResizeHandle } from "../components/Panels";
import {
  Check,
  ClipboardPaste,
  FileText,
  Loader2,
  RotateCcw,
  Save,
  ScanSearch,
  Share2,
} from "lucide-react";
import type {
  Analysis,
  Brief,
  Decision,
  Priority,
  ReviewItem,
  Status,
} from "../lib/types";
import { analyzeRequest } from "../lib/api";
import { decisionsFromItems, readiness, syncBriefFields } from "../lib/engine";
import {
  clearSession,
  decodeShare,
  encodeShare,
  hasShareHash,
  loadSession,
  saveSession,
} from "../lib/storage";
import { newBriefId, saveBrief } from "../lib/briefs";
import type { Sample } from "../lib/samples";
import RequestPane from "../components/RequestPane";
import ReviewPane from "../components/ReviewPane";
import BriefPane from "../components/BriefPane";

/** True when two messages share most words, i.e. an edit of the same request. */
function sameRequest(a: string, b: string): boolean {
  const words = (t: string) =>
    new Set(t.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
  const x = words(a);
  const y = words(b);
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared >= Math.max(x.size, y.size) * 0.5;
}

type MobileTab = "request" | "review" | "brief";

const emptyAnalysis: Analysis = {
  items: [],
  brief: {
    name: "Untitled project",
    summary: "",
    fields: [],
    deliverables: [],
  },
  questions: [],
  decisions: [],
};

function initialSession(): {
  request: string;
  analysis: Analysis | null;
  savedId: string | null;
  analyzedRequest?: string | null;
} {
  if (typeof window === "undefined")
    return { request: "", analysis: null, savedId: null };
  const hash = window.location.hash;
  if (hasShareHash(hash)) {
    const shared = decodeShare(hash);
    if (shared)
      return {
        request: shared.request,
        analysis: shared.analysis,
        savedId: null,
      };
  }
  const saved = loadSession();
  if (saved)
    return {
      request: saved.request,
      analysis: saved.analysis,
      savedId: saved.savedId ?? null,
      analyzedRequest: saved.analyzedRequest,
    };
  return { request: "", analysis: null, savedId: null };
}

import ReplyDialog from "../components/ReplyDialog";
import { reconcile } from "../lib/reconcile";

export default function Workspace() {
  const [replyOpen, setReplyOpen] = useState(false);
  const navigate = useNavigate();
  const [initial] = useState(initialSession);
  const [request, setRequest] = useState(initial.request);
  const [analysis, setAnalysis] = useState<Analysis | null>(initial.analysis);
  const [analyzedRequest, setAnalyzedRequest] = useState<string | null>(
    initial.analysis ? (initial.analyzedRequest ?? initial.request) : null,
  );
  const [savedId, setSavedId] = useState<string | null>(initial.savedId);
  const [justSaved, setJustSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<MobileTab>("request");
  const [announce, setAnnounce] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  const decisions: Decision[] = useMemo(
    () => (analysis ? decisionsFromItems(analysis.items) : []),
    [analysis],
  );
  const score = useMemo(() => readiness(decisions), [decisions]);

  /* keep the open workspace while moving between pages */
  useEffect(() => {
    saveSession(request, analysis, savedId, analyzedRequest);
  }, [request, analysis, savedId, analyzedRequest]);

  /* every analysis and edit goes to Saved briefs automatically */
  const lastSaved = useRef(initial.savedId ? initial.analysis : null);
  useEffect(() => {
    if (!analysis || analyzedRequest === null || lastSaved.current === analysis)
      return;
    lastSaved.current = analysis;
    const id = savedId ?? newBriefId();
    if (!savedId) setSavedId(id);
    saveBrief(
      {
        name: analysis.brief.name.trim() || "Untitled project",
        request: analyzedRequest,
        analysis,
      },
      id,
    ).catch(() => {});
  }, [analysis, analyzedRequest, savedId]);

  /* a shared link is read once; drop it from the address bar so refresh starts clean */
  useEffect(() => {
    if (hasShareHash(window.location.hash)) {
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname,
      );
    }
  }, []);

  /* emptying the box starts a new message; the old one is already in history */
  const changeRequest = (value: string) => {
    setRequest(value);
    if (value === "" && analysis) {
      setAnalysis(null);
      setAnalyzedRequest(null);
      setSavedId(null);
      setActiveId(null);
    }
  };

  const runAnalysis = async (text: string) => {
    if (analyzing) return;
    if (!text.trim()) {
      return;
    }
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setAnalyzing(true);
    const started = Date.now();
    try {
      const { analysis: result } = await analyzeRequest(text, ctrl.signal);
      const elapsed = Date.now() - started;
      if (elapsed < 500)
        await new Promise((r) => window.setTimeout(r, 500 - elapsed));
      if (ctrl.signal.aborted) return;
      if (analyzedRequest !== null && !sameRequest(analyzedRequest, text))
        setSavedId(null);
      setAnalysis(result);
      setAnalyzedRequest(text);
      setActiveId(null);
      setMobileTab("review");
      const c = result.items.filter((i) => i.status === "confirmed").length;
      const u = result.items.filter((i) => i.status === "unclear").length;
      const m = result.items.filter((i) => i.status === "missing").length;
      const cf = result.items.filter((i) => i.status === "conflict").length;
      setAnnounce(
        `Analysis ready: ${c} confirmed, ${u} unclear, ${m} missing${cf ? `, ${cf} conflicts` : ""}.`,
      );
    } catch {
      if (ctrl.signal.aborted) return;
    } finally {
      setAnalyzing(false);
    }
  };

  const applyReply = (reply: string) => {
    if (!analysis) {
      return {
        changes: [],
        stillOpen: [],
        newConflicts: [],
        summary: "Nothing to update",
        request,
        analysis: emptyAnalysis,
      };
    }
    const r = reconcile(request, analysis, reply);
    setRequest(r.request);
    setAnalyzedRequest(r.request);
    setAnalysis(r.analysis);
    const resolved = r.changes.filter(
      (c) => !/^Conflict|^New:/i.test(c),
    ).length;
    setAnnounce(
      resolved
        ? `Client reply applied: ${resolved} item${resolved > 1 ? "s" : ""} resolved.`
        : "Client reply read, but nothing was resolved.",
    );
    return r;
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setAnalyzing(false);
  };

  const loadSample = (s: Sample) => {
    setRequest(s.text);
    void runAnalysis(s.text);
  };

  const handleMarkClick = (item: ReviewItem) => {
    setActiveId(item.id);
    if (window.matchMedia("(max-width: 767px)").matches) setMobileTab("review");
    window.setTimeout(() => {
      document
        .getElementById(`item-${item.id}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 90);
  };

  const handleStatus = (id: string, status: Status) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      const nextItems = prev.items.map((i) =>
        i.id === id ? { ...i, status } : i,
      );
      return {
        ...prev,
        items: nextItems,
        decisions: decisionsFromItems(nextItems),
        brief: syncBriefFields(prev.brief, nextItems),
      };
    });
  };

  const handleAddItem = (title: string, status: Status, category: string) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      const newItem: ReviewItem = {
        id: `it-custom-${Date.now()}`,
        title,
        status,
        category,
        detail:
          status === "missing"
            ? "Added manually — to be confirmed"
            : "Added manually during review",
        priority:
          status === "conflict" || status === "missing" ? "high" : "medium",
      };
      return { ...prev, items: [newItem, ...prev.items] };
    });
  };

  const handleTitleChange = (id: string, title: string) => {
    setAnalysis((prev) =>
      prev
        ? {
            ...prev,
            items: prev.items.map((i) => (i.id === id ? { ...i, title } : i)),
          }
        : prev,
    );
  };

  const handleDismiss = (id: string) => {
    if (!analysis) return;
    const idx = analysis.items.findIndex((i) => i.id === id);
    if (idx < 0) return;
    const item = analysis.items[idx];
    setAnalysis({
      ...analysis,
      items: analysis.items.filter((i) => i.id !== id),
    });
  };

  const handleSave = async () => {
    if (!analysis) {
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      const saved = await saveBrief(
        {
          name: analysis.brief.name.trim() || "Untitled project",
          request: analyzedRequest ?? request,
          analysis,
        },
        savedId ?? undefined,
      );
      setSavedId(saved.id);
      setJustSaved(true);
      window.setTimeout(() => setJustSaved(false), 1800);
    } catch (err) {
    } finally {
      setSaving(false);
    }
  };

  const mutateBrief = (fn: (b: Brief) => Brief) =>
    setAnalysis((prev) => (prev ? { ...prev, brief: fn(prev.brief) } : prev));

  const briefProps = useMemo(
    () => ({
      decisions,
      onNameChange: (v: string) => mutateBrief((b) => ({ ...b, name: v })),
      onSummaryChange: (v: string) =>
        mutateBrief((b) => ({ ...b, summary: v })),
      onFieldChange: (key: string, value: string) =>
        mutateBrief((b) => ({
          ...b,
          fields: b.fields.map((f) => (f.key === key ? { ...f, value } : f)),
        })),
      onToggleDeliverable: (id: string) =>
        mutateBrief((b) => ({
          ...b,
          deliverables: b.deliverables.map((d) =>
            d.id === id ? { ...d, done: !d.done } : d,
          ),
        })),
      onDeliverableText: (id: string, text: string) =>
        mutateBrief((b) => ({
          ...b,
          deliverables: b.deliverables.map((d) =>
            d.id === id ? { ...d, text } : d,
          ),
        })),
      onAddDeliverable: (text: string) =>
        mutateBrief((b) => ({
          ...b,
          deliverables: [
            ...b.deliverables,
            { id: `d-${Date.now()}`, text, done: false },
          ],
        })),
      onRemoveDeliverable: (id: string) =>
        mutateBrief((b) => ({
          ...b,
          deliverables: b.deliverables.filter((d) => d.id !== id),
        })),
      onQuestionText: (id: string, text: string) =>
        setAnalysis((prev) =>
          prev
            ? {
                ...prev,
                questions: prev.questions.map((q) =>
                  q.id === id ? { ...q, text } : q,
                ),
              }
            : prev,
        ),
      onMoveQuestion: (id: string, dir: -1 | 1) =>
        setAnalysis((prev) => {
          if (!prev) return prev;
          const idx = prev.questions.findIndex((q) => q.id === id);
          const to = idx + dir;
          if (idx < 0 || to < 0 || to >= prev.questions.length) return prev;
          const next = [...prev.questions];
          [next[idx], next[to]] = [next[to], next[idx]];
          return { ...prev, questions: next };
        }),
      onRemoveQuestion: (id: string) =>
        setAnalysis((prev) =>
          prev
            ? { ...prev, questions: prev.questions.filter((q) => q.id !== id) }
            : prev,
        ),
      onAddQuestion: (text: string) =>
        setAnalysis((prev) =>
          prev
            ? {
                ...prev,
                questions: [
                  ...prev.questions,
                  {
                    id: `q-${Date.now()}`,
                    text,
                    priority: "medium" as Priority,
                  },
                ],
              }
            : prev,
        ),
    }),
    [decisions],
  );

  const handleShare = async () => {
    if (!analysis) {
      return;
    }
    const encoded = encodeShare(request, analysis);
    const url = `${window.location.origin}${window.location.pathname}#brief=${encoded}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
  };

  const handleClear = () => {
    clearSession();
    abortRef.current?.abort();
    setRequest("");
    setAnalysis(null);
    setAnalyzedRequest(null);
    setSavedId(null);
    setActiveId(null);
    setMobileTab("request");
    window.history.replaceState(null, "", window.location.pathname);
  };

  const sharedPaneProps = {
    request,
    setRequest: changeRequest,
    analysis,
    analyzedRequest,
    analyzing,
    activeId,
    onAnalyze: () => void runAnalysis(request),
    onCancel: handleCancel,
    onLoadSample: loadSample,
    onMarkClick: handleMarkClick,
    onActivate: handleMarkClick,
    onStatus: handleStatus,
    onDismiss: handleDismiss,
    onTitleChange: handleTitleChange,
    onAddItem: handleAddItem,
  };

  return (
    <div className="relative flex h-[calc(100dvh-3.5rem)] min-h-[560px] flex-col overflow-hidden">
      {/* workspace toolbar */}
      <div className="z-10 flex h-11 shrink-0 items-center justify-between gap-2 border-b border-white/5 bg-white/[0.025] px-3 backdrop-blur-xl sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5 text-[11px]">
          <span className="hidden font-semibold uppercase tracking-[0.18em] text-white/40 sm:inline">
            Workspace
          </span>
          {analysis ? (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-semibold ${
                score.tone === "good"
                  ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-300"
                  : score.tone === "mid"
                    ? "border-amber-400/25 bg-amber-400/10 text-amber-300"
                    : "border-violet-400/25 bg-violet-400/10 text-violet-300"
              }`}>
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  score.tone === "good"
                    ? "bg-emerald-400"
                    : score.tone === "mid"
                      ? "bg-amber-400"
                      : "bg-violet-400"
                }`}
              />
              {score.confirmed}/{score.total} Ready
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-medium text-white/45">
              Draft
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            onClick={() => void handleSave()}
            disabled={saving}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-violet-400/35 bg-violet-400/15 px-2.5 text-[11px] font-semibold text-violet-200 transition hover:border-violet-400/60 hover:bg-violet-400/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 disabled:opacity-60"
            title={
              savedId
                ? "Update the saved brief"
                : "Save this brief to your history"
            }>
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : justSaved ? (
              <Check className="h-3.5 w-3.5 text-emerald-300" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">
              {savedId ? "Update brief" : "Save brief"}
            </span>
          </button>
          {analysis && (
            <button
              onClick={() => setReplyOpen(true)}
              className="inline-flex h-8 items-center rounded-lg border border-emerald-400/40 bg-emerald-400/10 px-2.5 text-[11px] font-semibold text-emerald-300">
              Client reply
            </button>
          )}
          {replyOpen && (
            <ReplyDialog
              onApply={applyReply}
              onClose={() => setReplyOpen(false)}
            />
          )}
          <button
            onClick={() => void handleShare()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/8 bg-white/[0.04] px-2.5 text-[11px] font-medium text-white/65 transition hover:border-white/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70"
            title="Copy a compressed link to this brief">
            <Share2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Share</span>
          </button>
          <button
            onClick={handleClear}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/8 bg-white/[0.04] px-2.5 text-[11px] font-medium text-white/65 transition hover:border-rose-400/40 hover:text-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70"
            title="Start a new message">
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">New message</span>
          </button>
        </div>
      </div>

      {/* desktop: resizable three-pane workspace */}
      <div className="relative z-0 hidden min-h-0 flex-1 p-3 md:block">
        <PanelGroup
          direction="horizontal"
          autoSaveId="clause-panes-v1"
          className="h-full min-h-0">
          <Panel defaultSize={30} minSize={22} maxSize={42}>
            <div className="h-full min-h-0">
              <RequestPane {...sharedPaneProps} />
            </div>
          </Panel>
          <PanelResizeHandle className="group flex w-2.5 items-center justify-center">
            <div className="h-10 w-[3px] rounded-full bg-white/10 transition-all group-hover:bg-violet-400/60 group-active:bg-violet-300/80" />
          </PanelResizeHandle>
          <Panel defaultSize={38} minSize={26} maxSize={50}>
            <div className="h-full min-h-0">
              <ReviewPane {...sharedPaneProps} decisions={decisions} />
            </div>
          </Panel>
          <PanelResizeHandle className="group flex w-2.5 items-center justify-center">
            <div className="h-10 w-[3px] rounded-full bg-white/10 transition-all group-hover:bg-violet-400/60 group-active:bg-violet-300/80" />
          </PanelResizeHandle>
          <Panel defaultSize={32} minSize={24} maxSize={46}>
            <div className="h-full min-h-0">
              {analysis ? (
                <BriefPane analysis={analysis} {...briefProps} />
              ) : (
                <BriefPlaceholder />
              )}
            </div>
          </Panel>
        </PanelGroup>
      </div>

      {/* mobile: tabbed single pane */}
      <div className="relative z-0 flex min-h-0 flex-1 flex-col md:hidden">
        <div className="shrink-0 px-3 pt-2.5">
          <div
            className="glass flex gap-1 rounded-2xl p-1"
            role="tablist"
            aria-label="Workspace panels">
            {(
              [
                { key: "request", label: "Request", icon: ClipboardPaste },
                { key: "review", label: "Review", icon: ScanSearch },
                { key: "brief", label: "Brief", icon: FileText },
              ] as const
            ).map(({ key, label, icon: Icon }) => {
              const active = mobileTab === key;
              return (
                <button
                  key={key}
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMobileTab(key)}
                  className="relative flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-white/55 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70">
                  {active && (
                    <motion.span
                      layoutId="mobile-tab-pill"
                      className="absolute inset-0 rounded-xl bg-white/10"
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 34,
                      }}
                    />
                  )}
                  <Icon
                    className={`relative z-10 h-3.5 w-3.5 ${active ? "text-violet-300" : ""}`}
                  />
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="min-h-0 flex-1 p-3">
          <div
            className={`h-full ${mobileTab === "request" ? "block" : "hidden"}`}>
            <RequestPane {...sharedPaneProps} />
          </div>
          <div
            className={`h-full ${mobileTab === "review" ? "block" : "hidden"}`}>
            <ReviewPane {...sharedPaneProps} decisions={decisions} />
          </div>
          <div
            className={`h-full ${mobileTab === "brief" ? "block" : "hidden"}`}>
            {analysis ? (
              <BriefPane analysis={analysis} {...briefProps} />
            ) : (
              <BriefPlaceholder />
            )}
          </div>
        </div>
      </div>

      {/* screen-reader announcements */}
      <div aria-live="polite" role="status" className="sr-only">
        {announce}
      </div>
    </div>
  );
}

function BriefPlaceholder() {
  return (
    <div className="glass flex h-full flex-col items-center justify-center rounded-2xl px-6 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-violet-500/25 to-cyan-400/15">
        <FileText className="h-5 w-5 text-violet-300" />
      </div>
      <p className="font-display mt-4 text-sm font-semibold text-white">
        Your brief appears here
      </p>
      <p className="mt-1.5 max-w-[250px] text-xs leading-relaxed text-white/45">
        Confirmed details become an editable brief with a deliverables checklist
        and prioritised client questions.
      </p>
    </div>
  );
}
