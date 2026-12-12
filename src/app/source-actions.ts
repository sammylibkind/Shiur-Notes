"use server";

import { randomUUID } from "node:crypto";
import { and, asc, eq, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { RELATIONS, type Relation } from "@/lib/db/schema";
import { looksLikeGemara, typeKey } from "@/lib/sources-shared";
import { isValidAmud } from "@/lib/masechtos";
import { createUploadTarget, ownsPath, removeFiles, type UploadTarget } from "@/lib/storage";

const { shiurim, sources, sourceImages, connections, gemaraPassages, shiurSugyos } = schema;

const isUuid = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s);
const clip = (s: unknown, n: number) => String(s ?? "").trim().slice(0, n);

async function ownShiur(userId: string, shiurId: string) {
  if (!isUuid(shiurId)) return null;
  const db = await getDb();
  const [row] = await db
    .select()
    .from(shiurim)
    .where(and(eq(shiurim.id, shiurId), eq(shiurim.userId, userId)))
    .limit(1);
  return row ?? null;
}

async function ownSource(userId: string, sourceId: string) {
  if (!isUuid(sourceId)) return null;
  const db = await getDb();
  const [row] = await db
    .select()
    .from(sources)
    .where(and(eq(sources.id, sourceId), eq(sources.userId, userId)))
    .limit(1);
  return row ?? null;
}

/** A topic can be assigned only if it's on that day. */
async function topicOnDay(userId: string, shiurId: string, sugyaId: string | null | undefined) {
  if (!sugyaId) return null;
  if (!isUuid(sugyaId)) return undefined;
  const db = await getDb();
  const [link] = await db
    .select({ id: shiurSugyos.id })
    .from(shiurSugyos)
    .where(and(eq(shiurSugyos.shiurId, shiurId), eq(shiurSugyos.sugyaId, sugyaId), eq(shiurSugyos.userId, userId)))
    .limit(1);
  return link ? sugyaId : undefined;
}

function refresh(shiurId: string, sourceId?: string) {
  revalidatePath(`/shiur/${shiurId}`);
  if (sourceId) revalidatePath(`/shiur/${shiurId}/source/${sourceId}`);
  revalidatePath("/");
}

/* ───────────── Uploads ───────────── */

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
  "image/gif": "gif",
};

export type PreparedImage = {
  imageId: string;
  original: UploadTarget;
  display: UploadTarget;
};

/** Step 1 of an upload: reserve ids and get one-time upload targets for each photo. */
export async function prepareUploads(
  shiurId: string,
  files: { type: string }[],
): Promise<{ ok: true; images: PreparedImage[] } | { ok: false; error: string }> {
  const user = await requireUser();
  if (!(await ownShiur(user.id, shiurId))) return { ok: false, error: "Not found." };
  if (files.length === 0 || files.length > 40) return { ok: false, error: "Choose between 1 and 40 photos." };
  try {
    const images = await Promise.all(
      files.map(async (f) => {
        const imageId = randomUUID();
        const ext = EXT[f.type] ?? "jpg";
        const base = `${user.id}/${shiurId}/${imageId}`;
        const [original, display] = await Promise.all([
          createUploadTarget(`${base}-original.${ext}`),
          createUploadTarget(`${base}-display.jpg`),
        ]);
        return { imageId, original, display };
      }),
    );
    return { ok: true, images };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not prepare the upload." };
  }
}

export type UploadedImage = {
  id: string;
  originalPath: string;
  displayPath: string;
  originalType: string;
  width?: number | null;
  height?: number | null;
};

function validImages(userId: string, shiurId: string, images: UploadedImage[]) {
  return images.every(
    (i) =>
      isUuid(i.id) &&
      ownsPath(userId, i.originalPath) &&
      ownsPath(userId, i.displayPath) &&
      i.originalPath.startsWith(`${userId}/${shiurId}/${i.id}-`) &&
      i.displayPath.startsWith(`${userId}/${shiurId}/${i.id}-`),
  );
}

/* ───────────── Sources ───────────── */

export type NewSource = {
  type: string;
  sefer: string;
  dibburHamaschil: string;
  images: UploadedImage[];
  connect?: { toPassageId?: string; toSourceId?: string; relation: Relation } | null;
};

/** Step 3 of an upload: create the sources (and optional first connection) for uploaded photos. */
export async function createSources(
  shiurId: string,
  items: NewSource[],
  topicId?: string | null,
): Promise<{ ok: boolean; error?: string; ids?: string[] }> {
  const user = await requireUser();
  const shiur = await ownShiur(user.id, shiurId);
  if (!shiur) return { ok: false, error: "Not found." };
  const sugyaId = await topicOnDay(user.id, shiurId, topicId);
  if (sugyaId === undefined) return { ok: false, error: "That topic isn't on this day." };
  if (items.length === 0 || items.length > 40) return { ok: false, error: "Nothing to add." };
  for (const it of items) {
    if (typeof it.type !== "string" || it.type.length > 100) return { ok: false, error: "That type of source is too long." };
    if (!validImages(user.id, shiurId, it.images)) return { ok: false, error: "An upload didn't match this shiur." };
    if (it.connect && !RELATIONS.includes(it.connect.relation)) return { ok: false, error: "Unknown connection type." };
  }

  const db = await getDb();
  // Targets for initial connections must belong to this shiur.
  const passageIds = new Set(
    (
      await db
        .select({ id: gemaraPassages.id })
        .from(gemaraPassages)
        .where(and(eq(gemaraPassages.shiurId, shiurId), eq(gemaraPassages.userId, user.id)))
    ).map((r) => r.id),
  );
  const sourceIds = new Set(
    (
      await db
        .select({ id: sources.id })
        .from(sources)
        .where(and(eq(sources.shiurId, shiurId), eq(sources.userId, user.id)))
    ).map((r) => r.id),
  );

  const ids: string[] = [];
  await db.transaction(async (tx) => {
    // Positions count within each group of the same type (ראשון / ראשונים count as one group).
    const positions = new Map<string, number>();
    const existing = await tx
      .select({ type: sources.type, pos: sources.position })
      .from(sources)
      .where(eq(sources.shiurId, shiurId));
    for (const e of existing) positions.set(typeKey(e.type), Math.max(positions.get(typeKey(e.type)) ?? -1, e.pos));

    for (const it of items) {
      const key = typeKey(it.type);
      const pos = (positions.get(key) ?? -1) + 1;
      positions.set(key, pos);
      const onDaf = !looksLikeGemara(it.type);
      const [row] = await tx
        .insert(sources)
        .values({
          userId: user.id,
          shiurId,
          type: clip(it.type, 100),
          sugyaId,
          sefer: clip(it.sefer, 200),
          dibburHamaschil: clip(it.dibburHamaschil, 300),
          masechta: onDaf ? shiur.masechta : null,
          daf: onDaf ? shiur.daf : null,
          amud: onDaf ? shiur.amud : null,
          position: pos,
        })
        .returning({ id: sources.id });
      ids.push(row.id);
      if (it.images.length) {
        await tx.insert(sourceImages).values(
          it.images.map((img, i) => ({
            id: img.id,
            userId: user.id,
            sourceId: row.id,
            originalPath: img.originalPath,
            displayPath: img.displayPath,
            originalType: clip(img.originalType, 50) || "image/jpeg",
            width: img.width ?? null,
            height: img.height ?? null,
            position: i,
          })),
        );
      }
      const c = it.connect;
      const toPassageId = c?.toPassageId && passageIds.has(c.toPassageId) ? c.toPassageId : null;
      const toSourceId = !toPassageId && c?.toSourceId && sourceIds.has(c.toSourceId) ? c.toSourceId : null;
      if (c && (toPassageId || toSourceId)) {
        await tx.insert(connections).values({
          userId: user.id,
          shiurId,
          fromSourceId: row.id,
          toPassageId,
          toSourceId,
          relation: c.relation,
        });
      }
    }
  });
  refresh(shiurId);
  return { ok: true, ids };
}

export async function addSourceImages(sourceId: string, images: UploadedImage[]): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  const src = await ownSource(user.id, sourceId);
  if (!src) return { ok: false, error: "Not found." };
  if (!validImages(user.id, src.shiurId, images)) return { ok: false, error: "Invalid upload." };
  const db = await getDb();
  const [{ value }] = await db
    .select({ value: max(sourceImages.position) })
    .from(sourceImages)
    .where(eq(sourceImages.sourceId, sourceId));
  await db.insert(sourceImages).values(
    images.map((img, i) => ({
      id: img.id,
      userId: user.id,
      sourceId,
      originalPath: img.originalPath,
      displayPath: img.displayPath,
      originalType: clip(img.originalType, 50) || "image/jpeg",
      width: img.width ?? null,
      height: img.height ?? null,
      position: (value ?? -1) + 1 + i,
    })),
  );
  refresh(src.shiurId, sourceId);
  return { ok: true };
}

export async function deleteSourceImage(imageId: string): Promise<{ ok: boolean }> {
  const user = await requireUser();
  if (!isUuid(imageId)) return { ok: false };
  const db = await getDb();
  const [img] = await db
    .delete(sourceImages)
    .where(and(eq(sourceImages.id, imageId), eq(sourceImages.userId, user.id)))
    .returning();
  if (!img) return { ok: false };
  await removeFiles([img.originalPath, img.displayPath]).catch(() => {});
  const src = await ownSource(user.id, img.sourceId);
  if (src) refresh(src.shiurId, src.id);
  return { ok: true };
}

export async function updateSource(
  id: string,
  patch: {
    type?: string;
    sefer?: string;
    dibburHamaschil?: string;
    reference?: string;
    location?: { masechta: string; daf: number; amud: string } | null;
    topicId?: string | null;
  },
): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  const src = await ownSource(user.id, id);
  if (!src) return { ok: false, error: "Not found." };
  const set: Partial<typeof sources.$inferInsert> = { updatedAt: new Date() };
  if (patch.topicId !== undefined) {
    const sugyaId = await topicOnDay(user.id, src.shiurId, patch.topicId);
    if (sugyaId === undefined) return { ok: false, error: "That topic isn't on this day." };
    set.sugyaId = sugyaId;
  }
  if (patch.type !== undefined) {
    const type = clip(patch.type, 100);
    if (typeKey(type) !== typeKey(src.type)) {
      // Moving to another group: place it at the end of that group.
      const db = await getDb();
      const all = await db
        .select({ type: sources.type, pos: sources.position })
        .from(sources)
        .where(eq(sources.shiurId, src.shiurId));
      const end = all.filter((x) => typeKey(x.type) === typeKey(type)).reduce((m, x) => Math.max(m, x.pos), -1);
      set.position = end + 1;
    }
    set.type = type;
  }
  if (patch.sefer !== undefined) set.sefer = clip(patch.sefer, 200);
  if (patch.dibburHamaschil !== undefined) set.dibburHamaschil = clip(patch.dibburHamaschil, 300);
  if (patch.reference !== undefined) set.reference = clip(patch.reference, 200);
  if (patch.location !== undefined) {
    if (patch.location === null) Object.assign(set, { masechta: null, daf: null, amud: null });
    else {
      const { masechta, daf, amud } = patch.location;
      if (!isValidAmud(masechta, daf, amud)) return { ok: false, error: "That daf isn't in this masechta." };
      Object.assign(set, { masechta, daf, amud });
    }
  }
  const db = await getDb();
  await db.update(sources).set(set).where(eq(sources.id, id));
  refresh(src.shiurId, id);
  return { ok: true };
}

export async function saveSourceNotes(id: string, notes: string): Promise<{ ok: boolean; savedAt?: string }> {
  const user = await requireUser();
  if (!isUuid(id) || notes.length > 200_000) return { ok: false };
  const db = await getDb();
  const now = new Date();
  const res = await db
    .update(sources)
    .set({ notes, updatedAt: now })
    .where(and(eq(sources.id, id), eq(sources.userId, user.id)))
    .returning({ id: sources.id });
  return res.length ? { ok: true, savedAt: now.toISOString() } : { ok: false };
}

/** Move a source up or down within its type group on the day. */
export async function moveSource(id: string, dir: -1 | 1): Promise<{ ok: boolean }> {
  const user = await requireUser();
  const src = await ownSource(user.id, id);
  if (!src) return { ok: false };
  const db = await getDb();
  const group = (
    await db
      .select({ id: sources.id, position: sources.position, type: sources.type })
      .from(sources)
      .where(and(eq(sources.shiurId, src.shiurId), eq(sources.userId, user.id)))
      .orderBy(asc(sources.position), asc(sources.createdAt))
  ).filter((g) => typeKey(g.type) === typeKey(src.type));
  const i = group.findIndex((g) => g.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= group.length) return { ok: false };
  [group[i], group[j]] = [group[j], group[i]];
  await db.transaction(async (tx) => {
    for (let k = 0; k < group.length; k++) {
      await tx.update(sources).set({ position: k }).where(eq(sources.id, group[k].id));
    }
  });
  refresh(src.shiurId);
  return { ok: true };
}

export async function deleteSource(id: string, goBack = false) {
  const user = await requireUser();
  const src = await ownSource(user.id, id);
  if (!src) return { ok: false };
  const db = await getDb();
  const imgs = await db.select().from(sourceImages).where(eq(sourceImages.sourceId, id));
  await db.delete(sources).where(eq(sources.id, id));
  await removeFiles(imgs.flatMap((i) => [i.originalPath, i.displayPath])).catch(() => {});
  refresh(src.shiurId);
  if (goBack) redirect(`/shiur/${src.shiurId}`);
  return { ok: true };
}

/* ───────────── Connections ───────────── */

export async function addConnection(input: {
  fromSourceId: string;
  toPassageId?: string;
  toSourceId?: string;
  relation: Relation;
  note?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  const from = await ownSource(user.id, input.fromSourceId);
  if (!from) return { ok: false, error: "Not found." };
  if (!RELATIONS.includes(input.relation)) return { ok: false, error: "Choose how they're connected." };
  if (Boolean(input.toPassageId) === Boolean(input.toSourceId)) return { ok: false, error: "Choose what it connects to." };
  const db = await getDb();

  if (input.toPassageId) {
    if (!isUuid(input.toPassageId)) return { ok: false, error: "Not found." };
    const [p] = await db
      .select({ id: gemaraPassages.id })
      .from(gemaraPassages)
      .where(
        and(
          eq(gemaraPassages.id, input.toPassageId),
          eq(gemaraPassages.userId, user.id),
          eq(gemaraPassages.shiurId, from.shiurId),
        ),
      )
      .limit(1);
    if (!p) return { ok: false, error: "That passage isn't part of this shiur." };
  } else {
    if (input.toSourceId === from.id) return { ok: false, error: "A source can't connect to itself." };
    const to = await ownSource(user.id, input.toSourceId!);
    if (!to || to.shiurId !== from.shiurId) return { ok: false, error: "That source isn't part of this shiur." };
  }

  const dup = await db
    .select({ id: connections.id })
    .from(connections)
    .where(
      and(
        eq(connections.fromSourceId, from.id),
        eq(connections.relation, input.relation),
        input.toPassageId
          ? eq(connections.toPassageId, input.toPassageId)
          : eq(connections.toSourceId, input.toSourceId!),
      ),
    )
    .limit(1);
  if (dup.length) return { ok: false, error: "That connection already exists." };

  await db.insert(connections).values({
    userId: user.id,
    shiurId: from.shiurId,
    fromSourceId: from.id,
    toPassageId: input.toPassageId ?? null,
    toSourceId: input.toSourceId ?? null,
    relation: input.relation,
    note: clip(input.note, 500),
  });
  refresh(from.shiurId, from.id);
  if (input.toSourceId) revalidatePath(`/shiur/${from.shiurId}/source/${input.toSourceId}`);
  return { ok: true };
}

export async function updateConnection(
  id: string,
  patch: { relation?: Relation; note?: string },
): Promise<{ ok: boolean }> {
  const user = await requireUser();
  if (!isUuid(id)) return { ok: false };
  if (patch.relation && !RELATIONS.includes(patch.relation)) return { ok: false };
  const db = await getDb();
  const [c] = await db
    .update(connections)
    .set({
      ...(patch.relation ? { relation: patch.relation } : {}),
      ...(patch.note !== undefined ? { note: clip(patch.note, 500) } : {}),
    })
    .where(and(eq(connections.id, id), eq(connections.userId, user.id)))
    .returning();
  if (c) refresh(c.shiurId, c.fromSourceId);
  return { ok: Boolean(c) };
}

export async function deleteConnection(id: string): Promise<{ ok: boolean }> {
  const user = await requireUser();
  if (!isUuid(id)) return { ok: false };
  const db = await getDb();
  const [c] = await db
    .delete(connections)
    .where(and(eq(connections.id, id), eq(connections.userId, user.id)))
    .returning();
  if (c) {
    refresh(c.shiurId, c.fromSourceId);
    if (c.toSourceId) revalidatePath(`/shiur/${c.shiurId}/source/${c.toSourceId}`);
  }
  return { ok: Boolean(c) };
}
