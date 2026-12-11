import Link from "next/link";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { ChevronLeft, ChevronRight } from "@/components/icons";
import { Section } from "@/components/section";
import { AddSources } from "@/components/sources/add-sources";
import { SourcesList } from "@/components/sources/sources-section";
import { SugyaMap } from "@/components/sources/sugya-map";
import { requireUser } from "@/lib/auth";
import { getNeighbors, getShiur, listSugyos } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { dafRangeEn, dafRangeHe, getMasechta } from "@/lib/masechtos";
import { DEFAULT_VERSION, getAmudText, SefariaError, type AmudText } from "@/lib/sefaria";
import { DayDetails } from "./day-details";
import { DeleteShiur } from "./delete-shiur";
import { GemaraWorkspace } from "./gemara-workspace";
import { NotesEditor } from "./notes-editor";

export const dynamic = "force-dynamic";

export default async function ShiurPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const shiur = await getShiur(user.id, id);
  if (!shiur) notFound();
  const [{ prev, next }, allSugyos] = await Promise.all([
    getNeighbors(user.id, shiur.date, shiur.createdAt),
    listSugyos(user.id),
  ]);
  const knownSugyos = allSugyos.filter((s) => s.masechta === shiur.masechta).map((s) => s.title);
  const m = getMasechta(shiur.masechta);

  // Open the reader where the main passage is (or the day's amud), in the version it was saved in.
  const primary = shiur.passages.find((p) => p.isPrimary) ?? shiur.passages[0];
  const start = primary
    ? { daf: primary.daf, amud: primary.amud, version: primary.versionTitle }
    : { daf: shiur.daf, amud: shiur.amud, version: DEFAULT_VERSION };
  let text: AmudText | null = null;
  let textError: string | null = null;
  try {
    text = await getAmudText(shiur.masechta, start.daf, start.amud, start.version);
  } catch (err) {
    textError = err instanceof SefariaError ? err.message : "Could not load the Gemara text.";
  }

  return (
    <>
      <AppHeader />
      <main className="mx-auto max-w-3xl px-4 pb-32 pt-5 sm:px-6">
        <nav className="flex items-center justify-between gap-2 text-sm">
          <Link href="/" className="btn-text">
            <ChevronLeft /> All shiurim
          </Link>
          <div className="flex items-center gap-1">
            <NeighborLink item={prev} dir="prev" />
            <NeighborLink item={next} dir="next" />
          </div>
        </nav>

        <header className="mt-6 pb-6">
          <p className="label">{formatDate(shiur.date)}</p>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h1 className="font-hebrew text-4xl leading-tight" dir="rtl">
              {m?.he} {dafRangeHe(shiur.daf, shiur.amud, shiur.endDaf, shiur.endAmud)}
            </h1>
            <span className="text-muted">
              {shiur.masechta} {dafRangeEn(shiur.daf, shiur.amud, shiur.endDaf, shiur.endAmud)}
            </span>
          </div>
          <DayDetails
            id={shiur.id}
            date={shiur.date}
            topic={shiur.topic}
            masechta={shiur.masechta}
            daf={shiur.daf}
            amud={shiur.amud}
            endDaf={shiur.endDaf}
            endAmud={shiur.endAmud}
          />
        </header>

        <Section
          id="gemara"
          title="Sugyos & Gemara"
          hint={shiur.passages.length ? `${shiur.passages.length} passage${shiur.passages.length === 1 ? "" : "s"}` : undefined}
        >
          <GemaraWorkspace
            shiurId={shiur.id}
            masechta={shiur.masechta}
            initial={{ daf: start.daf, amud: start.amud, version: start.version }}
            initialText={text}
            initialError={textError}
            passages={shiur.passages}
            sugyos={shiur.sugyos}
            knownSugyos={knownSugyos}
            connectionCounts={Object.fromEntries(
              shiur.passages.map((p) => [p.id, shiur.connections.filter((c) => c.toPassageId === p.id).length]),
            )}
          />
        </Section>

        <Section
          id="sources"
          title="Sources"
          hint={shiur.sources.length ? `${shiur.sources.length}` : undefined}
          actions={
            <AddSources
              key="add-sources"
              shiurId={shiur.id}
              passages={shiur.passages}
              sources={shiur.sources}
              knownSefarim={[...new Set(shiur.sources.map((s) => s.sefer).filter(Boolean))]}
            />
          }
        >
          <SourcesList
            shiurId={shiur.id}
            sources={shiur.sources}
            passages={shiur.passages}
            connections={shiur.connections}
            day={{ masechta: shiur.masechta, daf: shiur.daf, amud: shiur.amud }}
          />
        </Section>

        <Section id="map" title="Sugya map" hint={shiur.connections.length ? `${shiur.connections.length} connections` : undefined}>
          <SugyaMap
            shiurId={shiur.id}
            passages={shiur.passages}
            sources={shiur.sources}
            connections={shiur.connections}
            day={{ masechta: shiur.masechta, daf: shiur.daf, amud: shiur.amud }}
            sugyos={shiur.sugyos.map((s) => ({ id: s.sugyaId, title: s.title }))}
          />
        </Section>

        <Section id="notes" title="Shiur notes">
          <NotesEditor id={shiur.id} initial={shiur.notes} />
        </Section>

        <div className="border-t border-line pt-8">
          <DeleteShiur id={shiur.id} />
        </div>
      </main>
    </>
  );
}

function NeighborLink({
  item,
  dir,
}: {
  item: { id: string; date: string; masechta: string; daf: number; amud: string } | null;
  dir: "prev" | "next";
}) {
  const label = dir === "prev" ? "Previous day" : "Next day";
  if (!item)
    return (
      <span className="btn-text pointer-events-none px-2 opacity-30" aria-hidden>
        {dir === "prev" ? <ChevronLeft /> : <ChevronRight />}
      </span>
    );
  return (
    <Link
      href={`/shiur/${item.id}`}
      className="btn-text rounded px-2 py-1 hover:bg-surface"
      title={`${label}: ${formatDate(item.date)} · ${item.masechta} ${item.daf}${item.amud}`}
      aria-label={label}
    >
      {dir === "prev" && <ChevronLeft />}
      <span className="hidden sm:inline">{formatDate(item.date, true)}</span>
      {dir === "next" && <ChevronRight />}
    </Link>
  );
}
