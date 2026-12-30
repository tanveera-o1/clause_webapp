import type { Analysis, ClientQuestion, Priority } from "./types";

const priorityLabel: Record<Priority, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

export function questionsToWhatsApp(questions: ClientQuestion[]): string {
  const lines = questions.map((q, i) => `${i + 1}. ${q.text}`);
  return [
    "Hi! Before we kick off, a few quick questions to confirm the scope:",
    "",
    ...lines,
    "",
    "Once confirmed, I'll share the final timeline and quote. Thanks!",
  ].join("\n");
}

export function briefToMarkdown(a: Analysis): string {
  const b = a.brief;
  const conflicts = a.items.filter((i) => i.status === "conflict");
  const unclear = a.items.filter((i) => i.status === "unclear");
  const out: string[] = [];
  out.push(`# ${b.name}`);
  out.push("");
  out.push(`> ${b.summary}`);
  out.push("");
  out.push(`## Project Brief`);
  out.push("");
  for (const f of b.fields) {
    const v = f.value || "To be confirmed";
    out.push(`- **${f.label}:** ${f.confirmed ? v : `${v} _(to be confirmed)_`}`);
  }
  if (conflicts.length > 0 || unclear.length > 0) {
    out.push("");
    out.push(`## Items Requiring Clarification`);
    out.push("");
    for (const c of conflicts) {
      out.push(`- **[Conflict]** ${c.title}${c.quote ? ` — "${c.quote.text}"` : ""}${c.quote2 ? ` vs "${c.quote2.text}"` : ""}`);
    }
    for (const u of unclear) {
      out.push(`- **[Unclear]** ${u.title}${u.quote ? ` — "${u.quote.text}"` : ""}`);
    }
  }
  out.push("");
  out.push(`## Deliverables Checklist`);
  out.push("");
  for (const d of b.deliverables) out.push(`- [${d.done ? "x" : " "}] ${d.text}`);
  out.push("");
  out.push(`## Questions for the Client`);
  out.push("");
  a.questions.forEach((q, i) => {
    out.push(`${i + 1}. ${q.text} _(${priorityLabel[q.priority]} priority)_`);
  });
  return out.join("\n");
}

export function questionsToEmail(a: Analysis): string {
  const b = a.brief;
  const out: string[] = [];
  out.push(`Subject: Quick clarifications before we start — ${b.name}`);
  out.push("");
  out.push(`Hi,`);
  out.push("");
  out.push(`Thanks for sharing your project request. Here is a summary of what we have so far:`);
  out.push("");
  for (const f of b.fields) {
    const v = f.value || "To be confirmed";
    out.push(`• ${f.label}: ${v}`);
  }
  out.push("");
  out.push(`To quote accurately and avoid any surprises, could you confirm:`);
  out.push("");
  a.questions.forEach((q, i) => {
    out.push(`${i + 1}. ${q.text}`);
  });
  out.push("");
  out.push(`Once these are settled, we can send over a firm timeline and quote.`);
  out.push("");
  out.push(`Best regards`);
  return out.join("\n");
}

export function plainText(a: Analysis): string {
  return briefToMarkdown(a);
}
