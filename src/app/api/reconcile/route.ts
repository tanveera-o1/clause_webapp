import { NextResponse } from "next/server";
import { reconcile, type ReplyOutcome } from "@/lib/reconcile";
import type { Analysis } from "@/lib/types";

export const dynamic = "force-dynamic";

function isAnalysis(a: unknown): a is Analysis {
  return (
    !!a &&
    typeof a === "object" &&
    Array.isArray((a as Analysis).items) &&
    !!(a as Analysis).brief &&
    Array.isArray((a as Analysis).brief.fields)
  );
}

interface Body {
  request?: unknown;
  analysis?: unknown;
  reply?: unknown;
}

/**
 * Merges a client's reply into an existing brief.
 * Only *stated* facts resolve items; everything else is reported as still open,
 * so the dialog never silently claims progress it cannot back up.
 */
export async function POST(req: Request) {
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const request = typeof body.request === "string" ? body.request : "";
  const reply = typeof body.reply === "string" ? body.reply : "";
  if (!isAnalysis(body.analysis)) {
    return NextResponse.json({ error: "A previous analysis is required" }, { status: 400 });
  }
  if (!reply.trim()) {
    return NextResponse.json({ error: "reply is required" }, { status: 400 });
  }
  if (reply.length > 20000) {
    return NextResponse.json({ error: "Reply is too long (20k characters max)" }, { status: 413 });
  }

  try {
    const outcome: ReplyOutcome = reconcile(request, body.analysis, reply);
    return NextResponse.json({ outcome });
  } catch (err) {
    return NextResponse.json(
      { error: "Could not merge the reply", detail: err instanceof Error ? err.message : "unknown" },
      { status: 500 },
    );
  }
}
