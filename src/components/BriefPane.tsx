"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileDown,
  FileText,
  ListChecks,
  Mail,
  MessageCircle,
  MessageCircleQuestion,
  Plus,
  Printer,
  Share,
  X,
} from "lucide-react";
import type { Analysis, BriefField, Decision, Priority } from "../lib/types";
import { readiness } from "../lib/engine";
import {
  briefToMarkdown,
  questionsToEmail,
  questionsToWhatsApp,
} from "../lib/format";

function escHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const PRIO_STYLE: Record<Priority, { dot: string; label: string }> = {
  high: { dot: "bg-rose-400", label: "High" },
  medium: { dot: "bg-amber-400", label: "Medium" },
  low: { dot: "bg-sky-400", label: "Low" },
};

interface Props {
  analysis: Analysis;
  decisions: Decision[];
  onNameChange: (v: string) => void;
  onSummaryChange: (v: string) => void;
  onFieldChange: (key: string, value: string) => void;
  onToggleDeliverable: (id: string) => void;
  onDeliverableText: (id: string, text: string) => void;
  onAddDeliverable: (text: string) => void;
  onRemoveDeliverable: (id: string) => void;
  onQuestionText: (id: string, text: string) => void;
  onMoveQuestion: (id: string, dir: -1 | 1) => void;
  onRemoveQuestion: (id: string) => void;
  onAddQuestion: (text: string) => void;
}

function whyAsk(item?: { status: string; title: string }) {
  if (!item) return "helps confirm the scope before work starts.";
  if (item.status === "conflict")
    return "the client's statements contradict each other.";
  if (item.status === "unclear")
    return "the wording is vague and can cause rework.";
  return `"${item.title}" is not mentioned, so price or timeline may be wrong.`;
}

type CopyKind = "markdown" | "whatsapp" | "email";

export default function BriefPane(props: Props) {
  const { analysis, decisions } = props;
  const [copied, setCopied] = useState<CopyKind | null>(null);
  const [qFilter, setQFilter] = useState<"all" | Priority>("all");
  const [newDeliverable, setNewDeliverable] = useState("");
  const [newQuestion, setNewQuestion] = useState("");

  const r = readiness(decisions);
  const b = analysis.brief;
  const doneCount = b.deliverables.filter((d) => d.done).length;
  const visibleQuestions = analysis.questions.filter(
    (q) => qFilter === "all" || q.priority === qFilter,
  );

  const writeClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
  };

  const copy = async (kind: CopyKind) => {
    const text =
      kind === "markdown"
        ? briefToMarkdown(analysis)
        : kind === "whatsapp"
          ? questionsToWhatsApp(analysis.questions)
          : questionsToEmail(analysis);
    await writeClipboard(text);
    setCopied(kind);
    window.setTimeout(() => setCopied((c) => (c === kind ? null : c)), 1800);
  };

  const downloadMarkdown = () => {
    const md = briefToMarkdown(analysis);
    const slug =
      (analysis.brief.name || "clause-brief")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 48) || "clause-brief";
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const printPdf = () => {
    const win = window.open("", "_blank", "width=840,height=920");
    if (!win) {
      return;
    }
    const fieldRows = b.fields
      .map(
        (f) =>
          `<tr><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;font-weight:600;width:160px;color:#374151">${escHtml(f.label)}</td><td style="padding:8px 12px;border-bottom:1px solid #e5e7eb;color:${f.confirmed ? "#111827" : "#6b7280"};font-style:${f.confirmed ? "normal" : "italic"}">${escHtml(f.value || "To be confirmed")}</td></tr>`,
      )
      .join("");
    const delivItems = b.deliverables
      .map(
        (d) =>
          `<li style="margin:5px 0">${d.done ? "☑" : "☐"} ${escHtml(d.text)}</li>`,
      )
      .join("");
    const qItems = analysis.questions
      .map(
        (q) =>
          `<li style="margin:6px 0">${escHtml(q.text)} <span style="color:#6b7280;font-size:11px;text-transform:uppercase">(${escHtml(q.priority)})</span></li>`,
      )
      .join("");
    win.document.write(
      `<!doctype html><html><head><title>${escHtml(b.name)}</title><style>body{font-family:Inter,system-ui,sans-serif;max-width:740px;margin:40px auto;padding:0 24px;color:#111827;line-height:1.5}h1{font-size:26px;margin:0 0 8px}h2{font-size:13px;letter-spacing:.12em;text-transform:uppercase;color:#6d28d9;margin:28px 0 10px;border-bottom:2px solid #ede9fe;padding-bottom:4px}table{width:100%;border-collapse:collapse;font-size:13.5px}ul,ol{font-size:13.5px;padding-left:20px}</style></head><body><h1>${escHtml(b.name)}</h1><p style="color:#4b5563;font-size:14px;margin:0 0 16px">${escHtml(b.summary)}</p><p style="font-size:12px;color:#6b7280">Readiness: <strong>${r.confirmed}/${r.total}</strong> confirmed</p><h2>Project Brief</h2><table>${fieldRows}</table><h2>Deliverables Checklist</h2><ul style="list-style:none;padding-left:0">${delivItems}</ul><h2>Questions for the Client</h2><ol>${qItems}</ol></body></html>`,
    );
    win.document.close();
    win.focus();
    window.setTimeout(() => win.print(), 250);
  };

  const submitDeliverable = () => {
    const t = newDeliverable.trim();
    if (!t) return;
    props.onAddDeliverable(t);
    setNewDeliverable("");
  };

  const submitQuestion = () => {
    const t = newQuestion.trim();
    if (!t) return;
    props.onAddQuestion(t);
    setNewQuestion("");
  };

  return (
    <section
      className="glass flex h-full min-h-0 flex-col overflow-hidden rounded-2xl"
      aria-label="Client brief">
      <div className="flex items-center justify-between px-4 pt-3.5 pb-2">
        <h2 className="font-display text-sm font-semibold text-white">
          Client brief
        </h2>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            r.tone === "good"
              ? "bg-emerald-400/15 text-emerald-300"
              : r.tone === "mid"
                ? "bg-amber-400/15 text-amber-300"
                : "bg-white/5 text-white/45"
          }`}>
          {r.confirmed}/{r.total} confirmed
        </span>
      </div>

      <div className="nice-scroll min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {/* identity */}
        <div className="pt-1">
          <input
            value={b.name}
            onChange={(e) => props.onNameChange(e.target.value)}
            placeholder="Project name"
            aria-label="Project name"
            className="font-display w-full border-b border-transparent bg-transparent pb-1 text-lg font-bold tracking-tight text-white transition placeholder:text-white/25 focus:border-violet-400/50 focus:outline-none"
          />
          <textarea
            value={b.summary}
            onChange={(e) => props.onSummaryChange(e.target.value)}
            placeholder="Summary of what the client asked for…"
            aria-label="Project summary"
            rows={2}
            className="mt-1 w-full resize-none bg-transparent text-xs leading-relaxed text-white/55 transition placeholder:text-white/25 focus:text-white/80 focus:outline-none"
          />
        </div>

        {/* fields */}
        <div className="mt-3 flex flex-col gap-1.5">
          {b.fields.map((f) => (
            <FieldRow key={f.key} field={f} onChange={props.onFieldChange} />
          ))}
        </div>

        {/* deliverables */}
        <div className="mt-5">
          <SectionHeader
            icon={<ListChecks className="h-3.5 w-3.5 text-violet-300" />}
            title="Deliverables checklist"
            meta={`${doneCount}/${b.deliverables.length}`}
          />
          {b.deliverables.length > 0 && (
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.06]">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400"
                initial={false}
                animate={{
                  width: `${(doneCount / b.deliverables.length) * 100}%`,
                }}
                transition={{ duration: 0.25 }}
              />
            </div>
          )}
          <div className="mt-2 flex flex-col">
            {b.deliverables.map((d) => (
              <div
                key={d.id}
                className="group flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition hover:bg-white/[0.03]">
                <button
                  onClick={() => props.onToggleDeliverable(d.id)}
                  aria-pressed={d.done}
                  aria-label={
                    d.done ? `Mark ${d.text} not done` : `Mark ${d.text} done`
                  }
                  className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-md border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 ${
                    d.done
                      ? "border-transparent bg-gradient-to-br from-violet-500 to-cyan-400"
                      : "border-white/20 hover:border-violet-300/60"
                  }`}>
                  {d.done && (
                    <motion.span
                      initial={{ scale: 0.4, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{
                        type: "spring",
                        stiffness: 500,
                        damping: 22,
                      }}>
                      <Check className="h-3 w-3 text-white" strokeWidth={3} />
                    </motion.span>
                  )}
                </button>
                <input
                  value={d.text}
                  onChange={(e) =>
                    props.onDeliverableText(d.id, e.target.value)
                  }
                  aria-label="Deliverable text"
                  className={`min-w-0 flex-1 bg-transparent text-[12.5px] transition focus:outline-none focus:text-white ${
                    d.done ? "text-white/30 line-through" : "text-white/80"
                  }`}
                />
                <button
                  onClick={() => props.onRemoveDeliverable(d.id)}
                  aria-label={`Remove ${d.text}`}
                  className="min-h-[24px] min-w-[24px] rounded-md p-0.5 text-white/25 opacity-0 transition hover:bg-white/10 hover:text-white focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 group-hover:opacity-100">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
          <div className="mt-1 flex gap-2 px-2">
            <input
              value={newDeliverable}
              onChange={(e) => setNewDeliverable(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submitDeliverable()}
              placeholder="Add a deliverable…"
              aria-label="New deliverable"
              className="min-w-0 flex-1 bg-transparent text-[12px] text-white/75 placeholder:text-white/25 focus:outline-none"
            />
            <button
              onClick={submitDeliverable}
              aria-label="Add deliverable"
              className="min-h-[28px] min-w-[28px] rounded-lg bg-white/5 p-1 text-white/50 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70">
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* questions */}
        <div className="mt-5">
          <SectionHeader
            icon={
              <MessageCircleQuestion className="h-3.5 w-3.5 text-cyan-300" />
            }
            title="Client questions"
            meta={`${analysis.questions.length}`}
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(["all", "high", "medium", "low"] as const).map((p) => {
              const count =
                p === "all"
                  ? analysis.questions.length
                  : analysis.questions.filter((q) => q.priority === p).length;
              return (
                <button
                  key={p}
                  onClick={() => setQFilter(p)}
                  aria-pressed={qFilter === p}
                  className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold capitalize transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 ${
                    qFilter === p
                      ? "border-cyan-400/50 bg-cyan-400/15 text-cyan-200"
                      : "border-white/8 bg-white/[0.03] text-white/45 hover:border-white/20 hover:text-white/75"
                  }`}>
                  {p !== "all" && (
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${PRIO_STYLE[p].dot}`}
                    />
                  )}
                  {p}
                  <span className="tabular-nums text-white/35">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex flex-col">
            {visibleQuestions.map((q, i) => (
              <div
                key={q.id}
                className="group flex items-center gap-2 rounded-lg px-2 py-1.5 transition hover:bg-white/[0.03]">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${PRIO_STYLE[q.priority].dot}`}
                  title={PRIO_STYLE[q.priority].label}
                />
                <div className="min-w-0 flex-1">
                  <input
                    value={q.text}
                    onChange={(e) => props.onQuestionText(q.id, e.target.value)}
                    aria-label={`Question ${i + 1}`}
                    className="w-full bg-transparent text-[12.5px] text-white/80 focus:text-white focus:outline-none"
                  />
                  <p className="text-[10.5px] text-white/45">
                    Why:{" "}
                    {whyAsk(
                      analysis.items.find((it) => it.question === q.text),
                    )}
                  </p>
                </div>
                <button
                  onClick={() =>
                    void navigator.clipboard?.writeText(q.text).catch(() => {})
                  }
                  aria-label="Copy question"
                  className="min-h-[24px] min-w-[24px] rounded-md p-0.5 text-white/40 hover:text-white">
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <div className="flex items-center transition md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                  <button
                    onClick={() => props.onMoveQuestion(q.id, -1)}
                    aria-label="Move question up"
                    className="min-h-[24px] min-w-[24px] rounded-md p-0.5 text-white/40 transition hover:bg-white/10 hover:text-white focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70">
                    <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => props.onMoveQuestion(q.id, 1)}
                    aria-label="Move question down"
                    className="min-h-[24px] min-w-[24px] rounded-md p-0.5 text-white/40 transition hover:bg-white/10 hover:text-white focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70">
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => props.onRemoveQuestion(q.id)}
                    aria-label="Remove question"
                    className="min-h-[24px] min-w-[24px] rounded-md p-0.5 text-white/40 transition hover:bg-white/10 hover:text-white focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {visibleQuestions.length === 0 && (
              <p className="px-2 py-3 text-xs text-white/35">
                No questions in this view.
              </p>
            )}
          </div>

          <div className="mt-1 flex gap-2 px-2">
            <input
              value={newQuestion}
              onChange={(e) => setNewQuestion(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submitQuestion()}
              placeholder="Add a question…"
              aria-label="New question"
              className="min-w-0 flex-1 bg-transparent text-[12px] text-white/75 placeholder:text-white/25 focus:outline-none"
            />
            <button
              onClick={submitQuestion}
              aria-label="Add question"
              className="min-h-[28px] min-w-[28px] rounded-lg bg-white/5 p-1 text-white/50 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70">
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* export */}
        <div className="mt-5">
          <SectionHeader
            icon={<Share className="h-3.5 w-3.5 text-white/40" />}
            title="Export"
          />
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            <ExportButton
              active={copied === "markdown"}
              onClick={() => copy("markdown")}
              icon={<FileText className="h-3.5 w-3.5" />}
              label="Markdown"
            />
            <ExportButton
              active={copied === "whatsapp"}
              onClick={() => copy("whatsapp")}
              icon={<MessageCircle className="h-3.5 w-3.5" />}
              label="WhatsApp"
            />
            <ExportButton
              active={copied === "email"}
              onClick={() => copy("email")}
              icon={<Mail className="h-3.5 w-3.5" />}
              label="Email"
            />
            <ExportButton
              active={false}
              onClick={downloadMarkdown}
              icon={<FileDown className="h-3.5 w-3.5" />}
              label=".md file"
            />
            <ExportButton
              active={false}
              onClick={printPdf}
              icon={<Printer className="h-3.5 w-3.5" />}
              label="PDF / Print"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

function SectionHeader({
  icon,
  title,
  meta,
}: {
  icon: React.ReactNode;
  title: string;
  meta?: string;
}) {
  return (
    <div className="flex items-center justify-between px-1">
      <div className="flex items-center gap-1.5">
        {icon}
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-white/40">
          {title}
        </span>
      </div>
      {meta && (
        <span className="text-[10px] tabular-nums text-white/30">{meta}</span>
      )}
    </div>
  );
}

function FieldRow({
  field,
  onChange,
}: {
  field: BriefField;
  onChange: (key: string, value: string) => void;
}) {
  const tbc = !field.confirmed;
  return (
    <div className="flex items-center gap-3 rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2 transition focus-within:border-violet-400/35">
      <span
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${tbc ? "border border-dashed border-white/30" : "bg-emerald-400"}`}
        title={tbc ? "To be confirmed" : "Confirmed"}
      />
      <span className="w-[86px] shrink-0 text-[10px] font-semibold uppercase tracking-wider text-white/40">
        {field.label}
      </span>
      <input
        value={field.value}
        onChange={(e) => onChange(field.key, e.target.value)}
        placeholder="To be confirmed"
        title={
          tbc ? "To be confirmed — open decision" : "Confirmed from the request"
        }
        className={`min-w-0 flex-1 bg-transparent text-[12.5px] transition focus:outline-none ${
          tbc ? "italic text-white/35 placeholder:not-italic" : "text-white/85"
        }`}
      />
    </div>
  );
}

function ExportButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <motion.button
      whileTap={{ scale: 0.97 }}
      onClick={onClick}
      className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 ${
        active
          ? "border-emerald-400/40 bg-emerald-400/15 text-emerald-200"
          : "border-white/8 bg-white/[0.04] text-white/65 hover:border-violet-400/40 hover:bg-white/[0.07] hover:text-white"
      }`}>
      {active ? (
        <Check className="h-3.5 w-3.5" />
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
      {active ? "Copied" : label}
    </motion.button>
  );
}
