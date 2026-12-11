import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { signOut } from "@/app/login/actions";

export async function AppHeader({ children }: { children?: React.ReactNode }) {
  const user = await getCurrentUser();
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-paper/90 backdrop-blur supports-[backdrop-filter]:bg-paper/75">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-baseline gap-2">
          <span className="font-hebrew text-xl leading-none" dir="rtl">
            מחברת השיעור
          </span>
          <span className="hidden text-xs tracking-wide text-muted sm:inline">Shiur Notebook</span>
        </Link>
        <div className="flex-1" />
        {children}
        {user && !user.dev && (
          <form action={signOut}>
            <button className="btn-text" type="submit">
              Sign out
            </button>
          </form>
        )}
        {user?.dev && <span className="rounded bg-accent-soft px-2 py-0.5 text-[11px] text-accent">local dev</span>}
      </div>
    </header>
  );
}
