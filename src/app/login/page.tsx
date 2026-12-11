import { redirect } from "next/navigation";
import { supabaseConfigured } from "@/lib/supabase/server";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in · Shiur Notebook" };
export const dynamic = "force-dynamic";

export default function LoginPage() {
  if (!supabaseConfigured()) redirect("/");
  return (
    <main className="min-h-dvh flex items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <p className="font-hebrew text-3xl text-ink text-center" dir="rtl">
          מחברת השיעור
        </p>
        <h1 className="mt-1 text-center text-sm tracking-wide text-muted">Shiur Notebook</h1>
        <LoginForm />
      </div>
    </main>
  );
}
