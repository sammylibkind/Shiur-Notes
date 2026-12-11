import {
  pgTable,
  uuid,
  text,
  date,
  integer,
  boolean,
  timestamp,
  jsonb,
  primaryKey,
  index,
} from "drizzle-orm/pg-core";

/**
 * Every user-owned table carries `user_id` (the Supabase auth user id).
 * All queries filter on it, so adding classmates later needs no schema change.
 * Shared shiur materials (Stage 4) will add a `shiur_groups` table and an
 * optional `group_id` on these rows rather than reshaping them.
 */

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
};

/** Optional grouping of several shiur days that belong to one sugya. */
export const sugyos = pgTable(
  "sugyos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    masechta: text("masechta").notNull(), // Sefaria book name, e.g. "Bava Metzia"
    title: text("title").notNull(),
    ...timestamps,
  },
  (t) => [index("sugyos_user_idx").on(t.userId)],
);

/** One day of shiur. The primary organizational unit. */
export const shiurim = pgTable(
  "shiurim",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    date: date("date").notNull(),
    masechta: text("masechta").notNull(),
    daf: integer("daf").notNull(),
    amud: text("amud").notNull(), // "a" | "b"
    topic: text("topic").notNull().default(""),
    notes: text("notes").notNull().default(""), // general shiur notes
    sugyaId: uuid("sugya_id").references(() => sugyos.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [index("shiurim_user_date_idx").on(t.userId, t.date)],
);

/**
 * A highlighted span of Gemara saved for a shiur day.
 * Anchored by (amud ref, version, segment + word offsets) and also stores a
 * snapshot of the words, so a later edit on Sefaria can be detected instead
 * of silently shifting the highlight.
 */
export const gemaraPassages = pgTable(
  "gemara_passages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    shiurId: uuid("shiur_id")
      .notNull()
      .references(() => shiurim.id, { onDelete: "cascade" }),
    masechta: text("masechta").notNull(),
    daf: integer("daf").notNull(),
    amud: text("amud").notNull(),
    versionTitle: text("version_title").notNull(),
    startSegment: integer("start_segment").notNull(), // 0-based line index on the amud
    startWord: integer("start_word").notNull(),
    endSegment: integer("end_segment").notNull(),
    endWord: integer("end_word").notNull(), // inclusive
    sefariaRef: text("sefaria_ref").notNull(), // e.g. "Berakhot 2a:1-3", for linking commentaries later
    textSnapshot: text("text_snapshot").notNull(),
    label: text("label").notNull().default(""),
    isPrimary: boolean("is_primary").notNull().default(false),
    position: integer("position").notNull().default(0),
    ...timestamps,
  },
  (t) => [index("passages_shiur_idx").on(t.shiurId), index("passages_user_idx").on(t.userId)],
);

/**
 * Cache of text fetched from Sefaria (not user-owned). Keeps word offsets
 * stable, makes revisits fast, and records the license of every version.
 */
export const sefariaTexts = pgTable(
  "sefaria_texts",
  {
    ref: text("ref").notNull(), // "Berakhot.2a"
    versionTitle: text("version_title").notNull(),
    heRef: text("he_ref").notNull(),
    segments: jsonb("segments").$type<string[]>().notNull(),
    license: text("license").notNull(),
    versionSource: text("version_source").notNull().default(""),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.ref, t.versionTitle] })],
);

export type Shiur = typeof shiurim.$inferSelect;
export type GemaraPassage = typeof gemaraPassages.$inferSelect;
export type Sugya = typeof sugyos.$inferSelect;
