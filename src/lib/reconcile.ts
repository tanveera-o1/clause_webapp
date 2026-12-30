import type { Analysis, Finding, QuoteSpan, ReviewItem } from "./types";
import {
  extractFindings,
  findingsFromReply,
  hintSlots,
  overlap,
  type SlotKey,
} from "./engine";

export const REPLY_SEPARATOR = "\n\nClient reply:\n";

export interface ReplyOutcome {
  /** Human readable list of what changed. */
  changes: string[];
  /** Questions the reply did NOT answer, phrased so they can be copied and sent. */
  stillOpen: string[];
  /** New contradictions the reply introduced. */
  newConflicts: string[];
  /** One line summary for the dialog header. */
  summary: string;
  /** The merged conversation (original request + reply). */
  request: string;
  /** The updated analysis. */
  analysis: Analysis;
}

interface SlotChange {
  slot: SlotKey;
  finding: Finding;
}

const SLOT_LABEL: Record<string, string> = {
  pages: "Pages & scope",
  features: "Features",
  deadline: "Deadline",
  budget: "Budget",
  content: "Content",
  approvals: "Decision maker",
  revisions: "Revisions",
  done: "Definition of done",
  payments: "Payment terms",
  exclusions: "Out of scope",
  platform: "Platform / tech",
  contact: "Contact",
  branding: "Design direction",
  business: "Business",
  audience: "Audience",
  projectType: "Project type",
};

const FIELD_OF_SLOT: Record<string, string> = {
  pages: "pages",
  features: "features",
  deadline: "deadline",
  budget: "budget",
  content: "content",
  approvals: "approver",
  revisions: "revisions",
  done: "done",
  payments: "payments",
  exclusions: "outOfScope",
  platform: "platform",
  projectType: "projectType",
  business: "business",
};

function merge(request: string, reply: string): { merged: string; offset: number } {
  const base = (request ?? "").trimEnd();
  const tail = reply.trim();
  const merged = `${base}${REPLY_SEPARATOR}${tail}`;
  return { merged, offset: merged.length - tail.length };
}

function shift(q: QuoteSpan | undefined, offset: number): QuoteSpan | undefined {
  return q ? { ...q, start: q.start + offset, end: q.end + offset } : undefined;
}

function shorten(s: string, n = 70): string {
  return s.replace(/\s+/g, " ").trim().length > n
    ? s.replace(/\s+/g, " ").trim().slice(0, n - 1).trimEnd() + "…"
    : s.replace(/\s+/g, " ").trim();
}

/** Slot values that the reply actually settles, best evidence first. */
function settleSlots(reply: string): SlotChange[] {
  const findings = findingsFromReply(reply);
  const order: SlotKey[] = [
    "budget", "deadline", "pages", "features", "content", "approvals",
    "revisions", "done", "payments", "platform", "exclusions", "contact", "business",
  ];
  const picked: SlotChange[] = [];
  const seen = new Set<string>();

  for (const slot of order) {
    const group = findings.filter((f) => f.slot === slot);
    if (!group.length) continue;
    const best = [...group].sort((a, b) => b.confidence - a.confidence)[0];
    picked.push({ slot, finding: best });
    for (const f of group) seen.add(f.value.toLowerCase());
  }

  // extra concrete findings that were not the "best" of their slot
  for (const f of findings) {
    if (f.slot === "features" && !seen.has(f.value.toLowerCase())) {
      picked.push({ slot: f.slot, finding: f });
      seen.add(f.value.toLowerCase());
    }
  }
  return picked;
}

export function reconcile(request: string, prev: Analysis, reply: string): ReplyOutcome {
  const settled = settleSlots(reply);
  const settledSlots = new Set(settled.map((s) => s.slot));
  const { merged, offset } = merge(request, reply);
  const allFindings = extractFindings(reply).findings;

  const changes: string[] = [];
  const newConflicts: string[] = [];
  const answered = new Set<string>();
  const items: ReviewItem[] = [];
  const usedFindings = new Set<string>();

  const findingKey = (f: Finding) => `${f.slot}:${f.quote.start}:${f.quote.end}`;

  /* ---------- 1. resolve open decision items ---------- */
  for (const old of prev.items) {
    if (old.status === "confirmed") {
      items.push(old);
      continue;
    }

    // features / design items resolve by meaning, not by slot
    if (!old.decisionKey || old.decisionKey === "features" || old.decisionKey === "branding") {
      const hit = allFindings.find((f) => {
        const a = `${old.title} ${old.question ?? ""} ${old.detail}`;
        return overlap(a, f.sentence) >= 0.34 && !usedFindings.has(findingKey(f));
      });
      if (hit) {
        usedFindings.add(findingKey(hit));
        const negated = hit.negate === true;
        const title = negated ? `Excluded: ${old.title}` : old.title;
        items.push({
          ...old,
          id: old.id,
          title,
          status: "confirmed",
          detail: `Resolved by the client's reply — “${shorten(hit.sentence, 110)}”`,
          quote: shift(hit.quote, offset),
          quote2: undefined,
          question: undefined,
        });
        answered.add(old.title);
        changes.push(
          `${title}: ${old.status} → confirmed${negated ? " (ruled out)" : ""} — “${shorten(hit.quote.text, 46)}”`,
        );
        continue;
      }
      items.push(old);
      continue;
    }

    const slotHit = settled.find((s) => s.slot === old.decisionKey);
    if (slotHit) {
      const f = slotHit.finding;
      const sameEvidence = old.quote?.text.toLowerCase() === f.quote.text.toLowerCase();
      if (!sameEvidence) {
        usedFindings.add(findingKey(f));
        const label = SLOT_LABEL[old.decisionKey] ?? old.title;
        items.push({
          ...old,
          id: old.id,
          status: "confirmed",
          title: label,
          detail: `Resolved by the client's reply — “${shorten(f.sentence, 110)}”`,
          quote: shift(f.quote, offset),
          quote2: undefined,
          question: undefined,
        });
        if (old.question) answered.add(old.question);
        answered.add(old.title);
        changes.push(`${label}: ${old.status} → ${f.value} — “${shorten(f.quote.text, 46)}”`);
        continue;
      }
    }
    items.push(old);
  }

  /* ---------- 2. brand-new facts the reply introduced ---------- */
  for (const s of settled) {
    const key = findingKey(s.finding);
    if (usedFindings.has(key)) continue;
    const fieldKey = FIELD_OF_SLOT[s.slot];
    const alreadyHasValue = prev.brief.fields.some(
      (f) => f.key === fieldKey && f.confirmed && f.value && !/^to be confirmed|^not stated$/i.test(f.value),
    );
    const alreadyCovered = items.some(
      (i) => i.decisionKey === s.slot && (i.status === "confirmed" || i.status === "conflict"),
    );
    // a reply can add one more feature without repeating the ones already known
    const featureAlreadyKnown =
      s.slot === "features" &&
      items.some((i) => i.decisionKey === "features" && i.title === s.finding.feature);
    if (featureAlreadyKnown) continue;
    if (alreadyCovered && alreadyHasValue && s.slot !== "features") continue;
    usedFindings.add(key);

    const label = SLOT_LABEL[s.slot] ?? s.slot;
    const id = `it-reply-${s.finding.quote.start}`;
    items.unshift({
      id,
      status: "confirmed",
      category: s.slot === "exclusions" ? "Scope" : "Reply",
      title: `${label}: ${shorten(s.finding.value, 40)}`,
      detail: `New information from the client's reply — “${shorten(s.finding.sentence, 110)}”`,
      quote: shift(s.finding.quote, offset),
      priority: s.slot === "budget" || s.slot === "deadline" ? "high" : "medium",
      decisionKey: s.slot,
    });
    changes.push(`New: ${label} = ${shorten(s.finding.value, 50)}`);
  }

  /* ---------- 3. contradictions the reply introduced ---------- */
  for (const slot of ["budget", "deadline", "pages"] as SlotKey[]) {
    const replyValues = allFindings.filter((f) => f.slot === slot && f.kind === "value");
    if (!replyValues.length) continue;
    const oldConfirmed = prev.items.find(
      (i) => i.decisionKey === slot && i.status === "confirmed" && i.quote,
    );
    if (!oldConfirmed?.quote) continue;
    const oldValue = oldConfirmed.quote.text;
    const newValue = replyValues[0].quote.text;
    if (oldValue.toLowerCase() === newValue.toLowerCase()) continue;
    if (newConflicts.length >= 2) break;
    const title = `${SLOT_LABEL[slot]} changed: “${shorten(oldValue, 28)}” → “${shorten(newValue, 28)}”`;
    items.unshift({
      id: `it-reconflict-${slot}-${replyValues[0].quote.start}`,
      status: "conflict",
      category: "Conflict",
      title,
      detail: `The earlier message confirmed ${shorten(oldValue, 40)}, but the reply now says ${shorten(newValue, 40)}. Re-confirm before quoting.`,
      quote: oldConfirmed.quote,
      quote2: shift(replyValues[0].quote, offset),
      priority: "high",
      decisionKey: slot,
    });
    newConflicts.push(title);
    changes.push(`Conflict: ${title}`);
  }

  /* ---------- 4. drop answered questions, rebuild what is still open ---------- */
  const remainingQuestions = prev.questions.filter((q) => {
    if (answered.has(q.text)) return false;
    // deterministic: the question was tagged with the slot it belongs to
    if (q.slot && settledSlots.has(q.slot as SlotKey)) return false;
    const slots = hintSlots(q.text);
    if (slots.some((s) => settledSlots.has(s)) && overlap(q.text, reply) >= 0.2) return false;
    return overlap(q.text, reply) < 0.45;
  });

  /* ---------- 5. add questions for gaps the reply revealed ---------- */
  const stillOpen = [...remainingQuestions.map((q) => q.text)];
  for (const item of items) {
    if (item.status === "missing" && item.decisionKey && item.question) {
      if (!stillOpen.includes(item.question)) stillOpen.push(item.question);
    }
  }

  /* ---------- 6. rebuild the brief ---------- */
  const fields = prev.brief.fields.map((f) => {
    const slotForField = Object.entries(FIELD_OF_SLOT).find(([, v]) => v === f.key)?.[0];
    if (!slotForField) return f;
    const hit = settled.find((s) => s.slot === slotForField);
    if (!hit) return f;
    const value = hit.finding.value;
    if (!f.confirmed || /^to be confirmed|^not stated$/i.test(f.value) || f.value !== value) {
      return { ...f, value, confirmed: true };
    }
    return f;
  });

  const featureNames = new Set(
    items
      .filter((i) => i.decisionKey === "features" && i.status === "confirmed" && !/^excluded/i.test(i.title))
      .map((i) => i.title),
  );

  const analysis: Analysis = {
    ...prev,
    items,
    brief: {
      ...prev.brief,
      fields,
      deliverables: prev.brief.deliverables.map((d) =>
        /core features/i.test(d.text)
          ? { ...d, text: `${Math.max(featureNames.size, 1)} core features implemented and tested` }
          : d,
      ),
    },
    questions: remainingQuestions,
  };

  const stillOpenCount = stillOpen.length;
  const resolvedCount = changes.filter((c) => !c.startsWith("Conflict") && !c.startsWith("New:")).length;

  const summary =
    resolvedCount > 0
      ? `${resolvedCount} item${resolvedCount > 1 ? "s" : ""} resolved${
          newConflicts.length ? `, ${newConflicts.length} new conflict${newConflicts.length > 1 ? "s" : ""}` : ""
        }${stillOpenCount ? `, ${stillOpenCount} still open` : ", nothing left open"}`
      : newConflicts.length
        ? `${newConflicts.length} new conflict${newConflicts.length > 1 ? "s" : ""} found`
        : `Nothing resolved — ${stillOpenCount} question${stillOpenCount === 1 ? "" : "s"} still open`;

  return { changes, stillOpen, newConflicts, summary, request: merged, analysis };
}
