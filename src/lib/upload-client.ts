"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { PreparedImage, UploadedImage } from "@/app/source-actions";

const BUCKET = "source-images";
const DISPLAY_MAX = 2200; // px on the long edge: sharp enough to read small print in a packet photo

export const isHeic = (f: File) => /image\/hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name);

/** iPhone photos are often HEIC, which most browsers can't show; convert them to JPEG for display. */
async function decodable(file: File): Promise<Blob> {
  if (!isHeic(file)) return file;
  const { heicTo } = await import("heic-to");
  return heicTo({ blob: file, type: "image/jpeg", quality: 0.92 });
}

let client: ReturnType<typeof createBrowserClient> | null = null;
function supabase() {
  if (!client) client = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  return client;
}

export type DisplayCopy = { blob: Blob; width: number; height: number; previewUrl: string };

/** Makes a lighter JPEG for on-screen reading. The original file is uploaded untouched alongside it. */
export async function makeDisplayCopy(file: File): Promise<DisplayCopy> {
  try {
    const bmp = await createImageBitmap(await decodable(file), { imageOrientation: "from-image" });
    const scale = Math.min(1, DISPLAY_MAX / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale);
    const h = Math.round(bmp.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const blob = await new Promise<Blob>((res, rej) =>
      canvas.toBlob((b) => (b ? res(b) : rej(new Error("encode failed"))), "image/jpeg", 0.85),
    );
    return { blob, width: w, height: h, previewUrl: URL.createObjectURL(blob) };
  } catch {
    throw new Error(`Couldn't read “${file.name}”. Try a JPEG or PNG photo.`);
  }
}

async function put(target: PreparedImage["original"], blob: Blob, contentType: string) {
  if (target.mode === "supabase") {
    const { error } = await supabase().storage.from(BUCKET).uploadToSignedUrl(target.path, target.token, blob, {
      contentType,
    });
    if (error) throw new Error(error.message);
    return;
  }
  const form = new FormData();
  form.append("path", target.path);
  form.append("file", blob);
  const res = await fetch("/api/uploads/local", { method: "POST", body: form });
  if (!res.ok) throw new Error("Upload failed.");
}

/** Uploads the untouched original and the display copy for one photo. */
export async function uploadPhoto(prepared: PreparedImage, file: File, copy: DisplayCopy): Promise<UploadedImage> {
  const originalType = file.type || (isHeic(file) ? "image/heic" : "application/octet-stream");
  await Promise.all([
    put(prepared.original, file, originalType),
    put(prepared.display, copy.blob, copy.blob.type || "image/jpeg"),
  ]);
  return {
    id: prepared.imageId,
    originalPath: prepared.original.path,
    displayPath: prepared.display.path,
    originalType,
    width: copy.width || null,
    height: copy.height || null,
  };
}

/** The file's type, filling in HEIC when the browser leaves it blank. */
export function fileType(f: File): string {
  return f.type || (isHeic(f) ? "image/heic" : "image/jpeg");
}
