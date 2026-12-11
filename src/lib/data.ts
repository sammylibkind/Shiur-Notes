import "server-only";
import { and, asc, desc, eq, gt, inArray, lt, or, sql } from "drizzle-orm";
import { getDb, schema } from "./db";

const { shiurim, gemaraPassages, sugyos, sources, sourceImages, connections } = schema;

export async function listShiurim(userId: string) {
  const db = await getDb();
  const rows = await db
    .select({
      id: shiurim.id,
      date: shiurim.date,
      masechta: shiurim.masechta,
      daf: shiurim.daf,
      amud: shiurim.amud,
      topic: shiurim.topic,
      sugyaTitle: sugyos.title,
      passageCount: sql<number>`(select count(*)::int from ${gemaraPassages} where ${gemaraPassages.shiurId} = ${shiurim.id})`,
      sourceCount: sql<number>`(select count(*)::int from ${sources} where ${sources.shiurId} = ${shiurim.id})`,
      primaryText: sql<string | null>`(select ${gemaraPassages.textSnapshot} from ${gemaraPassages} where ${gemaraPassages.shiurId} = ${shiurim.id} order by ${gemaraPassages.isPrimary} desc, ${gemaraPassages.position} asc limit 1)`,
    })
    .from(shiurim)
    .leftJoin(sugyos, eq(sugyos.id, shiurim.sugyaId))
    .where(eq(shiurim.userId, userId))
    .orderBy(desc(shiurim.date), desc(shiurim.createdAt));
  return rows;
}

export type ShiurListItem = Awaited<ReturnType<typeof listShiurim>>[number];

export async function getShiur(userId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await getDb();
  const rows = await db
    .select({ shiur: shiurim, sugyaTitle: sugyos.title })
    .from(shiurim)
    .leftJoin(sugyos, eq(sugyos.id, shiurim.sugyaId))
    .where(and(eq(shiurim.userId, userId), eq(shiurim.id, id)))
    .limit(1);
  if (!rows[0]) return null;
  const passages = await db
    .select()
    .from(gemaraPassages)
    .where(and(eq(gemaraPassages.userId, userId), eq(gemaraPassages.shiurId, id)))
    .orderBy(desc(gemaraPassages.isPrimary), asc(gemaraPassages.position), asc(gemaraPassages.createdAt));
  const { sourceList, conns } = await loadSources(userId, id);
  return { ...rows[0].shiur, sugyaTitle: rows[0].sugyaTitle, passages, sources: sourceList, connections: conns };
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
        .select({ id: sourceImages.id, sourceId: sourceImages.sourceId, width: sourceImages.width, height: sourceImages.height, position: sourceImages.position })
        .from(sourceImages)
        .where(and(eq(sourceImages.userId, userId), inArray(sourceImages.sourceId, srcs.map((s) => s.id))))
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
  const prev = await db
    .select({ id: shiurim.id, date: shiurim.date, masechta: shiurim.masechta, daf: shiurim.daf, amud: shiurim.amud })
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
    .select({ id: shiurim.id, date: shiurim.date, masechta: shiurim.masechta, daf: shiurim.daf, amud: shiurim.amud })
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
