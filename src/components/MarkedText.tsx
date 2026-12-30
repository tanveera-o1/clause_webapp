"use client";

import { useEffect, useMemo, useRef } from "react";
import type { ReviewItem } from "../lib/types";

interface Props {
  text: string;
  items: ReviewItem[];
  activeId: string | null;
  onMarkClick: (item: ReviewItem) => void;
}

interface Span {
  start: number;
  end: number;
  item: ReviewItem;
}

const STATUS_CLASS: Record<ReviewItem["status"], string> = {
  confirmed: "src-mark-confirmed",
  unclear: "src-mark-unclear",
  conflict: "src-mark-conflict",
  missing: "",
};

/** Renders the raw message with every cited phrase as a clickable mark that scrolls into view. */
export default function MarkedText({ text, items, activeId, onMarkClick }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!activeId || !containerRef.current) return;
    const el = containerRef.current.querySelector(`[data-item-id="${activeId}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [activeId]);

  const spans = useMemo<Span[]>(() => {
    const all: Span[] = [];
    for (const item of items) {
      if (item.quote) all.push({ start: item.quote.start, end: item.quote.end, item });
      if (item.quote2) all.push({ start: item.quote2.start, end: item.quote2.end, item });
    }
    const rank: Record<ReviewItem["status"], number> = { conflict: 0, unclear: 1, confirmed: 2, missing: 3 };
    all.sort((a, b) => a.start - b.start || rank[a.item.status] - rank[b.item.status]);
    const out: Span[] = [];
    let lastEnd = -1;
    for (const s of all) {
      if (s.start >= lastEnd) {
        out.push(s);
        lastEnd = s.end;
      }
    }
    return out;
  }, [items]);

  const parts: React.ReactNode[] = [];
  let cursor = 0;
  spans.forEach((s, i) => {
    if (s.start > cursor) parts.push(<span key={`t${i}`}>{text.slice(cursor, s.start)}</span>);
    const active = s.item.id === activeId;
    const toneClass = STATUS_CLASS[s.item.status];
    parts.push(
      <mark
        key={`m${i}`}
        data-item-id={s.item.id}
        className={`src-mark ${toneClass} ${active ? "src-mark-active" : ""}`}
        onClick={() => onMarkClick(s.item)}
        title={`${s.item.status.toUpperCase()} — ${s.item.title}`}
      >
        {text.slice(s.start, s.end)}
      </mark>
    );
    cursor = s.end;
  });
  if (cursor < text.length) parts.push(<span key="tail">{text.slice(cursor)}</span>);

  return (
    <div ref={containerRef} className="whitespace-pre-wrap break-words text-[13.5px] leading-[1.8] text-white/80">
      {parts}
    </div>
  );
}