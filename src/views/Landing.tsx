"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "../lib/router";
import { AnimatePresence, motion, useInView } from "framer-motion";
import {
  ArrowRight,
  ArrowDown,
  CheckCircle2,
  CircleDashed,
  ClipboardPaste,
  FileDown,
  FileEdit,
  HelpCircle,
  LayoutDashboard,
  ListChecks,
  Lock,
  Mail,
  MessageCircle,
  MousePointerClick,
  Quote,
  ScanSearch,
  Send,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { analyze, readiness } from "../lib/engine";
import { SAMPLES } from "../lib/samples";
import { saveSession } from "../lib/storage";
import type { ReviewItem } from "../lib/types";
import LogoMark from "../components/LogoMark";

const container = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08, delayChildren: 0.08 } },
};
const item = {
  hidden: { opacity: 0, y: 22, filter: "blur(6px)" },
  show: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] as const },
  },
};

const SAMPLE_SHORT: Record<string, string> = {
  bakery: "Bakery",
  redesign: "Redesign",
  rush: "Rush Job",
};

const STATUS_LABEL: Record<ReviewItem["status"], string> = {
  confirmed: "Confirmed",
  unclear: "Unclear",
  missing: "Missing",
  conflict: "Conflict",
};

function formatFinding(c: ReviewItem): string {
  // Never repeat the same phrase twice (e.g. Vague term: "professional" — "professional")
  if (
    c.status === "unclear" &&
    c.quote &&
    c.title.toLowerCase().includes(c.quote.text.toLowerCase())
  ) {
    return c.title;
  }
  if (c.status === "conflict" && c.quote && c.quote2) {
    return `“${c.quote.text}” vs “${c.quote2.text}”`;
  }
  if (c.status === "confirmed" && c.quote) {
    return `${c.title} · “${c.quote.text}”`;
  }
  if (c.status === "missing") {
    return `${c.title} — To be confirmed`;
  }
  return c.title;
}

function renderPreviewMarks(text: string, items: ReviewItem[]) {
  const spans: { start: number; end: number; status: ReviewItem["status"] }[] =
    [];
  for (const it of items) {
    if (it.quote)
      spans.push({
        start: it.quote.start,
        end: it.quote.end,
        status: it.status,
      });
    if (it.quote2)
      spans.push({
        start: it.quote2.start,
        end: it.quote2.end,
        status: it.status,
      });
  }
  const rank: Record<ReviewItem["status"], number> = {
    conflict: 0,
    unclear: 1,
    confirmed: 2,
    missing: 3,
  };
  spans.sort((a, b) => a.start - b.start || rank[a.status] - rank[b.status]);
  const dedup: typeof spans = [];
  let last = -1;
  for (const s of spans) {
    if (s.start >= last) {
      dedup.push(s);
      last = s.end;
    }
  }
  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  dedup.forEach((s, i) => {
    if (s.start > cursor)
      nodes.push(<span key={`t${i}`}>{text.slice(cursor, s.start)}</span>);
    const cls =
      s.status === "conflict"
        ? "src-mark src-mark-conflict"
        : s.status === "unclear"
          ? "src-mark src-mark-unclear"
          : "src-mark src-mark-confirmed";
    nodes.push(
      <span key={`m${i}`} className={cls} style={{ cursor: "default" }}>
        {text.slice(s.start, s.end)}
      </span>,
    );
    cursor = s.end;
  });
  if (cursor < text.length)
    nodes.push(<span key="tail">{text.slice(cursor)}</span>);
  return nodes;
}

/**
 * Fades its content up when it comes into view.
 * By default it resets only after leaving below the screen, so it plays when scrolling down.
 * With `both`, it also resets above the screen, so it plays when scrolling up too.
 */
function Reveal({
  children,
  className = "",
  delay = 0,
  both = false,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  both?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { amount: 0.2 });
  const onScreen = useInView(ref);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (seen) setShown(true);
    else if (
      !onScreen &&
      (both || (ref.current?.getBoundingClientRect().top ?? 0) > 0)
    )
      setShown(false);
  }, [seen, onScreen, both]);

  return (
    <div ref={ref} className={className}>
      <motion.div
        className="h-full"
        initial={false}
        animate={shown ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
        transition={
          shown
            ? { duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }
            : { duration: 0 }
        }>
        {children}
      </motion.div>
    </div>
  );
}

export default function Landing() {
  const navigate = useNavigate();
  const [sampleId, setSampleId] = useState(SAMPLES[1].id);
  const activeSample = useMemo(
    () => SAMPLES.find((s) => s.id === sampleId) ?? SAMPLES[0],
    [sampleId],
  );

  const preview = useMemo(() => analyze(activeSample.text), [activeSample]);
  const previewScore = useMemo(() => readiness(preview.decisions), [preview]);

  const previewCards = useMemo(() => {
    const pick: ReviewItem[] = [];
    const byStatus = (st: ReviewItem["status"]) =>
      preview.items.find((i) => i.status === st);
    const conflict = byStatus("conflict");
    const confirmed = byStatus("confirmed");
    const unclear = byStatus("unclear");
    const missing = byStatus("missing");
    if (conflict) pick.push(conflict);
    if (confirmed) pick.push(confirmed);
    if (unclear && pick.length < 3) pick.push(unclear);
    if (missing && pick.length < 3) pick.push(missing);
    return pick.slice(0, 3);
  }, [preview]);

  const openSampleInWorkspace = () => {
    saveSession(activeSample.text, preview, null);
    navigate("/workspace");
  };

  const pct = (previewScore.confirmed / previewScore.total) * 100;

  return (
    <div className="relative overflow-x-clip">
      {/* ============ HERO ============ */}
      <section className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-4 pb-20 pt-14 sm:px-6 sm:pt-20 lg:grid-cols-12 lg:gap-10 lg:pb-24">
        <motion.div
          variants={container}
          initial="hidden"
          animate="show"
          className="lg:col-span-6">
          <motion.h1
            variants={item}
            className="font-serif text-[50px] leading-[0.98] tracking-[-0.025em] text-white sm:text-6xl xl:text-[78px]">
            The Future of
            <br />
            <span className="text-gradient italic">Web Creation.</span>
          </motion.h1>

          <motion.p
            variants={item}
            className="mt-6 max-w-[460px] text-[18px] font-medium leading-[1.55] text-white/85">
            Turn messy client messages into crystal-clear project plans.
          </motion.p>
          <motion.p
            variants={item}
            className="mt-2.5 max-w-[460px] text-[15px] leading-[1.7] text-white/55">
            Paste any chat, email, or rough idea. Clause locks in what’s
            confirmed, exposes vague wishes, catches conflicts, and builds a
            brief your client can say yes to — before a single line of code is
            written.
          </motion.p>

          <motion.div
            variants={item}
            className="mt-9 flex flex-wrap items-center gap-3">
            <Link
              to="/workspace"
              className="btn-gradient group inline-flex h-12 items-center gap-2 rounded-2xl px-6 text-[15px] font-semibold text-white">
              Open Workspace
              <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
            </Link>
            <button
              onClick={() =>
                document
                  .querySelector("#how-it-works")
                  ?.scrollIntoView({ behavior: "smooth" })
              }
              className="inline-flex h-12 items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-5 text-[14px] font-medium text-white/75 transition hover:border-white/20 hover:text-white">
              See how it works
              <ArrowDown className="h-4 w-4" />
            </button>
          </motion.div>
        </motion.div>

        {/* Hero visual — clean, zero-overlap interactive preview */}
        <div className="relative lg:col-span-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 h-[115%] w-[115%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(124,58,237,0.18),transparent_65%)] blur-2xl"
          />

          <motion.div
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="glass-card relative mx-auto max-w-[540px] overflow-hidden rounded-3xl">
            {/* header bar */}
            <div className="flex items-center justify-between gap-3 border-b border-white/6 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                </div>
                <span className="ml-2 text-xs font-semibold text-white/70">
                  Live preview
                </span>
              </div>

              <div
                className="flex items-center gap-0.5 rounded-xl border border-white/8 bg-black/30 p-0.5"
                role="tablist"
                aria-label="Sample client messages">
                {SAMPLES.map((s) => (
                  <button
                    key={s.id}
                    role="tab"
                    aria-selected={s.id === sampleId}
                    onClick={() => setSampleId(s.id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      s.id === sampleId
                        ? "bg-white/12 text-white shadow-sm"
                        : "text-white/45 hover:text-white/80"
                    }`}>
                    {SAMPLE_SHORT[s.id] ?? s.label}
                  </button>
                ))}
              </div>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activeSample.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22 }}
                className="space-y-4 p-5">
                {/* original message */}
                <div className="rounded-2xl border border-white/8 bg-black/30 p-4">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-white/45">
                      <ClipboardPaste className="h-3.5 w-3.5" /> Client message
                    </span>
                    <div className="flex items-center gap-3 text-[10px] font-medium text-white/45">
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-emerald-400" />{" "}
                        Confirmed
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-amber-400" />{" "}
                        Unclear
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-rose-400" />{" "}
                        Conflict
                      </span>
                    </div>
                  </div>
                  <p className="text-[13px] leading-[1.85] text-white/85">
                    {renderPreviewMarks(activeSample.text, preview.items)}
                  </p>
                </div>

                {/* clean summary findings */}
                <div className="space-y-2">
                  {previewCards.map((c) => {
                    const isConf = c.status === "confirmed";
                    const isUnc = c.status === "unclear";
                    const isCfl = c.status === "conflict";
                    const cardStyle = isCfl
                      ? "border-rose-400/25 bg-rose-400/8"
                      : isConf
                        ? "border-emerald-400/25 bg-emerald-400/8"
                        : isUnc
                          ? "border-amber-400/25 bg-amber-400/8"
                          : "border-dashed border-white/12 bg-white/[0.03]";
                    const pillStyle = isCfl
                      ? "bg-rose-400/15 text-rose-300"
                      : isConf
                        ? "bg-emerald-400/15 text-emerald-300"
                        : isUnc
                          ? "bg-amber-400/15 text-amber-300"
                          : "bg-white/10 text-white/55";
                    const Icon = isCfl
                      ? Zap
                      : isConf
                        ? CheckCircle2
                        : isUnc
                          ? HelpCircle
                          : CircleDashed;
                    const iconColor = isCfl
                      ? "text-rose-400"
                      : isConf
                        ? "text-emerald-400"
                        : isUnc
                          ? "text-amber-400"
                          : "text-white/45";
                    return (
                      <div
                        key={c.id}
                        className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${cardStyle}`}>
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Icon className={`h-4 w-4 shrink-0 ${iconColor}`} />
                          <span className="truncate text-[12.5px] font-medium text-white/85">
                            {formatFinding(c)}
                          </span>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${pillStyle}`}>
                          {STATUS_LABEL[c.status]}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* readiness bar + clean action */}
                <div className="flex flex-col gap-3 rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold">
                      <span className="text-white/55">Brief readiness</span>
                      <span className="text-white">
                        {previewScore.confirmed}/{previewScore.total} confirmed
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-white/10">
                      <motion.div
                        className={`h-full rounded-full ${
                          previewScore.tone === "good"
                            ? "bg-emerald-400"
                            : previewScore.tone === "mid"
                              ? "bg-amber-400"
                              : "bg-gradient-to-r from-violet-500 to-cyan-400"
                        }`}
                        initial={false}
                        animate={{ width: `${Math.max(pct, 6)}%` }}
                        transition={{ duration: 0.35 }}
                      />
                    </div>
                  </div>
                  <button
                    onClick={openSampleInWorkspace}
                    className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-violet-500/15 px-3.5 text-xs font-semibold text-violet-200 transition hover:bg-violet-500/25">
                    Try this sample
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </motion.div>
            </AnimatePresence>
          </motion.div>
        </div>
      </section>

      {/* ============ BEFORE -> AFTER ============ */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <Reveal both>
          <div className="mb-10">
            <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.22em] text-emerald-300">
              Why teams use Clause
            </p>
            <h2 className="font-serif text-4xl leading-[1.05] text-white sm:text-5xl">
              From a vague message
              <br />
              <span className="italic text-gradient">
                to a clear project plan.
              </span>
            </h2>
          </div>
        </Reveal>

        <div className="grid gap-4 lg:grid-cols-2">
          <Reveal both>
            <div className="glass rounded-2xl p-6">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/25 bg-rose-400/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-rose-300">
                Before · Raw message
              </span>
              <p className="mt-5 rounded-xl border border-white/6 bg-black/30 p-4 text-[15px] leading-relaxed text-white/80">
                “Build a{" "}
                <span
                  className="src-mark src-mark-unclear"
                  style={{ cursor: "default" }}>
                  modern
                </span>{" "}
                website{" "}
                <span
                  className="src-mark src-mark-unclear"
                  style={{ cursor: "default" }}>
                  quickly
                </span>
                .”
              </p>
              <ul className="mt-5 space-y-2.5 text-[13px] text-white/55">
                <li className="flex items-center gap-2">
                  <CircleDashed className="h-4 w-4 text-white/35" /> No page
                  count or list of features
                </li>
                <li className="flex items-center gap-2">
                  <CircleDashed className="h-4 w-4 text-white/35" /> No clear
                  deadline, budget, or content owner
                </li>
                <li className="flex items-center gap-2">
                  <CircleDashed className="h-4 w-4 text-white/35" /> Easy for
                  client and builder to expect different things
                </li>
              </ul>
            </div>
          </Reveal>

          <Reveal both delay={0.1}>
            <div className="glass rounded-2xl p-6">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                After · Draft brief
              </span>
              <div className="mt-5 space-y-2.5">
                <div className="flex items-center justify-between rounded-xl border border-amber-400/20 bg-amber-400/8 px-3.5 py-2.5 text-[13px]">
                  <span className="font-medium text-amber-200">
                    “modern” &amp; “quickly”
                  </span>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                    Unclear
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-dashed border-white/12 bg-white/[0.03] px-3.5 py-2.5 text-[13px]">
                  <span className="text-white/65">
                    Pages, features, deadline, budget, content
                  </span>
                  <span className="text-[11px] italic text-white/45">
                    To be confirmed
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-violet-400/20 bg-violet-400/10 px-3.5 py-2.5 text-[13px]">
                  <span className="font-medium text-violet-100">
                    Checklist &amp; client questions
                  </span>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-violet-300">
                    Ready
                  </span>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ============ FEATURES — BENTO ============ */}
      <section
        id="features"
        className="relative mx-auto max-w-7xl scroll-mt-20 px-4 py-16 sm:px-6">
        <Reveal both>
          <div className="mb-12 flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
            <div>
              <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.22em] text-violet-300">
                Features
              </p>
              <h2 className="font-serif text-4xl leading-[1.05] text-white sm:text-5xl">
                Simple to use.
                <br />
                <span className="italic text-gradient">
                  Built for real projects.
                </span>
              </h2>
            </div>
            <p className="max-w-sm text-[14px] leading-relaxed text-white/55">
              Everything you see here works directly inside the Clause workspace
              — no setup, no confusing menus.
            </p>
          </div>
        </Reveal>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <BentoTile
            className="lg:col-span-2"
            icon={<ShieldCheck className="h-5 w-5 text-emerald-300" />}
            tint="emerald"
            title="Every detail backed by quotes"
            copy="Every confirmed or unclear point shows the exact words copied from the client's message. Anything not mentioned is left as To be confirmed so nothing is guessed.">
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-[11px] font-medium text-emerald-200">
                <Quote className="h-3 w-3" /> “redesign our current website”{" "}
                <CheckCircle2 className="h-3 w-3" />
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/20 bg-amber-400/10 px-2.5 py-1 text-[11px] font-medium text-amber-200">
                <Quote className="h-3 w-3" /> “online ordering if possible”
              </span>
            </div>
          </BentoTile>

          <BentoTile
            icon={<LayoutDashboard className="h-5 w-5 text-violet-300" />}
            tint="violet"
            title="Live readiness score"
            copy="See at a glance how ready a project is across 6 key decisions: pages, features, deadline, budget, content, and sign-off."
          />

          <BentoTile
            icon={<MousePointerClick className="h-5 w-5 text-cyan-300" />}
            tint="cyan"
            title="Click to jump to the message"
            copy="Click any card to scroll straight to its highlighted phrase in the original message, color-coded for easy reading."
          />

          <BentoTile
            icon={<Zap className="h-5 w-5 text-rose-300" />}
            tint="rose"
            title="Catches conflicting requests"
            copy="If a client asks for a “simple one-page site” with booking and e-commerce, Clause flags the clash and writes a question to clarify it."
          />

          <BentoTile
            icon={<Lock className="h-5 w-5 text-amber-300" />}
            tint="amber"
            title="Saved briefs & instant sharing"
            copy="Drafts and history save automatically in your browser — no login required. Share any brief with a link or export a JSON backup."
          />

          <BentoTile
            className="lg:col-span-2"
            icon={<Send className="h-5 w-5 text-violet-300" />}
            tint="violet"
            title="Copy & export in one click"
            copy="Send prioritised questions on WhatsApp, copy a ready-to-send email draft, download a Markdown file, or print a clean PDF brief.">
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/8 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-semibold text-white/65">
                <MessageCircle className="h-3.5 w-3.5 text-emerald-400" />{" "}
                WhatsApp
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/8 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-semibold text-white/65">
                <Mail className="h-3.5 w-3.5 text-cyan-400" /> Email draft
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/8 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-semibold text-white/65">
                <FileDown className="h-3.5 w-3.5 text-violet-300" /> Markdown
                &amp; PDF
              </span>
            </div>
          </BentoTile>

          <BentoTile
            icon={<FileEdit className="h-5 w-5 text-fuchsia-300" />}
            tint="fuchsia"
            title="Edit everything easily"
            copy="Rename items, change statuses, tick off deliverables, add missing tasks, and reorder questions — everything updates instantly."
          />
        </div>
      </section>

      {/* ============ HOW IT WORKS ============ */}
      <section
        id="how-it-works"
        className="relative scroll-mt-20 border-t border-white/5 bg-white/[0.015] py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <Reveal>
            <div className="mb-14 text-center">
              <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.22em] text-cyan-300">
                How it works
              </p>
              <h2 className="font-serif text-4xl text-white sm:text-5xl">
                Four simple steps.{" "}
                <span className="italic text-gradient">Zero confusion.</span>
              </h2>
            </div>
          </Reveal>

          <div className="relative grid gap-10 md:grid-cols-4 md:gap-6">
            <div
              className="absolute left-0 right-0 top-7 hidden h-px bg-gradient-to-r from-transparent via-violet-400/40 to-transparent md:block"
              aria-hidden="true"
            />
            {HOW_STEPS.map((step, i) => (
              <Reveal key={step.title} delay={i * 0.08}>
                <div className="relative flex flex-col items-center text-center">
                  <div className="panel-solid relative z-10 mb-5 grid h-14 w-14 place-items-center rounded-2xl border border-violet-400/25 shadow-[0_0_32px_rgba(124,58,237,0.24)]">
                    {step.icon}
                    <span className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-cyan-500 text-[10px] font-extrabold text-white">
                      {i + 1}
                    </span>
                  </div>
                  <h3 className="font-display text-[15px] font-bold text-white">
                    {step.title}
                  </h3>
                  <p className="mt-2 max-w-[235px] text-[12.5px] leading-relaxed text-white/55">
                    {step.copy}
                  </p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ============ CTA ============ */}
      <section className="relative mx-auto max-w-7xl px-4 py-24 text-center sm:px-6">
        <div className="pointer-events-none absolute left-1/2 top-1/2 -z-10 h-[420px] w-[720px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(124,58,237,0.16),transparent_65%)] blur-3xl" />
        <Reveal>
          <p className="mb-5 text-[11px] font-bold uppercase tracking-[0.25em] text-white/35">
            Ready when you are
          </p>
          <h2 className="mx-auto max-w-4xl font-serif text-5xl leading-[1.0] tracking-[-0.02em] text-white sm:text-7xl">
            The brief is the
            <br />
            <span className="italic text-gradient">first deliverable.</span>
          </h2>
          <p className="mx-auto mt-6 max-w-md text-[16px] text-white/55">
            Paste the message you just received and get a clear brief,
            checklist, and ready-to-send client questions.
          </p>
          <button
            onClick={() => navigate("/workspace")}
            className="btn-gradient group mx-auto mt-10 inline-flex h-14 items-center gap-2.5 rounded-2xl px-8 text-[16px] font-bold text-white">
            Open the Workspace
            <ArrowRight className="h-5 w-5 transition-transform duration-300 group-hover:translate-x-1.5" />
          </button>
        </Reveal>
      </section>

      {/* ============ FOOTER ============ */}
      <footer className="footer-surface border-t border-white/5 backdrop-blur-2xl">
        <Reveal>
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
            <div className="flex flex-col justify-between gap-8 md:flex-row md:items-start">
              <div className="max-w-xs">
                <div className="flex items-center gap-2.5">
                  <LogoMark className="h-7 w-7 shrink-0" />
                  <span
                    style={{ fontFamily: "'Outfit', sans-serif" }}
                    className="bg-gradient-to-br from-violet-600 via-indigo-600 to-cyan-500 bg-clip-text text-[22px] font-bold tracking-tight text-transparent">
                    Clause
                  </span>
                </div>
                <p className="mt-3 text-[12.5px] leading-relaxed text-white/45">
                  The Future of Web Creation — turn any client message into a
                  clear, editable brief before work begins.
                </p>
              </div>
              <div className="flex gap-16 text-[13px]">
                <div>
                  <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.2em] text-white/40">
                    Product
                  </p>
                  <ul className="space-y-2 text-white/60">
                    <li>
                      <Link
                        to="/workspace"
                        className="transition hover:text-white">
                        Workspace
                      </Link>
                    </li>
                    <li>
                      <Link
                        to="/history"
                        className="transition hover:text-white">
                        Saved briefs
                      </Link>
                    </li>
                    <li>
                      <Link
                        to="/templates"
                        className="transition hover:text-white">
                        Templates
                      </Link>
                    </li>
                  </ul>
                </div>
                <div>
                  <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.2em] text-white/40">
                    Included
                  </p>
                  <ul className="space-y-2 text-white/50">
                    <li>Exact client quotes</li>
                    <li>Conflict detection</li>
                    <li>Editable brief &amp; checklist</li>
                    <li>WhatsApp, email &amp; PDF export</li>
                  </ul>
                </div>
              </div>
            </div>
            <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-white/5 pt-6 text-[11.5px] text-white/40 sm:flex-row sm:items-center">
              <span>© 2026 Clause</span>
              <span>The Future of Web Creation</span>
            </div>
          </div>
        </Reveal>
      </footer>
    </div>
  );
}

const HOW_STEPS = [
  {
    title: "Paste the message",
    copy: "Copy any WhatsApp chat, email, or note into Clause — or upload a text file.",
    icon: <ClipboardPaste className="h-6 w-6 text-violet-300" />,
  },
  {
    title: "See what's clear",
    copy: "Clause marks confirmed facts, vague words, conflicts, and missing details with exact quotes.",
    icon: <ScanSearch className="h-6 w-6 text-cyan-300" />,
  },
  {
    title: "Review & edit",
    copy: "Adjust any item, add missing tasks, and check your brief readiness score live.",
    icon: <ListChecks className="h-6 w-6 text-fuchsia-300" />,
  },
  {
    title: "Copy & send",
    copy: "Share questions on WhatsApp or email, download Markdown, or print as PDF.",
    icon: <Send className="h-6 w-6 text-emerald-300" />,
  },
];

const TINTS: Record<string, string> = {
  violet:
    "from-violet-500/20 to-violet-400/5 text-violet-300 border-violet-400/20",
  cyan: "from-cyan-500/20 to-cyan-400/5 text-cyan-300 border-cyan-400/20",
  emerald:
    "from-emerald-500/20 to-emerald-400/5 text-emerald-300 border-emerald-400/20",
  rose: "from-rose-500/20 to-rose-400/5 text-rose-300 border-rose-400/20",
  amber: "from-amber-500/20 to-amber-400/5 text-amber-300 border-amber-400/20",
  fuchsia:
    "from-fuchsia-500/20 to-fuchsia-400/5 text-fuchsia-300 border-fuchsia-400/20",
};

function BentoTile({
  icon,
  tint,
  title,
  copy,
  children,
  className = "",
}: {
  icon: React.ReactNode;
  tint: string;
  title: string;
  copy: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <Reveal both className={className}>
      <motion.div
        whileHover={{ y: -3 }}
        className="glass group h-full rounded-2xl p-5 transition-colors duration-300 hover:border-violet-400/25 sm:p-6">
        <div
          className={`mb-4 inline-flex rounded-xl border bg-gradient-to-br p-2.5 ${TINTS[tint]}`}>
          {icon}
        </div>
        <h3 className="font-display text-[16px] font-bold tracking-tight text-white">
          {title}
        </h3>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-white/55">
          {copy}
        </p>
        {children}
      </motion.div>
    </Reveal>
  );
}
