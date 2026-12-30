import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { briefs } from "@/db/schema";

export const dynamic = "force-dynamic";

interface SaveBody {
  id?: unknown;
  name?: unknown;
  request?: unknown;
  analysis?: unknown;
}

function looksLikeAnalysis(a: unknown): boolean {
  return (
    !!a &&
    typeof a === "object" &&
    Array.isArray((a as { items?: unknown }).items) &&
    !!(a as { brief?: unknown }).brief
  );
}

/** GET /api/briefs — newest first. */
export async function GET() {
  try {
    const rows = await db.select().from(briefs).orderBy(desc(briefs.updatedAt)).limit(500);
    return NextResponse.json({
      briefs: rows.map((r) => ({
        id: r.id,
        name: r.name,
        request: r.request,
        analysis: r.analysis,
        createdAt: new Date(r.createdAt).getTime(),
        updatedAt: new Date(r.updatedAt).getTime(),
      })),
    });
  } catch (err) {
    return NextResponse.json(
      { briefs: [], error: err instanceof Error ? err.message : "Database unavailable" },
      { status: 200 },
    );
  }
}

/** POST /api/briefs — insert or update (upsert by id). */
export async function POST(req: Request) {
  let body: SaveBody;
  try {
    body = (await req.json()) as SaveBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const name = typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 140) : "Untitled project";
  const request = typeof body.request === "string" ? body.request : "";
  if (!looksLikeAnalysis(body.analysis)) {
    return NextResponse.json({ error: "A valid analysis is required" }, { status: 400 });
  }
  const id =
    typeof body.id === "string" && body.id.trim()
      ? body.id.trim().slice(0, 80)
      : `cb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  try {
    const now = new Date();
    await db
      .insert(briefs)
      .values({ id, name, request, analysis: body.analysis, createdAt: now, updatedAt: now })
      .onConflictDoUpdate({
        target: briefs.id,
        set: { name, request, analysis: body.analysis, updatedAt: now },
      });
    const [row] = await db.select().from(briefs).where(eq(briefs.id, id)).limit(1);
    return NextResponse.json({
      brief: {
        id: row.id,
        name: row.name,
        request: row.request,
        analysis: row.analysis,
        createdAt: new Date(row.createdAt).getTime(),
        updatedAt: new Date(row.updatedAt).getTime(),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not save brief" },
      { status: 500 },
    );
  }
}
