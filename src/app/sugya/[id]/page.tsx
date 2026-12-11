import Link from "next/link";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { ChevronLeft } from "@/components/icons";
import { passageKindLabel, sourceTitle } from "@/components/sources/names";
import { requireUser } from "@/lib/auth";
import { getSugyaPage } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { dafLabelHe, dafRangeHe, getMasechta } from "@/lib/masechtos";
import { RELATION_LABELS } from "@/lib/sources-shared";

export const dynamic = "force-dynamic";

/** One topic (sugya) across every day it was learned: its passages and the sources connected to them. */
export default async function SugyaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const data = await getSugyaPage(user.id, id);
  if (!data) notFound();
  const { sugya, days, passages, linked } = data;
  const m = getMasechta(sugya.masechta);

  return (
    <>
      <AppHeader />
      <main className="mx-auto max-w-3xl px-4 pb-24 pt-5 sm:px-6">
        <Link href="/" className="btn-text">
          <ChevronLeft /> All shiurim
        </Link>
        <header className="mt-6 pb-6">
          <p className="label">
            Topic · <span className="font-hebrew normal-case tracking-normal">{m?.he}</span>
          </p>
          <h1 className="font-hebrew mt-2 text-4xl leading-tight" dir="auto">
            {sugya.title}
          </h1>
          <p className="mt-2 text-sm text-muted">
            Learned on {days.length} day{days.length === 1 ? "" : "s"} · {passages.length} passage
            {passages.length === 1 ? "" : "s"}
          </p>
        </header>

        <ol className="space-y-8">
          {days.map((d) => {
            const list = passages.filter((p) => p.shiurId === d.id);
            return (
              <li key={d.id} className="border-t border-line pt-4">
                <Link href={`/shiur/${d.id}`} className="group flex items-baseline gap-3">
                  <span className="text-sm text-muted">{formatDate(d.date)}</span>
                  <span className="font-hebrew text-xl group-hover:underline" dir="rtl">
                    {m?.he} {dafRangeHe(d.daf, d.amud, d.endDaf, d.endAmud)}
                  </span>
                </Link>
                {list.length === 0 ? (
                  <p className="mt-2 text-sm text-faint">No passages marked for this topic that day.</p>
                ) : (
                  <ul className="mt-3 space-y-3">
                    {list.map((p) => {
                      const srcs = linked.filter((l) => l.toPassageId === p.id);
                      return (
                        <li key={p.id} className="card px-4 py-3">
                          <p className="text-xs text-muted">
                            <span className={p.textKind === "gemara" ? "" : "font-hebrew text-sm text-ink"}>
                              {passageKindLabel(p)}
                            </span>{" "}
                            · <span className="font-hebrew">{dafLabelHe(p.daf, p.amud)}</span>
                            {p.label && <span className="text-ink"> · {p.label}</span>}
                          </p>
                          <p
                            className={`mt-1 line-clamp-3 leading-relaxed ${p.textKind === "gemara" ? "font-hebrew text-lg" : "comm"}`}
                            dir="rtl"
                          >
                            {p.textSnapshot}
                          </p>
                          {srcs.length > 0 && (
                            <ul className="mt-2 space-y-1 border-t border-line pt-2">
                              {srcs.map((s) => (
                                <li key={s.connectionId} className="text-sm text-muted">
                                  <Link
                                    href={`/shiur/${s.shiurId}/source/${s.sourceId}`}
                                    className="font-hebrew text-base text-ink hover:underline"
                                    dir="rtl"
                                  >
                                    {sourceTitle(s)}
                                  </Link>{" "}
                                  {RELATION_LABELS[s.relation].en} this
                                  {s.dibburHamaschil && (
                                    <span className="font-hebrew"> · ד״ה {s.dibburHamaschil}</span>
                                  )}
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      </main>
    </>
  );
}
