"use server";

import { and, eq, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { isValidAmud } from "@/lib/masechtos";
import { snapshotOf, splitWords } from "@/lib/gemara-shared";
import { getAmudText } from "@/lib/sefaria";

const { shiurim, gemaraPassages, sugyos } = schema;

function isUuid(s: string) {
  return /^[0-9a-f-]{36}$/i.test(s);
}

async function findOrCreateSugya(userId: string, masechta: string, title: string) {
  const clean = title.trim().slice(0, 200);
  if (!clean) return null;
  const db = await getDb();
  const existing = await db
    .select({ id: sugyos.id })
    .from(sugyos)
    .where(and(eq(sugyos.userId, userId), eq(sugyos.masechta, masechta), eq(sugyos.title, clean)))
    .limit(1);
  if (existing[0]) return existing[0].id;
  const [row] = await db.insert(sugyos).values({ userId, masechta, title: clean }).returning({ id: sugyos.id });
  return row.id;
}

export type FormState = { error?: string };

export async function createShiur(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const date = String(form.get("date") ?? "");
  const masechta = String(form.get("masechta") ?? "");
  const daf = Number(form.get("daf"));
  const amud = String(form.get("amud") ?? "a");
  const topic = String(form.get("topic") ?? "").trim().slice(0, 300);
  const sugya = String(form.get("sugya") ?? "");

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Choose a date." };
  if (!isValidAmud(masechta, daf, amud)) return { error: "That daf and amud aren't in this masechta." };

  const db = await getDb();
  const sugyaId = await findOrCreateSugya(user.id, masechta, sugya);
  const [row] = await db
    .insert(shiurim)
    .values({ userId: user.id, date, masechta, daf, amud, topic, sugyaId })
    .returning({ id: shiurim.id });
  revalidatePath("/");
  redirect(`/shiur/${row.id}`);
}

export async function updateShiurDetails(
  id: string,
  input: { date?: string; topic?: string; sugya?: string },
): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  if (!isUuid(id)) return { ok: false, error: "Not found." };
  const db = await getDb();
  const [current] = await db
    .select()
    .from(shiurim)
    .where(and(eq(shiurim.id, id), eq(shiurim.userId, user.id)))
    .limit(1);
  if (!current) return { ok: false, error: "Not found." };
  const patch: Partial<typeof shiurim.$inferInsert> = { updatedAt: new Date() };
  if (input.date !== undefined) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return { ok: false, error: "Invalid date." };
    patch.date = input.date;
  }
  if (input.topic !== undefined) patch.topic = input.topic.trim().slice(0, 300);
  if (input.sugya !== undefined) patch.sugyaId = await findOrCreateSugya(user.id, current.masechta, input.sugya);
  await db.update(shiurim).set(patch).where(and(eq(shiurim.id, id), eq(shiurim.userId, user.id)));
  revalidatePath(`/shiur/${id}`);
  revalidatePath("/");
  return { ok: true };
}

export async function saveShiurNotes(id: string, notes: string): Promise<{ ok: boolean; savedAt?: string }> {
  const user = await requireUser();
  if (!isUuid(id) || notes.length > 200_000) return { ok: false };
  const db = await getDb();
  const now = new Date();
  const res = await db
    .update(shiurim)
    .set({ notes, updatedAt: now })
    .where(and(eq(shiurim.id, id), eq(shiurim.userId, user.id)))
    .returning({ id: shiurim.id });
  return res.length ? { ok: true, savedAt: now.toISOString() } : { ok: false };
}

export async function deleteShiur(id: string) {
  const user = await requireUser();
  if (!isUuid(id)) return;
  const db = await getDb();
  await db.delete(shiurim).where(and(eq(shiurim.id, id), eq(shiurim.userId, user.id)));
  revalidatePath("/");
  redirect("/");
}

export type PassageInput = {
  shiurId: string;
  masechta: string;
  daf: number;
  amud: string;
  versionTitle: string;
  startSegment: number;
  startWord: number;
  endSegment: number;
  endWord: number;
  label?: string;
  isPrimary?: boolean;
};

export async function savePassage(input: PassageInput): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  if (!isUuid(input.shiurId)) return { ok: false, error: "Not found." };
  const db = await getDb();
  const [shiur] = await db
    .select({ id: shiurim.id })
    .from(shiurim)
    .where(and(eq(shiurim.id, input.shiurId), eq(shiurim.userId, user.id)))
    .limit(1);
  if (!shiur) return { ok: false, error: "Not found." };

  // Rebuild the snapshot on the server from the cached text rather than trusting the client.
  const text = await getAmudText(input.masechta, input.daf, input.amud, input.versionTitle);
  let s = { seg: input.startSegment, word: input.startWord };
  let e = { seg: input.endSegment, word: input.endWord };
  if (e.seg < s.seg || (e.seg === s.seg && e.word < s.word)) [s, e] = [e, s];
  const words = text.segments.map(splitWords);
  if (!words[s.seg]?.[s.word] || !words[e.seg]?.[e.word]) return { ok: false, error: "That selection is out of range." };

  const ref = `${input.masechta} ${input.daf}${input.amud}:${s.seg + 1}${e.seg !== s.seg ? `-${e.seg + 1}` : ""}`;

  const [{ value: maxPos }] = await db
    .select({ value: max(gemaraPassages.position) })
    .from(gemaraPassages)
    .where(eq(gemaraPassages.shiurId, input.shiurId));

  // If this is the first passage for the day, it becomes the main passage automatically.
  const isFirst = maxPos === null;
  const makePrimary = Boolean(input.isPrimary) || isFirst;

  await db.transaction(async (tx) => {
    if (makePrimary) {
      await tx
        .update(gemaraPassages)
        .set({ isPrimary: false })
        .where(and(eq(gemaraPassages.shiurId, input.shiurId), eq(gemaraPassages.userId, user.id)));
    }
    await tx.insert(gemaraPassages).values({
      userId: user.id,
      shiurId: input.shiurId,
      masechta: input.masechta,
      daf: input.daf,
      amud: input.amud,
      versionTitle: text.versionTitle,
      startSegment: s.seg,
      startWord: s.word,
      endSegment: e.seg,
      endWord: e.word,
      sefariaRef: ref,
      textSnapshot: snapshotOf(words, s, e),
      label: (input.label ?? "").trim().slice(0, 200),
      isPrimary: makePrimary,
      position: (maxPos ?? -1) + 1,
    });
  });
  revalidatePath(`/shiur/${input.shiurId}`);
  revalidatePath("/");
  return { ok: true };
}

export async function updatePassage(
  id: string,
  input: { label?: string; isPrimary?: boolean },
): Promise<{ ok: boolean }> {
  const user = await requireUser();
  if (!isUuid(id)) return { ok: false };
  const db = await getDb();
  const [p] = await db
    .select()
    .from(gemaraPassages)
    .where(and(eq(gemaraPassages.id, id), eq(gemaraPassages.userId, user.id)))
    .limit(1);
  if (!p) return { ok: false };
  await db.transaction(async (tx) => {
    if (input.isPrimary) {
      await tx
        .update(gemaraPassages)
        .set({ isPrimary: false })
        .where(and(eq(gemaraPassages.shiurId, p.shiurId), eq(gemaraPassages.userId, user.id)));
    }
    await tx
      .update(gemaraPassages)
      .set({
        ...(input.label !== undefined ? { label: input.label.trim().slice(0, 200) } : {}),
        ...(input.isPrimary !== undefined ? { isPrimary: input.isPrimary } : {}),
        updatedAt: new Date(),
      })
      .where(eq(gemaraPassages.id, id));
  });
  revalidatePath(`/shiur/${p.shiurId}`);
  return { ok: true };
}

export async function deletePassage(id: string): Promise<{ ok: boolean }> {
  const user = await requireUser();
  if (!isUuid(id)) return { ok: false };
  const db = await getDb();
  const [p] = await db
    .delete(gemaraPassages)
    .where(and(eq(gemaraPassages.id, id), eq(gemaraPassages.userId, user.id)))
    .returning({ shiurId: gemaraPassages.shiurId, wasPrimary: gemaraPassages.isPrimary });
  if (p?.wasPrimary) {
    // Promote the next passage so the day always has a main passage when it has any.
    const [next] = await db
      .select({ id: gemaraPassages.id })
      .from(gemaraPassages)
      .where(eq(gemaraPassages.shiurId, p.shiurId))
      .orderBy(gemaraPassages.position)
      .limit(1);
    if (next) await db.update(gemaraPassages).set({ isPrimary: true }).where(eq(gemaraPassages.id, next.id));
  }
  if (p) revalidatePath(`/shiur/${p.shiurId}`);
  revalidatePath("/");
  return { ok: true };
}
