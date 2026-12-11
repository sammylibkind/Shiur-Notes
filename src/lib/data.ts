import "server-only";
import { and, asc, desc, eq, gt, lt, or, sql } from "drizzle-orm";
import { getDb, schema } from "./db";

const { shiurim, gemaraPassages, sugyos } = schema;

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
  return { ...rows[0].shiur, sugyaTitle: rows[0].sugyaTitle, passages };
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
