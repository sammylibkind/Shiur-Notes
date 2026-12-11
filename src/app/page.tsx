import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { Plus } from "@/components/icons";
import { requireUser } from "@/lib/auth";
import { listShiurim } from "@/lib/data";
import { Dashboard } from "./dashboard";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await requireUser();
  const items = await listShiurim(user.id);
  return (
    <>
      <AppHeader>
        <Link href="/shiur/new" className="btn-primary !py-2">
          <Plus /> <span>New shiur</span>
        </Link>
      </AppHeader>
      <main className="mx-auto max-w-5xl px-4 pb-24 pt-8 sm:px-6">
        {items.length === 0 ? (
          <div className="mx-auto mt-16 max-w-md text-center">
            <p className="font-hebrew text-2xl" dir="rtl">
              ברוך הבא
            </p>
            <p className="mt-3 text-muted">
              Each shiur day holds the exact passage of Gemara learned, your notes, and later the Rishonim and
              Acharonim connected to it.
            </p>
            <Link href="/shiur/new" className="btn-primary mt-8">
              <Plus /> Add your first shiur
            </Link>
          </div>
        ) : (
          <Dashboard items={items} />
        )}
      </main>
    </>
  );
}
