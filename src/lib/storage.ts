import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { createSupabaseServerClient, supabaseConfigured } from "./supabase/server";

/**
 * Packet photos live in a private Supabase Storage bucket, inside a folder
 * named with the user's id (enforced by storage policies). The browser uploads
 * directly to Supabase with a one-time signed URL, so full-resolution originals
 * never pass through the app server. In local development (no Supabase) files
 * are written under .data/uploads instead.
 */
export const BUCKET = "source-images";
const LOCAL_ROOT = path.join(process.cwd(), ".data", "uploads");

export type UploadTarget =
  | { mode: "supabase"; path: string; token: string }
  | { mode: "local"; path: string };

export function ownsPath(userId: string, p: string): boolean {
  return p.startsWith(`${userId}/`) && !p.includes("..") && /^[0-9a-f-]+\/[0-9a-f-]+\/[\w.-]+$/i.test(p);
}

export async function createUploadTarget(p: string): Promise<UploadTarget> {
  if (!supabaseConfigured()) return { mode: "local", path: p };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUploadUrl(p);
  if (error || !data) throw new Error(`Storage is not ready: ${error?.message ?? "unknown error"}`);
  return { mode: "supabase", path: data.path, token: data.token };
}

export async function writeLocal(p: string, bytes: Buffer) {
  const full = path.join(LOCAL_ROOT, p);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, bytes);
}

export async function readLocal(p: string): Promise<Buffer | null> {
  try {
    return await fs.readFile(path.join(LOCAL_ROOT, p));
  } catch {
    return null;
  }
}

/** Short-lived link to a private photo (Supabase), or null in local mode. */
export async function signedUrl(p: string, seconds = 3600): Promise<string | null> {
  if (!supabaseConfigured()) return null;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(p, seconds);
  return data?.signedUrl ?? null;
}

export async function removeFiles(paths: string[]) {
  if (paths.length === 0) return;
  if (!supabaseConfigured()) {
    await Promise.all(paths.map((p) => fs.rm(path.join(LOCAL_ROOT, p), { force: true })));
    return;
  }
  const supabase = await createSupabaseServerClient();
  await supabase.storage.from(BUCKET).remove(paths);
}
