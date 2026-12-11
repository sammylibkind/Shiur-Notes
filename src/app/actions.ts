"use server";

import { and, eq, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { COMMENTARIES, splitWords as split } from "@/lib/gemara-shared";
import { isValidAmud } from "@/lib/masechtos";
import { snapshotOf, splitWords } from "@/lib/gemara-shared";
import { getAmudText, getCommentary } from "@/lib/sefaria";
import { TEXT_KINDS, type TextKind } from "@/lib/db/schema";

const { shiurim, gemaraPassages, sugyos, shiurSugyos } = schema;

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

/** An optional end daf must be after the start, in the same masechta. */
function checkRange(
  masechta: string,
  daf: number,
  amud: string,
  endDaf: number | null,
  endAmud: string,
): { endDaf: number | null; endAmud: string | null } | { error: string } {
  if (endDaf === null) return { endDaf: null, endAmud: null };
  if (!isValidAmud(masechta, endDaf, endAmud)) return { error: "The end daf isn't in this masechta." };
  const a = daf * 2 + (amud === "b" ? 1 : 0);
  const b = endDaf * 2 + (endAmud === "b" ? 1 : 0);
  if (b < a) return { error: "The end daf comes before the start." };
  if (b === a) return { endDaf: null, endAmud: null };
  return { endDaf, endAmud };
}

export async function createShiur(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const date = String(form.get("date") ?? "");
  const masechta = String(form.get("masechta") ?? "");
  const daf = Number(form.get("daf"));
  const amud = String(form.get("amud") ?? "a");
  const topic = String(form.get("topic") ?? "").trim().slice(0, 300);
  const sugya = String(form.get("sugya") ?? "");
  const endDafRaw = String(form.get("endDaf") ?? "").trim();
  const endAmud = String(form.get("endAmud") ?? "a");

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Choose a date." };
  if (!isValidAmud(masechta, daf, amud)) return { error: "That daf and amud aren't in this masechta." };
  const range = checkRange(masechta, daf, amud, endDafRaw ? Number(endDafRaw) : null, endAmud);
  if ("error" in range) return { error: range.error };

  const db = await getDb();
  const [row] = await db
    .insert(shiurim)
    .values({ userId: user.id, date, masechta, daf, amud, topic, endDaf: range.endDaf, endAmud: range.endAmud })
    .returning({ id: shiurim.id });
  const sugyaId = await findOrCreateSugya(user.id, masechta, sugya);
  if (sugyaId) await db.insert(shiurSugyos).values({ userId: user.id, shiurId: row.id, sugyaId, position: 0 });
  revalidatePath("/");
  redirect(`/shiur/${row.id}`);
}

export async function updateShiurDetails(
  id: string,
  input: { date?: string; topic?: string; endDaf?: number | null; endAmud?: string },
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
  if (input.endDaf !== undefined) {
    const range = checkRange(current.masechta, current.daf, current.amud, input.endDaf, input.endAmud ?? "a");
    if ("error" in range) return { ok: false, error: range.error };
    patch.endDaf = range.endDaf;
    patch.endAmud = range.endAmud;
  }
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
  sugyaId?: string | null;
  textKind?: TextKind;
  commentIndex?: number | null;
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

  const kind: TextKind = input.textKind && TEXT_KINDS.includes(input.textKind) ? input.textKind : "gemara";
  const sugyaId = input.sugyaId && isUuid(input.sugyaId) ? input.sugyaId : null;
  if (sugyaId) {
    const [link] = await db
      .select({ id: shiurSugyos.id })
      .from(shiurSugyos)
      .where(and(eq(shiurSugyos.shiurId, input.shiurId), eq(shiurSugyos.sugyaId, sugyaId), eq(shiurSugyos.userId, user.id)))
      .limit(1);
    if (!link) return { ok: false, error: "That sugya isn't on this day." };
  }

  // Rebuild the snapshot on the server from the cached text rather than trusting the client.
  let s = { seg: input.startSegment, word: input.startWord };
  let e = { seg: input.endSegment, word: input.endWord };
  if (e.seg < s.seg || (e.seg === s.seg && e.word < s.word)) [s, e] = [e, s];
  let words: string[][];
  let versionTitle: string;
  let ref: string;
  let commentIndex: number | null = null;
  if (kind === "gemara") {
    const text = await getAmudText(input.masechta, input.daf, input.amud, input.versionTitle);
    words = text.segments.map(splitWords);
    versionTitle = text.versionTitle;
    ref = `${input.masechta} ${input.daf}${input.amud}:${s.seg + 1}${e.seg !== s.seg ? `-${e.seg + 1}` : ""}`;
  } else {
    // A highlight in Rashi/Tosafos stays inside one comment.
    const c = await getCommentary(kind, input.masechta, input.daf, input.amud);
    commentIndex = Number(input.commentIndex);
    const entry = c.lines[s.seg]?.[commentIndex];
    if (s.seg !== e.seg || !entry) return { ok: false, error: "Select words within a single comment." };
    words = [];
    words[s.seg] = split(entry.text);
    versionTitle = c.versionTitle;
    ref = `${COMMENTARIES[kind].sefaria} on ${input.masechta} ${input.daf}${input.amud}:${s.seg + 1}:${commentIndex + 1}`;
  }
  if (!words[s.seg]?.[s.word] || !words[e.seg]?.[e.word]) return { ok: false, error: "That selection is out of range." };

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
      versionTitle,
      sugyaId,
      textKind: kind,
      commentIndex,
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
  input: { label?: string; isPrimary?: boolean; sugyaId?: string | null },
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
  let okSugya = false;
  if (input.sugyaId) {
    const [link] = await db
      .select({ id: shiurSugyos.id })
      .from(shiurSugyos)
      .where(and(eq(shiurSugyos.shiurId, p.shiurId), eq(shiurSugyos.sugyaId, input.sugyaId), eq(shiurSugyos.userId, user.id)))
      .limit(1);
    okSugya = Boolean(link);
  }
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
        ...(input.sugyaId !== undefined && (input.sugyaId === null || okSugya) ? { sugyaId: input.sugyaId } : {}),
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

/* ───────────── Sugyos on a day ───────────── */

/** Adds a sugya to the day: an existing one of this masechta with the same title is continued. */
export async function addSugyaToDay(shiurId: string, title: string): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  if (!isUuid(shiurId)) return { ok: false, error: "Not found." };
  const db = await getDb();
  const [shiur] = await db
    .select()
    .from(shiurim)
    .where(and(eq(shiurim.id, shiurId), eq(shiurim.userId, user.id)))
    .limit(1);
  if (!shiur) return { ok: false, error: "Not found." };
  const sugyaId = await findOrCreateSugya(user.id, shiur.masechta, title);
  if (!sugyaId) return { ok: false, error: "Give the sugya a name." };
  const [{ value }] = await db
    .select({ value: max(shiurSugyos.position) })
    .from(shiurSugyos)
    .where(eq(shiurSugyos.shiurId, shiurId));
  await db
    .insert(shiurSugyos)
    .values({ userId: user.id, shiurId, sugyaId, position: (value ?? -1) + 1 })
    .onConflictDoNothing();
  revalidatePath(`/shiur/${shiurId}`);
  revalidatePath("/");
  return { ok: true };
}

/** Renames a sugya everywhere it appears (it's the same sugya on every day). */
export async function renameSugya(sugyaId: string, title: string): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  const clean = title.trim().slice(0, 200);
  if (!isUuid(sugyaId) || !clean) return { ok: false, error: "Give the sugya a name." };
  const db = await getDb();
  await db
    .update(sugyos)
    .set({ title: clean, updatedAt: new Date() })
    .where(and(eq(sugyos.id, sugyaId), eq(sugyos.userId, user.id)));
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Takes a sugya off this day. Its passages stay on the day, just not grouped under it. */
export async function removeSugyaFromDay(linkId: string): Promise<{ ok: boolean }> {
  const user = await requireUser();
  if (!isUuid(linkId)) return { ok: false };
  const db = await getDb();
  const [link] = await db
    .delete(shiurSugyos)
    .where(and(eq(shiurSugyos.id, linkId), eq(shiurSugyos.userId, user.id)))
    .returning();
  if (!link) return { ok: false };
  await db
    .update(gemaraPassages)
    .set({ sugyaId: null })
    .where(and(eq(gemaraPassages.shiurId, link.shiurId), eq(gemaraPassages.sugyaId, link.sugyaId)));
  revalidatePath(`/shiur/${link.shiurId}`);
  revalidatePath("/");
  return { ok: true };
}

export async function moveSugyaInDay(linkId: string, dir: -1 | 1): Promise<{ ok: boolean }> {
  const user = await requireUser();
  if (!isUuid(linkId)) return { ok: false };
  const db = await getDb();
  const [link] = await db
    .select()
    .from(shiurSugyos)
    .where(and(eq(shiurSugyos.id, linkId), eq(shiurSugyos.userId, user.id)))
    .limit(1);
  if (!link) return { ok: false };
  const all = await db
    .select({ id: shiurSugyos.id })
    .from(shiurSugyos)
    .where(eq(shiurSugyos.shiurId, link.shiurId))
    .orderBy(shiurSugyos.position, shiurSugyos.createdAt);
  const i = all.findIndex((x) => x.id === linkId);
  const j = i + dir;
  if (j < 0 || j >= all.length) return { ok: false };
  [all[i], all[j]] = [all[j], all[i]];
  await db.transaction(async (tx) => {
    for (let k = 0; k < all.length; k++) await tx.update(shiurSugyos).set({ position: k }).where(eq(shiurSugyos.id, all[k].id));
  });
  revalidatePath(`/shiur/${link.shiurId}`);
  return { ok: true };
}

/** Notes for one topic on one day. */
export async function saveTopicNotes(linkId: string, notes: string): Promise<{ ok: boolean; savedAt?: string }> {
  const user = await requireUser();
  if (!isUuid(linkId) || notes.length > 200_000) return { ok: false };
  const db = await getDb();
  const res = await db
    .update(shiurSugyos)
    .set({ notes })
    .where(and(eq(shiurSugyos.id, linkId), eq(shiurSugyos.userId, user.id)))
    .returning({ id: shiurSugyos.id });
  return res.length ? { ok: true, savedAt: new Date().toISOString() } : { ok: false };
}
