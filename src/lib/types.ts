export type Status = "confirmed" | "unclear" | "missing" | "conflict";
export type Priority = "high" | "medium" | "low";

export interface QuoteSpan {
  text: string;
  start: number;
  end: number;
}

export interface ReviewItem {
  id: string;
  status: Status;
  category: string;
  title: string;
  detail: string;
  quote?: QuoteSpan;
  quote2?: QuoteSpan;
  question?: string;
  priority: Priority;
  /** Which readiness decision this item feeds (live re-scoring on edits). */
  decisionKey?: string;
}

export interface BriefField {
  key: string;
  label: string;
  value: string;
  confirmed: boolean;
}

export interface Deliverable {
  id: string;
  text: string;
  done: boolean;
}

export interface ClientQuestion {
  id: string;
  text: string;
  priority: Priority;
  reason?: string;
  /** Which decision slot this question belongs to, so replies can close it. */
  slot?: string;
}

export interface Brief {
  name: string;
  summary: string;
  fields: BriefField[];
  deliverables: Deliverable[];
}

export interface Decision {
  key: string;
  label: string;
  status: Status;
}

export interface Analysis {
  items: ReviewItem[];
  brief: Brief;
  questions: ClientQuestion[];
  decisions: Decision[];
  /** Detected project category (e.g. "Website", "E-commerce", "Redesign"). */
  projectType?: string;
}

/** A single fact the engine extracted, backed by an exact quote span. */
export interface Finding {
  slot: string;
  /** Normalised, human-readable value. */
  value: string;
  /** Exact span inside the source text this value came from. */
  quote: QuoteSpan;
  sentence: string;
  /** 0..1 — how sure the engine is that this is a real, concrete answer. */
  confidence: number;
  /** value = concrete, vague = mentioned but not measurable, absent = explicitly absent */
  kind: "value" | "vague" | "absent";
  /** Optional machine readable payload (page names, feature names…). */
  tags?: string[];
  feature?: string;
  negate?: boolean;
}

export interface SessionState {
  request: string;
  analysis: Analysis | null;
  savedAt: number;
  /** the message the current analysis was made from */
  analyzedRequest?: string | null;
  /** id of the saved brief this session was opened from, if any */
  savedId?: string | null;
}
