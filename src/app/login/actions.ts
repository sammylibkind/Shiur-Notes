"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { emailAllowed } from "@/lib/auth";
import { createSupabaseServerClient, supabaseConfigured } from "@/lib/supabase/server";

export type LoginState = { error?: string; message?: string };

export async function signIn(_prev: LoginState, form: FormData): Promise<LoginState> {
  if (!supabaseConfigured()) redirect("/");
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const mode = String(form.get("mode") ?? "signin");
  if (!email || !password) return { error: "Enter your email and password." };
  if (!emailAllowed(email)) return { error: "This email isn't on the list of allowed accounts." };

  const supabase = await createSupabaseServerClient();
  if (mode === "signup") {
    if (password.length < 8) return { error: "Use at least 8 characters for the password." };
    const h = await headers();
    const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${origin}/auth/callback` },
    });
    if (error) return { error: error.message };
    if (!data.session) return { message: "Check your email for a confirmation link, then sign in." };
    redirect("/");
  }
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Email or password is incorrect." };
  redirect("/");
}

export async function signOut() {
  if (supabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}
