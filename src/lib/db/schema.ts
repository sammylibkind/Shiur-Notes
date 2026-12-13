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
  check,
  uniqueIndex,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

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

export const TEXT_KINDS = ["gemara", "rashi", "tosafot"] as const;
export type TextKind = (typeof TEXT_KINDS)[number];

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
    endDaf: integer("end_daf"), // optional: last daf covered that day (same masechta)
    endAmud: text("end_amud"),
    topic: text("topic").notNull().default(""), // short description of the day
    notes: text("notes").notNull().default(""), // general shiur notes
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
    sugyaId: uuid("sugya_id").references(() => sugyos.id, { onDelete: "set null" }),
    textKind: text("text_kind").$type<TextKind>().notNull().default("gemara"), // gemara | rashi | tosafot
    commentIndex: integer("comment_index"), // for rashi/tosafot: which comment on the line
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

/** The sugyos learned on a day, in order. A sugya can continue across several days. */
export const shiurSugyos = pgTable(
  "shiur_sugyos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    shiurId: uuid("shiur_id")
      .notNull()
      .references(() => shiurim.id, { onDelete: "cascade" }),
    sugyaId: uuid("sugya_id")
      .notNull()
      .references(() => sugyos.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    notes: text("notes").notNull().default(""), // notes for this topic on this day
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("shiur_sugyos_unique").on(t.shiurId, t.sugyaId), index("shiur_sugyos_sugya_idx").on(t.sugyaId)],
);

/** One Rashi or Tosafos comment; `dh` is how many leading words are the dibbur hamaschil. */
export type CommentEntry = { text: string; dh: number };

/** Cache of Rashi / Tosafos for an amud: one array of comments per Gemara line. */
export const sefariaCommentary = pgTable(
  "sefaria_commentary",
  {
    ref: text("ref").notNull(), // "Rashi on Berakhot.2a"
    versionTitle: text("version_title").notNull(),
    lines: jsonb("lines").$type<CommentEntry[][]>().notNull(),
    license: text("license").notNull(),
    versionSource: text("version_source").notNull().default(""),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.ref, t.versionTitle] })],
);

export type Shiur = typeof shiurim.$inferSelect;
export type GemaraPassage = typeof gemaraPassages.$inferSelect;
export type Sugya = typeof sugyos.$inferSelect;

/* ───────────────────────── Stage 2: sources ───────────────────────── */


/** A Rishon, Acharon, parallel Gemara or other source from the packet, attached to a shiur day. */
export const sources = pgTable(
  "sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    shiurId: uuid("shiur_id")
      .notNull()
      .references(() => shiurim.id, { onDelete: "cascade" }),
    type: text("type").notNull().default(""), // free text, e.g. ראשון, אחרון, שו״ת, מדרש
    sugyaId: uuid("sugya_id").references(() => sugyos.id, { onDelete: "set null" }), // the topic it belongs to
    // A source brought inside another source (e.g. a Gemara quoted by an Acharon). Deleting the parent moves it up a level.
    parentSourceId: uuid("parent_source_id").references((): AnyPgColumn => sources.id, { onDelete: "set null" }),
    sefer: text("sefer").notNull().default(""), // author / sefer, e.g. תוספות, קצות החושן
    dibburHamaschil: text("dibbur_hamaschil").notNull().default(""),
    masechta: text("masechta"), // where the source sits, when it is on a daf
    daf: integer("daf"),
    amud: text("amud"),
    reference: text("reference").notNull().default(""), // free text, e.g. "סימן שמ ס״ק א"
    notes: text("notes").notNull().default(""),
    position: integer("position").notNull().default(0),
    ...timestamps,
  },
  (t) => [index("sources_shiur_idx").on(t.shiurId), index("sources_user_idx").on(t.userId)],
);

/**
 * Photos of a source. The original upload is always kept unchanged; a smaller
 * display copy is made in the browser so pages load quickly on a phone.
 */
export const sourceImages = pgTable(
  "source_images",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id").notNull(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("upload"), // "upload" (a photo) | "hebrewbooks" (a page of a sefer) | "vilna" (an amud of Shas)
    originalPath: text("original_path"),
    displayPath: text("display_path"),
    hbBook: integer("hb_book"), // HebrewBooks book number (req=…)
    hbPage: integer("hb_page"), // page in that book (pgnum=…)
    vilnaMasechta: text("vilna_masechta"), // kind "vilna": an amud of Shas, shown as the printed Vilna page
    vilnaDaf: integer("vilna_daf"),
    vilnaAmud: text("vilna_amud"),
    originalType: text("original_type").notNull().default("image/jpeg"),
    width: integer("width"),
    height: integer("height"),
    position: integer("position").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("source_images_source_idx").on(t.sourceId)],
);

export const RELATIONS = [
  "explains",
  "asks_on",
  "answers",
  "disagrees_with",
  "agrees_with",
  "discusses",
  "quotes",
  "related",
] as const;
export type Relation = (typeof RELATIONS)[number];

/**
 * An explicit, directional relationship entered by the user:
 * "<source> <relation> <passage or source>". Nothing is inferred.
 */
export const connections = pgTable(
  "connections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    shiurId: uuid("shiur_id")
      .notNull()
      .references(() => shiurim.id, { onDelete: "cascade" }),
    fromSourceId: uuid("from_source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "cascade" }),
    toPassageId: uuid("to_passage_id").references(() => gemaraPassages.id, { onDelete: "cascade" }),
    toSourceId: uuid("to_source_id").references(() => sources.id, { onDelete: "cascade" }),
    relation: text("relation").$type<Relation>().notNull(),
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("connections_shiur_idx").on(t.shiurId),
    index("connections_from_idx").on(t.fromSourceId),
    check(
      "connections_one_target",
      sql`(${t.toPassageId} is not null)::int + (${t.toSourceId} is not null)::int = 1`,
    ),
  ],
);

/**
 * Sefarim you've used from HebrewBooks, so next time you just pick the book.
 * `anchors` are pages you placed on a daf, used to estimate where another daf is.
 */
export const hbBooks = pgTable(
  "hb_books",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    bookId: integer("book_id").notNull(),
    title: text("title").notNull(),
    anchors: jsonb("anchors").$type<HbAnchor[]>().notNull().default([]),
    lastPage: integer("last_page").notNull().default(1),
    ...timestamps,
  },
  (t) => [uniqueIndex("hb_books_user_book").on(t.userId, t.bookId)],
);
export type HbAnchor = { masechta: string; daf: number; amud: string; page: number };
export type HbBook = typeof hbBooks.$inferSelect;

export type Source = typeof sources.$inferSelect;
export type SourceImage = typeof sourceImages.$inferSelect;
export type Connection = typeof connections.$inferSelect;
