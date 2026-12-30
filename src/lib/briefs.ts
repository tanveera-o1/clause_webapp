"use client";

import type { Analysis } from "./types";

export interface SavedBrief {
  id: string;
  name: string;
  request: string;
  analysis: Analysis;
  createdAt: number;
  updatedAt: number;
}

export interface BriefInput {
  name: string;
  request: string;
  analysis: Analysis;
}

const LOCAL_KEY = "clause:briefs:v2";

export const newBriefId = () =>
  `cb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/* ---------------- local mirror (offline / DB-down safety net) ---------------- */

function readLocal(): SavedBrief[] {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedBrief[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocal(items: SavedBrief[]) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(items.slice(0, 300)));
  } catch {
    /* storage blocked — server copy still holds the data */
  }
}

function sortList(list: SavedBrief[]): SavedBrief[] {
  return [...list].sort((a, b) => b.updatedAt - a.updatedAt);
}

/* ---------------- public API: Postgres first, local mirror second ---------------- */

export async function listBriefs(): Promise<SavedBrief[]> {
  try {
    const res = await fetch("/api/briefs", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { briefs?: SavedBrief[] };
      const list = Array.isArray(data.briefs) ? data.briefs : [];
      if (list.length) {
        writeLocal(list);
        return sortList(list);
      }
    }
  } catch {
    /* offline: use the mirror */
  }
  const local = readLocal();
  if (local.length) return sortList(local);

  // migrate the legacy IndexedDB/localStorage key once
  try {
    const legacy = localStorage.getItem("clause:briefs:v1");
    if (legacy) {
      const parsed = JSON.parse(legacy) as SavedBrief[];
      if (Array.isArray(parsed) && parsed.length) {
        writeLocal(parsed);
        for (const b of parsed) void saveBrief(b, b.id);
        return sortList(parsed);
      }
    }
  } catch {
    /* ignore */
  }
  return [];
}

export async function saveBrief(input: BriefInput, existingId?: string): Promise<SavedBrief> {
  const now = Date.now();
  const id = existingId ?? newBriefId();
  const existing = readLocal().find((b) => b.id === id);
  const record: SavedBrief = {
    id,
    name: input.name.trim() || "Untitled project",
    request: input.request,
    analysis: input.analysis,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  // optimistic local write so the UI is instant and never loses work
  writeLocal([record, ...readLocal().filter((b) => b.id !== id)]);

  try {
    const res = await fetch("/api/briefs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: record.id,
        name: record.name,
        request: record.request,
        analysis: record.analysis,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { brief?: SavedBrief };
      if (data.brief) return data.brief;
    } else {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error || "Server refused the save");
    }
  } catch (err) {
    if (err instanceof Error && !/fetch|network|Failed/i.test(err.message)) throw err;
    // network problem: the local mirror already has it
  }
  return record;
}

export async function deleteBrief(id: string): Promise<void> {
  writeLocal(readLocal().filter((b) => b.id !== id));
  try {
    await fetch(`/api/briefs/${encodeURIComponent(id)}`, { method: "DELETE" });
  } catch {
    /* local copy already updated */
  }
}

/** Export all saved briefs as a portable JSON backup string. */
export async function exportBriefsJson(): Promise<string> {
  const briefs = await listBriefs();
  return JSON.stringify(
    { app: "clause", version: 2, exportedAt: new Date().toISOString(), briefs },
    null,
    2,
  );
}

/** Import briefs from a JSON backup file, merging by id without duplicating items. */
export async function importBriefsJson(
  raw: string,
): Promise<{ added: number; updated: number }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("That file is not valid JSON.");
  }
  const arr = Array.isArray(parsed)
    ? parsed
    : typeof parsed === "object" &&
        parsed !== null &&
        Array.isArray((parsed as { briefs?: unknown }).briefs)
      ? (parsed as { briefs: unknown[] }).briefs
      : null;
  if (!arr) throw new Error("No briefs found in that backup file.");

  const existing = await listBriefs();
  const existingIds = new Set(existing.map((b) => b.id));
  let added = 0;
  let updated = 0;

  const local = readLocal();
  for (const item of arr) {
    if (!item || typeof item !== "object") continue;
    const b = item as Partial<SavedBrief>;
    if (
      typeof b.request !== "string" ||
      !b.analysis ||
      typeof b.analysis !== "object" ||
      !Array.isArray(b.analysis.items) ||
      !b.analysis.brief
    ) {
      continue;
    }
    const id = typeof b.id === "string" && b.id.trim() ? b.id.trim() : newBriefId();
    const record: SavedBrief = {
      id,
      name:
        typeof b.name === "string" && b.name.trim()
          ? b.name.trim().slice(0, 120)
          : b.analysis.brief.name || "Untitled project",
      request: b.request,
      analysis: b.analysis,
      createdAt: typeof b.createdAt === "number" ? b.createdAt : Date.now(),
      updatedAt: typeof b.updatedAt === "number" ? b.updatedAt : Date.now(),
    };
    await saveBrief(record, id);
    const idx = local.findIndex((x) => x.id === id);
    if (idx >= 0) local[idx] = record;
    else local.push(record);
    if (existingIds.has(id)) updated++;
    else added++;
  }
  writeLocal(local);

  if (added === 0 && updated === 0) throw new Error("No valid briefs found in that file.");
  return { added, updated };
}
