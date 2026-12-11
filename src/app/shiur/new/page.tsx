import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { ChevronLeft } from "@/components/icons";
import { requireUser } from "@/lib/auth";
import { listShiurim, listSugyos } from "@/lib/data";
import { NewShiurForm } from "./form";

export const metadata = { title: "New shiur · Shiur Notebook" };
export const dynamic = "force-dynamic";

export default async function NewShiurPage() {
  const user = await requireUser();
  const [sugyos, recent] = await Promise.all([listSugyos(user.id), listShiurim(user.id)]);
  const last = recent[0];
  return (
    <>
      <AppHeader />
      <main className="mx-auto max-w-xl px-4 pb-24 pt-6 sm:px-6">
        <Link href="/" className="btn-text">
          <ChevronLeft /> All shiurim
        </Link>
        <h1 className="mt-6 font-serif text-3xl">New shiur</h1>
        <p className="mt-1 text-muted">Pick the amud you learned. You&apos;ll mark the exact passage next.</p>
        <NewShiurForm
          sugyos={sugyos.map((s) => ({ masechta: s.masechta, title: s.title }))}
          defaults={last ? { masechta: last.masechta, daf: last.daf, amud: last.amud } : undefined}
        />
      </main>
    </>
  );
}
