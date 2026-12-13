import Link from "next/link";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { ChevronLeft, ChevronRight } from "@/components/icons";
import { Section } from "@/components/section";
import { TopicsPanel } from "@/components/topics/topics-panel";
import { NotesDocument } from "@/components/notes-document";
import { requireUser } from "@/lib/auth";
import { getHbBooks, getNeighbors, getShiur, getSourceVocab, listSugyos } from "@/lib/data";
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
  const [{ prev, next }, allSugyos, vocab, hbBooks] = await Promise.all([
    getNeighbors(user.id, shiur.date, shiur.createdAt),
    listSugyos(user.id),
    getSourceVocab(user.id),
    getHbBooks(user.id),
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
          title="Gemara"
          hint={
            <span className="font-hebrew" dir="rtl">
              {m?.he} {dafRangeHe(shiur.daf, shiur.amud, shiur.endDaf, shiur.endAmud)}
            </span>
          }
          toggleText="Gemara"
          keepMounted
        >
          <GemaraWorkspace
            shiurId={shiur.id}
            masechta={shiur.masechta}
            initial={{ daf: start.daf, amud: start.amud, version: start.version }}
            initialText={text}
            initialError={textError}
            passages={shiur.passages}
            sugyos={shiur.sugyos}
          />
        </Section>

        <Section
          id="topics"
          title="Topics"
          hint={shiur.sugyos.length ? `${shiur.sugyos.length}` : undefined}
        >
          <TopicsPanel
            shiurId={shiur.id}
            day={{ masechta: shiur.masechta, daf: shiur.daf, amud: shiur.amud }}
            topics={shiur.sugyos}
            knownTopics={knownSugyos}
            passages={shiur.passages}
            sources={shiur.sources}
            connections={shiur.connections}
            vocab={vocab}
            hbBooks={hbBooks}
          />
        </Section>

        <Section id="notes" title="General notes">
          <NotesEditor id={shiur.id} initial={shiur.notes} />
        </Section>

        <Section id="doc" title="Notes document" hint="updates as you type">
          <NotesDocument
            shiurId={shiur.id}
            heading={`${m?.he ?? shiur.masechta} ${dafRangeHe(shiur.daf, shiur.amud, shiur.endDaf, shiur.endAmud)}`}
            subheading={`${formatDate(shiur.date)} · ${shiur.masechta} ${dafRangeEn(shiur.daf, shiur.amud, shiur.endDaf, shiur.endAmud)}`}
            description={shiur.topic}
            day={{ masechta: shiur.masechta, daf: shiur.daf, amud: shiur.amud }}
            generalNotes={shiur.notes}
            topics={shiur.sugyos}
            passages={shiur.passages}
            sources={shiur.sources}
            connections={shiur.connections}
          />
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
