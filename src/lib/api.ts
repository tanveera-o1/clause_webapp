"use client";

import type { Analysis } from "./types";
import { analyze as localAnalyze } from "./engine";
import type { ReplyOutcome } from "./reconcile";

export interface AnalyzeResult {
  analysis: Analysis;
  source: "server" | "local";
  aiSource?: string;
  notes?: string[];
}

function valid(a: unknown): a is Analysis {
  return (
    !!a &&
    typeof a === "object" &&
    Array.isArray((a as Analysis).items) &&
    !!(a as Analysis).brief &&
    Array.isArray((a as Analysis).questions)
  );
}

/**
 * Analyze via the backend API, falling back to the identical deterministic
 * engine bundled with the client so the app never shows a dead screen.
 */
export async function analyzeRequest(text: string, signal?: AbortSignal): Promise<AnalyzeResult> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    if (signal) {
      signal.addEventListener("abort", () => controller.abort(), { once: true });
    }
    const res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (res.ok) {
      const ct = res.headers.get("content-type") ?? "";
      if (ct.includes("application/json")) {
        const data = (await res.json()) as {
          analysis?: Analysis;
          source?: string;
          notes?: string[];
        };
        if (valid(data.analysis)) {
          return {
            analysis: data.analysis,
            source: "server",
            aiSource: data.source,
            notes: data.notes,
          };
        }
      }
    }
  } catch {
    /* fall through to the local engine */
  }
  return { analysis: localAnalyze(text), source: "local" };
}

/** Merge a client reply into the current brief on the server. */
export async function reconcileRequest(
  request: string,
  analysis: Analysis,
  reply: string,
): Promise<ReplyOutcome> {
  try {
    const res = await fetch("/api/reconcile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request, analysis, reply }),
    });
    if (res.ok) {
      const ct = res.headers.get("content-type") ?? "";
      if (ct.includes("application/json")) {
        const data = (await res.json()) as { outcome?: ReplyOutcome };
        if (data.outcome && Array.isArray(data.outcome.changes)) return data.outcome;
      }
    }
  } catch {
    /* fall through */
  }
  // local fallback — the exact same engine runs in the browser
  const { reconcile } = await import("./reconcile");
  return reconcile(request, analysis, reply);
}
