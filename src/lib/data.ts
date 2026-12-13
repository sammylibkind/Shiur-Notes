import "server-only";
import { and, asc, desc, eq, gt, inArray, lt, ne, or, sql } from "drizzle-orm";
import { getDb, schema } from "./db";

const { shiurim, gemaraPassages, sugyos, shiurSugyos, sources, sourceImages, connections, hbBooks } = schema;

export async function listShiurim(userId: string) {
  const db = await getDb();
  return db
    .select({
      id: shiurim.id,
      date: shiurim.date,
      masechta: shiurim.masechta,
      daf: shiurim.daf,
      amud: shiurim.amud,
      endDaf: shiurim.endDaf,
      endAmud: shiurim.endAmud,
      topic: shiurim.topic,
      // Sub-queries use fully qualified names so "id" can't resolve to the inner table's own column.
      sugyaTitles: sql<string>`(select coalesce(string_agg(s.title, ' · ' order by ss.position), '') from shiur_sugyos ss join sugyos s on s.id = ss.sugya_id where ss.shiur_id = "shiurim"."id")`,
      passageCount: sql<number>`(select count(*)::int from gemara_passages gp where gp.shiur_id = "shiurim"."id")`,
      sourceCount: sql<number>`(select count(*)::int from sources src where src.shiur_id = "shiurim"."id")`,
      primaryText: sql<string | null>`(select gp.text_snapshot from gemara_passages gp where gp.shiur_id = "shiurim"."id" order by gp.is_primary desc, gp.position asc limit 1)`,
    })
    .from(shiurim)
    .where(eq(shiurim.userId, userId))
    .orderBy(desc(shiurim.date), desc(shiurim.createdAt));
}

export type ShiurListItem = Awaited<ReturnType<typeof listShiurim>>[number];

/** The sugyos on a day, each with the other days it was learned on. */
async function loadDaySugyos(userId: string, shiurId: string) {
  const db = await getDb();
  const rows = await db
    .select({
      linkId: shiurSugyos.id,
      sugyaId: sugyos.id,
      title: sugyos.title,
      position: shiurSugyos.position,
      notes: shiurSugyos.notes,
    })
    .from(shiurSugyos)
    .innerJoin(sugyos, eq(sugyos.id, shiurSugyos.sugyaId))
    .where(and(eq(shiurSugyos.userId, userId), eq(shiurSugyos.shiurId, shiurId)))
    .orderBy(asc(shiurSugyos.position), asc(shiurSugyos.createdAt));
  if (!rows.length) return [];
  const others = await db
    .select({ sugyaId: shiurSugyos.sugyaId, shiurId: shiurim.id, date: shiurim.date })
    .from(shiurSugyos)
    .innerJoin(shiurim, eq(shiurim.id, shiurSugyos.shiurId))
    .where(
      and(
        eq(shiurSugyos.userId, userId),
        inArray(
          shiurSugyos.sugyaId,
          rows.map((r) => r.sugyaId),
        ),
        ne(shiurSugyos.shiurId, shiurId),
      ),
    )
    .orderBy(asc(shiurim.date));
  return rows.map((r) => ({ ...r, otherDays: others.filter((o) => o.sugyaId === r.sugyaId) }));
}

export type DaySugya = Awaited<ReturnType<typeof loadDaySugyos>>[number];

export async function getShiur(userId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await getDb();
  const [shiur] = await db
    .select()
    .from(shiurim)
    .where(and(eq(shiurim.userId, userId), eq(shiurim.id, id)))
    .limit(1);
  if (!shiur) return null;
  const passages = await db
    .select()
    .from(gemaraPassages)
    .where(and(eq(gemaraPassages.userId, userId), eq(gemaraPassages.shiurId, id)))
    .orderBy(desc(gemaraPassages.isPrimary), asc(gemaraPassages.position), asc(gemaraPassages.createdAt));
  const [daySugyos, { sourceList, conns }] = await Promise.all([loadDaySugyos(userId, id), loadSources(userId, id)]);
  return { ...shiur, sugyos: daySugyos, passages, sources: sourceList, connections: conns };
}

async function loadSources(userId: string, shiurId: string) {
  const db = await getDb();
  const srcs = await db
    .select()
    .from(sources)
    .where(and(eq(sources.userId, userId), eq(sources.shiurId, shiurId)))
    .orderBy(asc(sources.position), asc(sources.createdAt));
  const imgs = srcs.length
    ? await db
        .select({
          id: sourceImages.id,
          sourceId: sourceImages.sourceId,
          width: sourceImages.width,
          height: sourceImages.height,
          position: sourceImages.position,
          originalType: sourceImages.originalType,
          kind: sourceImages.kind,
          hbBook: sourceImages.hbBook,
          hbPage: sourceImages.hbPage,
          vilnaMasechta: sourceImages.vilnaMasechta,
          vilnaDaf: sourceImages.vilnaDaf,
          vilnaAmud: sourceImages.vilnaAmud,
        })
        .from(sourceImages)
        .where(
          and(
            eq(sourceImages.userId, userId),
            inArray(
              sourceImages.sourceId,
              srcs.map((s) => s.id),
            ),
          ),
        )
        .orderBy(asc(sourceImages.position), asc(sourceImages.createdAt))
    : [];
  const conns = await db
    .select()
    .from(connections)
    .where(and(eq(connections.userId, userId), eq(connections.shiurId, shiurId)))
    .orderBy(asc(connections.createdAt));
  const sourceList = srcs.map((s) => ({ ...s, images: imgs.filter((i) => i.sourceId === s.id) }));
  return { sourceList, conns };
}

export type ShiurDetail = NonNullable<Awaited<ReturnType<typeof getShiur>>>;
export type SourceWithImages = ShiurDetail["sources"][number];

/** A single source plus everything on its day, for the source page. */
export async function getSourcePage(userId: string, shiurId: string, sourceId: string) {
  const shiur = await getShiur(userId, shiurId);
  if (!shiur) return null;
  const source = shiur.sources.find((s) => s.id === sourceId);
  if (!source) return null;
  return { shiur, source };
}

/** Previous / next shiur by date, for moving between days. */
export async function getNeighbors(userId: string, date: string, createdAt: Date) {
  const db = await getDb();
  const cols = { id: shiurim.id, date: shiurim.date, masechta: shiurim.masechta, daf: shiurim.daf, amud: shiurim.amud };
  const prev = await db
    .select(cols)
    .from(shiurim)
    .where(
      and(
        eq(shiurim.userId, userId),
        or(lt(shiurim.date, date), and(eq(shiurim.date, date), lt(shiurim.createdAt, createdAt))),
      ),
    )
    .orderBy(desc(shiurim.date), desc(shiurim.createdAt))
    .limit(1);
  const next = await db
    .select(cols)
    .from(shiurim)
    .where(
      and(
        eq(shiurim.userId, userId),
        or(gt(shiurim.date, date), and(eq(shiurim.date, date), gt(shiurim.createdAt, createdAt))),
      ),
    )
    .orderBy(asc(shiurim.date), asc(shiurim.createdAt))
    .limit(1);
  return { prev: prev[0] ?? null, next: next[0] ?? null };
}

export async function listSugyos(userId: string) {
  const db = await getDb();
  return db.select().from(sugyos).where(eq(sugyos.userId, userId)).orderBy(asc(sugyos.masechta), asc(sugyos.title));
}

/** Everything learned in one sugya, across all the days it was learned. */
export async function getSugyaPage(userId: string, sugyaId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(sugyaId)) return null;
  const db = await getDb();
  const [sugya] = await db
    .select()
    .from(sugyos)
    .where(and(eq(sugyos.id, sugyaId), eq(sugyos.userId, userId)))
    .limit(1);
  if (!sugya) return null;
  const days = await db
    .select({ id: shiurim.id, date: shiurim.date, daf: shiurim.daf, amud: shiurim.amud, endDaf: shiurim.endDaf, endAmud: shiurim.endAmud })
    .from(shiurSugyos)
    .innerJoin(shiurim, eq(shiurim.id, shiurSugyos.shiurId))
    .where(and(eq(shiurSugyos.sugyaId, sugyaId), eq(shiurSugyos.userId, userId)))
    .orderBy(asc(shiurim.date), asc(shiurim.createdAt));
  const passages = await db
    .select()
    .from(gemaraPassages)
    .where(and(eq(gemaraPassages.userId, userId), eq(gemaraPassages.sugyaId, sugyaId)))
    .orderBy(asc(gemaraPassages.daf), asc(gemaraPassages.amud), asc(gemaraPassages.startSegment));
  const passageIds = passages.map((p) => p.id);
  const linked = passageIds.length
    ? await db
        .select({
          connectionId: connections.id,
          relation: connections.relation,
          toPassageId: connections.toPassageId,
          sourceId: sources.id,
          shiurId: sources.shiurId,
          sefer: sources.sefer,
          type: sources.type,
          dibburHamaschil: sources.dibburHamaschil,
        })
        .from(connections)
        .innerJoin(sources, eq(sources.id, connections.fromSourceId))
        .where(and(eq(connections.userId, userId), inArray(connections.toPassageId, passageIds)))
    : [];
  return { sugya, days, passages, linked };
}

/** What this user has typed before for source types and sefarim, most used first (for suggestions). */
export async function getSourceVocab(userId: string) {
  const db = await getDb();
  const sefarim = await db
    .select({ v: sources.sefer, n: sql<number>`count(*)::int` })
    .from(sources)
    .where(and(eq(sources.userId, userId), ne(sources.sefer, "")))
    .groupBy(sources.sefer)
    .orderBy(desc(sql`count(*)`), desc(sql`max(${sources.createdAt})`))
    .limit(60);
  const types = await db
    .select({ v: sources.type, n: sql<number>`count(*)::int` })
    .from(sources)
    .where(and(eq(sources.userId, userId), ne(sources.type, "")))
    .groupBy(sources.type)
    .orderBy(desc(sql`count(*)`))
    .limit(30);
  return { sefarim: sefarim.map((r) => r.v), types: types.map((r) => r.v) };
}

export type SourceVocab = Awaited<ReturnType<typeof getSourceVocab>>;

/** Sefarim this user has used from HebrewBooks, most recent first. */
export async function getHbBooks(userId: string) {
  const db = await getDb();
  return db.select().from(hbBooks).where(eq(hbBooks.userId, userId)).orderBy(desc(hbBooks.updatedAt));
}
