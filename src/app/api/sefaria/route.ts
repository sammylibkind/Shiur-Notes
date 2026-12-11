import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getAmudText, getCommentary, SefariaError } from "@/lib/sefaria";

/**
 * GET /api/sefaria?m=Berakhot&d=2&a=a&v=<versionTitle>   — Gemara for one amud
 * GET /api/sefaria?m=Berakhot&d=2&a=a&k=rashi|tosafot    — Rashi or Tosafos for one amud
 */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const p = req.nextUrl.searchParams;
  try {
    const k = p.get("k");
    if (k === "rashi" || k === "tosafot") {
      return NextResponse.json(await getCommentary(k, p.get("m") ?? "", Number(p.get("d")), p.get("a") ?? ""));
    }
    const text = await getAmudText(p.get("m") ?? "", Number(p.get("d")), p.get("a") ?? "", p.get("v") ?? undefined);
    return NextResponse.json(text);
  } catch (err) {
    const message = err instanceof SefariaError ? err.message : "Something went wrong loading the text.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
