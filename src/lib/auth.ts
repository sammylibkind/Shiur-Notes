import "server-only";
import { redirect } from "next/navigation";
import { createSupabaseServerClient, supabaseConfigured } from "./supabase/server";

export type CurrentUser = { id: string; email: string; dev?: boolean };

/** Fixed user for local development when Supabase isn't configured. */
const DEV_USER: CurrentUser = { id: "00000000-0000-4000-8000-000000000001", email: "dev@local", dev: true };

/**
 * Emails listed in ALLOWED_EMAILS. Forgiving about how the list was typed:
 * commas, semicolons, spaces or new lines between emails, and stray quotes are all fine.
 */
export function allowedEmails(): string[] {
  return (process.env.ALLOWED_EMAILS ?? "")
    .split(/[\s,;]+/)
    .map((s) => s.replace(/^["'<]+|["'>]+$/g, "").trim().toLowerCase())
    .filter((s) => s.includes("@"));
}

export function emailAllowed(email: string | undefined | null): boolean {
  const list = allowedEmails();
  if (list.length === 0) return true;
  return Boolean(email && list.includes(email.trim().toLowerCase()));
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  if (!supabaseConfigured()) {
    if (process.env.NODE_ENV === "production" && !process.env.ALLOW_DEV_AUTH) return null;
    return DEV_USER;
  }
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  const u = data.user;
  if (!u || !emailAllowed(u.email)) return null;
  return { id: u.id, email: u.email ?? "" };
}

/** Use in pages and server actions: returns the user or sends them to /login. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
