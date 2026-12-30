"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "../lib/router";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import { ArrowUpRight, ArrowRight, Check, Copy, Search, X } from "lucide-react";
import { analyze, readiness } from "../lib/engine";
import { TEMPLATES, type TemplateTone } from "../lib/samples";
import { saveSession } from "../lib/storage";
import type { Status } from "../lib/types";
import MarkedText from "../components/MarkedText";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "clear", label: "Clear" },
  { key: "vague", label: "Vague" },
  { key: "incomplete", label: "Missing details" },
  { key: "conflict", label: "Conflict" },
] as const;

const TONE_DOT: Record<TemplateTone, string> = {
  clear: "bg-emerald-400",
  vague: "bg-amber-400",
  incomplete: "bg-sky-400",
  conflict: "bg-rose-400",
};

const STATUS_DOT: Record<Status, string> = {
  confirmed: "bg-emerald-400",
  unclear: "bg-amber-400",
  missing: "bg-slate-400/60",
  conflict: "bg-rose-400",
};

const STATUS_TEXT: Record<Status, string> = {
  confirmed: "Confirmed",
  unclear: "Unclear",
  missing: "Missing",
  conflict: "Conflict",
};

const EASE = [0.22, 1, 0.36, 1] as const;
const SPRING = { type: "spring", stiffness: 320, damping: 30 } as const;

type Entry = {
  tpl: (typeof TEMPLATES)[number];
  result: ReturnType<typeof analyze>;
};

export default function Templates() {
  const [filter, setFilter] = useState<"all" | TemplateTone>("all");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const all = useMemo<Entry[]>(
    () => TEMPLATES.map((tpl) => ({ tpl, result: analyze(tpl.text) })),
    [],
  );
  const q = query.trim().toLowerCase();
  const visible = all.filter(
    ({ tpl }) =>
      (filter === "all" || tpl.tone === filter) &&
      `${tpl.title} ${tpl.category} ${tpl.text}`.toLowerCase().includes(q),
  );
  const opened = all.find((e) => e.tpl.id === openId);

  return (
    <MotionConfig reducedMotion="user">
      <div className="mx-auto w-full max-w-6xl px-4 pb-20 pt-14 sm:px-6">
        <header className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="font-serif text-4xl tracking-[-0.02em] text-white sm:text-5xl">
              Start with a real example
            </h1>
            <p className="mt-3 text-[15px] text-white/55">
              Pick a client message, spot what’s missing, and turn it into a
              clear brief.
            </p>
          </div>
          <label className="relative block w-full md:w-72">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search templates"
              aria-label="Search templates"
              className="glass-input h-11 w-full rounded-full pl-11 pr-4 text-sm text-white"
            />
          </label>
        </header>

        <div className="mt-8 flex flex-wrap gap-1 border-b border-white/8 pb-4">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              aria-pressed={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={`relative rounded-full px-4 py-2 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 ${
                filter === f.key
                  ? "text-white"
                  : "text-white/50 hover:text-white"
              }`}>
              {filter === f.key && (
                <motion.span
                  layoutId="tpl-filter"
                  transition={SPRING}
                  className="absolute inset-0 rounded-full bg-violet-500/25"
                />
              )}
              <span className="relative">{f.label}</span>
            </button>
          ))}
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map(({ tpl, result }, i) => {
            const score = readiness(result.decisions);
            return (
              <motion.article
                key={`${filter}-${tpl.id}`}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: false, amount: 0.2 }}
                transition={{
                  duration: 0.55,
                  delay: (i % 3) * 0.08,
                  ease: EASE,
                }}
                whileHover={{
                  y: -3,
                  transition: { duration: 0.3, ease: EASE },
                }}
                className="glass group relative flex flex-col rounded-3xl p-2.5 transition-colors duration-300 hover:border-violet-400/25">
                {/* message preview */}
                <div className="relative h-44 overflow-hidden rounded-2xl bg-violet-500/[0.07] p-4 pb-0">
                  <div
                    aria-hidden="true"
                    className="glass-card h-full translate-y-1 overflow-hidden rounded-t-xl p-4 transition-transform duration-500 [mask-image:linear-gradient(#000_55%,transparent)] group-hover:-translate-y-0.5">
                    <MarkedText
                      text={tpl.text}
                      items={result.items}
                      activeId={null}
                      onMarkClick={() => {}}
                    />
                  </div>
                </div>
                <div className="flex items-start justify-between gap-3 px-3 pt-4">
                  <h2 className="font-display text-[16px] font-bold tracking-tight text-white">
                    {tpl.title}
                  </h2>
                  <ArrowUpRight className="h-5 w-5 shrink-0 text-white/30 transition duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-violet-300" />
                </div>
                <div className="flex items-center justify-between px-3 pb-2.5 pt-2 text-[12px] text-white/45">
                  <span className="flex items-center gap-2">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${TONE_DOT[tpl.tone]}`}
                    />
                    {tpl.badge}
                  </span>
                  <span>
                    {score.confirmed} of {score.total} confirmed
                  </span>
                </div>
                <button
                  onClick={() => setOpenId(tpl.id)}
                  aria-label={`Preview ${tpl.title}`}
                  className="absolute inset-0 rounded-3xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                />
              </motion.article>
            );
          })}
        </div>

        {visible.length === 0 && (
          <p className="py-16 text-center text-sm text-white/55">
            No templates found. Try another word or choose All.
          </p>
        )}
      </div>

      {mounted &&
        createPortal(
          <AnimatePresence>
            {opened && (
              <Preview entry={opened} onClose={() => setOpenId(null)} />
            )}
          </AnimatePresence>,
          document.body,
        )}
    </MotionConfig>
  );
}

function Preview({
  entry: { tpl, result },
  onClose,
}: {
  entry: Entry;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);
  const score = readiness(result.decisions);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      opener?.focus();
    };
  }, []);

  const openInWorkspace = () => {
    saveSession(tpl.text, result, null);
    navigate("/workspace");
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(tpl.text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {}
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4 backdrop-blur-md">
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={tpl.title}
        initial={{ y: 40, scale: 0.95 }}
        animate={{ y: 0, scale: 1 }}
        exit={{ y: 24, scale: 0.97 }}
        transition={SPRING}
        onClick={(e) => e.stopPropagation()}
        className="panel-solid nice-scroll max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-white/10 p-6 shadow-2xl sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
              {tpl.title}
            </h2>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-white/55">
              {tpl.description}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-2 text-white/50 transition hover:bg-white/10 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="glass-input mt-6 rounded-2xl p-5 [&_mark]:cursor-default">
          <MarkedText
            text={tpl.text}
            items={result.items}
            activeId={null}
            onMarkClick={() => {}}
          />
        </div>

        <p className="mt-6 text-[13px] font-semibold text-white/80">
          {score.confirmed} of {score.total} confirmed,{" "}
          {result.questions.length} questions to ask
        </p>
        <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          {result.decisions.map((d) => (
            <li
              key={d.key}
              className="flex items-center gap-2 text-[13px] text-white/65">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[d.status]}`}
              />
              {d.label}
              <span className="sr-only">: {d.status}</span>
            </li>
          ))}
        </ul>

        <div className="mt-8 flex gap-2.5">
          <button
            autoFocus
            onClick={openInWorkspace}
            className="btn-gradient inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl px-6 text-sm font-semibold text-white">
            Use this template <ArrowRight className="h-4 w-4" />
          </button>
          <button
            onClick={() => void copy()}
            className="inline-flex h-12 items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-5 text-sm font-medium text-white/70 transition hover:border-violet-400/40 hover:text-white">
            {copied ? (
              <Check className="h-4 w-4 text-emerald-400" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
