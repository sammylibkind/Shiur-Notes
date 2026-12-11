import Link from "next/link";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { ChevronLeft, ChevronRight } from "@/components/icons";
import { Section } from "@/components/section";
import { sourceTitle } from "@/components/sources/names";
import { requireUser } from "@/lib/auth";
import { getSourcePage } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { dafLabelHe, getMasechta } from "@/lib/masechtos";
import { TYPE_LABELS, TYPE_ORDER } from "@/lib/sources-shared";
import { NotesEditor } from "../../notes-editor";
import { ConnectionsEditor } from "./connections-editor";
import { SourceDetails } from "./source-details";
import { SourcePhotos } from "./source-photos";

export const dynamic = "force-dynamic";

export default async function SourcePage({ params }: { params: Promise<{ id: string; sourceId: string }> }) {
  const { id, sourceId } = await params;
  const user = await requireUser();
  const data = await getSourcePage(user.id, id, sourceId);
  if (!data) notFound();
  const { shiur, source } = data;
  const m = getMasechta(shiur.masechta);

  // Previous / next source in the day's reading order (by type group, then position).
  const ordered = TYPE_ORDER.flatMap((t) => shiur.sources.filter((s) => s.type === t));
  const idx = ordered.findIndex((s) => s.id === source.id);
  const prev = ordered[idx - 1];
  const next = ordered[idx + 1];
  const knownSefarim = [...new Set(shiur.sources.map((s) => s.sefer).filter(Boolean))];

  return (
    <>
      <AppHeader />
      <main className="mx-auto max-w-3xl px-4 pb-32 pt-5 sm:px-6">
        <nav className="flex items-center justify-between gap-2 text-sm">
          <Link href={`/shiur/${shiur.id}`} className="btn-text min-w-0">
            <ChevronLeft />
            <span className="truncate">
              <span className="font-hebrew">
                {m?.he} {dafLabelHe(shiur.daf, shiur.amud)}
              </span>{" "}
              · {formatDate(shiur.date, true)}
            </span>
          </Link>
          <div className="flex shrink-0 items-center gap-1">
            {prev ? (
              <Link href={`/shiur/${shiur.id}/source/${prev.id}`} className="btn-text rounded px-2 py-1 hover:bg-surface" title={`Previous: ${sourceTitle(prev)}`} aria-label="Previous source">
                <ChevronLeft />
                <span className="font-hebrew hidden max-w-28 truncate sm:inline">{sourceTitle(prev)}</span>
              </Link>
            ) : (
              <span className="px-2 opacity-30" aria-hidden><ChevronLeft /></span>
            )}
            {next ? (
              <Link href={`/shiur/${shiur.id}/source/${next.id}`} className="btn-text rounded px-2 py-1 hover:bg-surface" title={`Next: ${sourceTitle(next)}`} aria-label="Next source">
                <span className="font-hebrew hidden max-w-28 truncate sm:inline">{sourceTitle(next)}</span>
                <ChevronRight />
              </Link>
            ) : (
              <span className="px-2 opacity-30" aria-hidden><ChevronRight /></span>
            )}
          </div>
        </nav>

        <header className="mt-6 pb-6">
          <p className="label">
            {TYPE_LABELS[source.type].single} · <span className="font-hebrew normal-case tracking-normal">{TYPE_LABELS[source.type].he}</span>
          </p>
          <SourceDetails
            source={{
              id: source.id,
              type: source.type,
              sefer: source.sefer,
              dibburHamaschil: source.dibburHamaschil,
              reference: source.reference,
              masechta: source.masechta,
              daf: source.daf,
              amud: source.amud,
            }}
            knownSefarim={knownSefarim}
          />
        </header>

        <Section id="source-photos" title="Original" hint={source.images.length > 1 ? `${source.images.length} photos` : undefined}>
          <SourcePhotos shiurId={shiur.id} sourceId={source.id} images={source.images} />
        </Section>

        <Section id="source-notes" title="Notes">
          <NotesEditor
            id={source.id}
            initial={source.notes}
            kind="source"
            placeholder={"Explanation, questions and answers, chakiros, connections to other sources…\nכתוב בעברית או באנגלית"}
          />
        </Section>

        <Section id="source-connections" title="Connections">
          <ConnectionsEditor
            source={source}
            shiurId={shiur.id}
            passages={shiur.passages}
            sources={shiur.sources}
            connections={shiur.connections}
          />
        </Section>
      </main>
    </>
  );
}
