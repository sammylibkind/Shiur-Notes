import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ownsPath, writeLocal } from "@/lib/storage";
import { supabaseConfigured } from "@/lib/supabase/server";

/** Local development only: receives a photo when Supabase Storage isn't configured. */
export async function POST(req: NextRequest) {
  if (supabaseConfigured()) return NextResponse.json({ error: "Not available." }, { status: 404 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const form = await req.formData();
  const p = String(form.get("path") ?? "");
  const file = form.get("file");
  if (!ownsPath(user.id, p) || !(file instanceof Blob)) {
    return NextResponse.json({ error: "Invalid upload." }, { status: 400 });
  }
  await writeLocal(p, Buffer.from(await file.arrayBuffer()));
  return NextResponse.json({ ok: true });
}
