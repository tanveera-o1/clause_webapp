import { jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Saved briefs. Each row keeps the original client message plus the full
 * analysis (items, brief, questions, decisions) so the workspace can be
 * reopened exactly as it was left.
 */
export const briefs = pgTable("briefs", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  request: text("request").notNull(),
  analysis: jsonb("analysis").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type BriefRow = typeof briefs.$inferSelect;
export type NewBriefRow = typeof briefs.$inferInsert;
