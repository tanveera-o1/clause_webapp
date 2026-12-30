"use client";

import LZString from "lz-string";
import type { Analysis, SessionState } from "./types";
import { saveBrief } from "./briefs";

/* The open workspace lives in memory only: it survives page changes, but a refresh empties it. */
let session: SessionState | null = null;

export function saveSession(
  request: string,
  analysis: Analysis | null,
  savedId?: string | null,
  analyzedRequest?: string | null,
) {
  session = {
    request,
    analysis,
    savedId: savedId ?? null,
    analyzedRequest,
    savedAt: Date.now(),
  };
}

export function loadSession(): SessionState | null {
  return session;
}

export function clearSession() {
  session = null;
}

/** Older versions kept the workspace in localStorage. Move that draft to Saved briefs, once. */
export async function archiveOldSession() {
  const KEY = "clause:session:v1";
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const old = JSON.parse(raw) as SessionState;
    if (old.analysis) {
      await saveBrief(
        {
          name: old.analysis.brief.name.trim() || "Untitled project",
          request: old.request,
          analysis: old.analysis,
        },
        old.savedId ?? undefined,
      );
    }
    localStorage.removeItem(KEY);
  } catch {
    /* storage blocked or bad data: ignore */
  }
}

/** Compress the session into a URL hash (#brief=...) for cross-device sharing without accounts. */
export function encodeShare(
  request: string,
  analysis: Analysis | null,
): string {
  const json = JSON.stringify({ r: request, a: analysis });
  return LZString.compressToEncodedURIComponent(json);
}

interface SharePayload {
  r: string;
  a: Analysis | null;
}

export function decodeShare(hash: string): SessionState | null {
  try {
    const clean = hash.replace(/^#\/?(?:brief|s)=/, "").trim();
    if (!clean) return null;
    const json = LZString.decompressFromEncodedURIComponent(clean);
    if (!json) return null;
    const parsed = JSON.parse(json) as SharePayload;
    if (
      typeof parsed.r !== "string" ||
      (parsed.a !== null && typeof parsed.a !== "object")
    )
      return null;
    return { request: parsed.r, analysis: parsed.a, savedAt: Date.now() };
  } catch {
    return null;
  }
}

export function hasShareHash(hash: string): boolean {
  return (
    hash.startsWith("#brief=") ||
    hash.startsWith("#/brief=") ||
    hash.startsWith("#s=") ||
    hash.startsWith("#/s=")
  );
}