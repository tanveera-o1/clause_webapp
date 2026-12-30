import { NextResponse } from "next/server";
import { analyze } from "@/lib/engine";
import type { Analysis } from "@/lib/types";

export const dynamic = "force-dynamic";

interface Body {
  text?: unknown;
}

/**
 * Runs the Clause verification engine server-side.
 *
 * If a GEMINI_API_KEY is present in the environment, a second pass uses Gemini
 * to *add* clarifying questions that the deterministic engine may have missed.
 * The deterministic result is always the baseline, so the response shape and
 * the evidence guarantees never depend on an external service.
 */
export async function POST(req: Request) {
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const text = typeof body.text === "string" ? body.text : "";
  if (!text.trim()) {
    return NextResponse.json({ error: "text is required" }, { status: 400 });
  }
  if (text.length > 20000) {
    return NextResponse.json({ error: "Message is too long (20k characters max)" }, { status: 413 });
  }

  let analysis: Analysis;
  try {
    analysis = analyze(text);
  } catch (err) {
    return NextResponse.json(
      { error: "Analysis failed", detail: err instanceof Error ? err.message : "unknown" },
      { status: 500 },
    );
  }

  const notes: string[] = [];
  let source = "engine";

  const gemini = await enrichWithGemini(text, analysis, notes);
  if (gemini) {
    analysis = gemini;
    source = "engine+gemini";
  }

  return NextResponse.json({ analysis, source, notes });
}

/* ------------------------------------------------------------------ */
/*  Optional Gemini second pass                                       */
/* ------------------------------------------------------------------ */

async function enrichWithGemini(
  text: string,
  base: Analysis,
  notes: string[],
): Promise<Analysis | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;

  const existing = base.questions.map((q) => q.text.toLowerCase());
  const prompt = `You are a senior web studio project manager. Below is a raw client request.

CLIENT REQUEST:
"""
${text.slice(0, 6000)}
"""

Already-asked questions:
${base.questions.map((q) => `- ${q.text}`).join("\n") || "(none)"}

List up to 3 additional clarifying questions that are NOT in the list above and that a studio
would genuinely need before quoting. Focus on facts: numbers, dates, page counts, feature scope,
content ownership, approval flow. Reply with JSON only:
{"questions":[{"text":"...","priority":"high|medium|low","reason":"..."}]}`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${key}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 500, responseMimeType: "application/json" },
        }),
        signal: controller.signal,
      },
    );
    clearTimeout(timer);
    if (!res.ok) {
      notes.push(`Gemini enrichment skipped (${res.status})`);
      return null;
    }
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const raw = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    const parsed = JSON.parse(match[0]) as {
      questions?: { text?: string; priority?: string; reason?: string }[];
    };
    const added = (parsed.questions ?? [])
      .filter((q) => typeof q.text === "string" && q.text.trim().length > 8)
      .filter((q) => !existing.some((e) => e === q.text!.trim().toLowerCase()))
      .slice(0, 3)
      .map((q, i) => ({
        id: `q-ai-${Date.now()}-${i}`,
        text: q.text!.trim(),
        priority: (q.priority === "high" || q.priority === "low" ? q.priority : "medium") as
          | "high"
          | "medium"
          | "low",
        reason: q.reason?.slice(0, 160) || "Added by AI second pass",
      }));
    if (!added.length) return null;
    notes.push(`${added.length} extra question${added.length > 1 ? "s" : ""} from the AI second pass`);
    return { ...base, questions: [...base.questions, ...added].slice(0, 18) };
  } catch (err) {
    notes.push(err instanceof Error ? `Gemini enrichment skipped (${err.message})` : "Gemini enrichment skipped");
    return null;
  }
}
