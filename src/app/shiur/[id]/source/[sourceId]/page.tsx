import Link from "next/link";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { ChevronLeft, ChevronRight } from "@/components/icons";
import { Section } from "@/components/section";
import { sourceTitle } from "@/components/sources/names";
import { requireUser } from "@/lib/auth";
import { getSourcePage, getSourceVocab } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { dafLabelHe, getMasechta } from "@/lib/masechtos";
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
  // Same order as on the day page: by topic, then the order you arranged them in.
  const topicOrder = new Map(shiur.sugyos.map((t, i) => [t.sugyaId, i]));
  const ordered = [...shiur.sources].sort(
    (a, b) =>
      (topicOrder.get(a.sugyaId ?? "") ?? 999) - (topicOrder.get(b.sugyaId ?? "") ?? 999) || a.position - b.position,
  );
  const idx = ordered.findIndex((s) => s.id === source.id);
  const prev = ordered[idx - 1];
  const next = ordered[idx + 1];
  const vocab = await getSourceVocab(user.id);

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
          <p className="label">Source</p>
          {(() => {
            const parent = shiur.sources.find((x) => x.id === source.parentSourceId);
            const kids = shiur.sources.filter((x) => x.parentSourceId === source.id);
            return (
              <>
                {parent && (
                  <p className="mt-1 text-sm text-muted">
                    Brought in{" "}
                    <Link href={`/shiur/${shiur.id}/source/${parent.id}`} className="font-hebrew text-base text-ink underline-offset-4 hover:underline">
                      {sourceTitle(parent)}
                    </Link>
                  </p>
                )}
                {kids.length > 0 && (
                  <p className="mt-1 text-sm text-muted">
                    Brings:{" "}
                    {kids.map((k, i) => (
                      <span key={k.id}>
                        {i > 0 && ", "}
                        <Link href={`/shiur/${shiur.id}/source/${k.id}`} className="font-hebrew text-base text-ink underline-offset-4 hover:underline">
                          {sourceTitle(k)}
                        </Link>
                      </span>
                    ))}
                  </p>
                )}
              </>
            );
          })()}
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
            vocab={vocab}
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
