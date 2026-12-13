import { and, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { readLocal, signedUrl } from "@/lib/storage";

/**
 * GET /api/images/<imageId>?size=display|original
 * Checks that the photo belongs to the signed-in user, then redirects to a
 * short-lived private link (Supabase) or streams the file (local dev).
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Sign in required.", { status: 401 });
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("Not found.", { status: 404 });

  const db = await getDb();
  const [img] = await db
    .select()
    .from(schema.sourceImages)
    .where(and(eq(schema.sourceImages.id, id), eq(schema.sourceImages.userId, user.id)))
    .limit(1);
  if (!img) return new NextResponse("Not found.", { status: 404 });

  const original = req.nextUrl.searchParams.get("size") === "original";
  const p = original ? img.originalPath : img.displayPath;
  if (!p) return new NextResponse("Not found.", { status: 404 }); // a HebrewBooks page, not a stored photo

  const url = await signedUrl(p);
  if (url) {
    return NextResponse.redirect(url, {
      status: 302,
      headers: { "Cache-Control": "private, max-age=3000" },
    });
  }
  const bytes = await readLocal(p);
  if (!bytes) return new NextResponse("Not found.", { status: 404 });
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": original ? img.originalType : "image/jpeg",
      "Cache-Control": "private, max-age=86400",
    },
  });
}
