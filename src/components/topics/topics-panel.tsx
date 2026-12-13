"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useState, useTransition } from "react";
import {
  addSugyaToDay,
  deletePassage,
  moveSugyaInDay,
  removeSugyaFromDay,
  renameSugya,
  updatePassage,
} from "@/app/actions";
import { moveSource, updateSource } from "@/app/source-actions";
import { NotesEditor } from "@/app/shiur/[id]/notes-editor";
import { ChevronDown, Locate, Plus, Star, Trash } from "@/components/icons";
import { AddSources } from "@/components/sources/add-sources";
import { Lightbox } from "@/components/sources/lightbox";
import { HbSourcePage } from "@/components/sources/hb-source-page";
import { VilnaSourcePage } from "@/components/sources/vilna-source-page";
import { passageKindLabel, passageTitle, sourceSubtitle, sourceTitle } from "@/components/sources/names";
import { SugyaMap } from "@/components/sources/sugya-map";
import type { DaySugya, SourceVocab, SourceWithImages } from "@/lib/data";
import type { Connection, GemaraPassage, HbBook } from "@/lib/db/schema";
import { formatDate } from "@/lib/format";
import { dafLabelHe } from "@/lib/masechtos";
import { RELATION_LABELS } from "@/lib/sources-shared";

type Day = { masechta: string; daf: number; amud: string };

/** Ask the Gemara reader (above) to show a passage. */
export function locatePassage(id: string) {
  window.dispatchEvent(new CustomEvent("section:open", { detail: "gemara" }));
  window.dispatchEvent(new CustomEvent("shiur:locate", { detail: id }));
}

function usePersistentOpen(key: string, fallback: boolean) {
  const [open, setOpen] = useState(fallback);
  useEffect(() => {
    try {
      const v = localStorage.getItem(key);
      if (v !== null) setOpen(v === "1");
    } catch {}
  }, [key]);
  const toggle = () =>
    setOpen((o) => {
      try {
        localStorage.setItem(key, o ? "0" : "1");
      } catch {}
      return !o;
    });
  return [open, toggle] as const;
}

/**
 * The day's topics, each a dropdown holding everything learned on it:
 * the passages marked in the text, notes, sources (with their photos) and connections.
 */
export function TopicsPanel({
  shiurId,
  day,
  topics,
  knownTopics,
  passages,
  sources,
  connections,
  vocab,
  hbBooks,
}: {
  vocab: SourceVocab;
  hbBooks: HbBook[];
  shiurId: string;
  day: Day;
  topics: DaySugya[];
  knownTopics: string[];
  passages: GemaraPassage[];
  sources: SourceWithImages[];
  connections: Connection[];
}) {
  const ids = new Set(topics.map((t) => t.sugyaId));
  const loosePassages = passages.filter((p) => !p.sugyaId || !ids.has(p.sugyaId));
  const looseSources = sources.filter((s) => !s.sugyaId || !ids.has(s.sugyaId));
  const common = { shiurId, day, topics, passages, sources, connections, vocab, hbBooks };

  return (
    <div className="space-y-3">
      {topics.length === 0 && loosePassages.length === 0 && looseSources.length === 0 && (
        <p className="rounded-lg border border-dashed border-line-strong px-4 py-5 text-sm text-muted">
          Add the topics learned today. Each one is a dropdown for its passages, notes and sources.
        </p>
      )}
      {topics.map((t, i) => (
        <TopicCard
          key={t.linkId}
          {...common}
          topic={t}
          first={i === 0}
          last={i === topics.length - 1}
          myPassages={passages.filter((p) => p.sugyaId === t.sugyaId)}
          mySources={sources.filter((s) => s.sugyaId === t.sugyaId)}
        />
      ))}
      {(loosePassages.length > 0 || looseSources.length > 0) && (
        <TopicCard {...common} topic={null} first last myPassages={loosePassages} mySources={looseSources} />
      )}
      <AddTopic shiurId={shiurId} known={knownTopics.filter((k) => !topics.some((t) => t.title === k))} />
    </div>
  );
}

function TopicCard({
  shiurId,
  day,
  topic,
  topics,
  first,
  last,
  passages,
  sources,
  connections,
  vocab,
  hbBooks,
  myPassages,
  mySources,
}: {
  hbBooks: HbBook[];
  shiurId: string;
  day: Day;
  topic: DaySugya | null; // null = "Not in a topic"
  topics: DaySugya[];
  first: boolean;
  last: boolean;
  passages: GemaraPassage[];
  sources: SourceWithImages[];
  connections: Connection[];
  vocab: SourceVocab;
  myPassages: GemaraPassage[];
  mySources: SourceWithImages[];
}) {
  const router = useRouter();
  const [open, toggle] = usePersistentOpen(`topic:${topic?.linkId ?? `${shiurId}:none`}`, true);
  const [title, setTitle] = useState(topic?.title ?? "");
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  useEffect(() => setTitle(topic?.title ?? ""), [topic?.title]);
  const run = (fn: () => Promise<unknown>) =>
    start(async () => {
      await fn();
      router.refresh();
    });

  const passageIds = new Set(myPassages.map((p) => p.id));
  const mapConnections = connections.filter(
    (c) => (c.toPassageId && passageIds.has(c.toPassageId)) || mySources.some((s) => s.id === c.fromSourceId),
  );

  return (
    <section className={`card overflow-hidden ${open ? "" : "hover:border-line-strong"}`}>
      <div className="flex items-center gap-1 px-3 py-2.5 sm:px-4">
        <button type="button" onClick={toggle} aria-expanded={open} aria-label={open ? "Collapse topic" : "Expand topic"} className="rounded p-1 text-faint hover:text-ink">
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? "" : "-rotate-90"}`} />
        </button>
        {topic ? (
          <input
            aria-label="Topic name"
            dir="auto"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => title.trim() && title !== topic.title && run(() => renameSugya(topic.sugyaId, title))}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            className="font-hebrew min-w-0 flex-1 bg-transparent text-xl outline-none"
            maxLength={200}
          />
        ) : (
          <button type="button" onClick={toggle} className="flex-1 text-left text-sm font-medium text-muted">
            Not in a topic
          </button>
        )}
        <span className="hidden shrink-0 text-xs text-faint sm:inline">
          {myPassages.length} passage{myPassages.length === 1 ? "" : "s"} · {mySources.length} source{mySources.length === 1 ? "" : "s"}
        </span>
        {topic && (
          <>
            <IconBtn label="Move topic up" disabled={first || pending} onClick={() => run(() => moveSugyaInDay(topic.linkId, -1))}>
              <ChevronDown className="h-4 w-4 rotate-180" />
            </IconBtn>
            <IconBtn label="Move topic down" disabled={last || pending} onClick={() => run(() => moveSugyaInDay(topic.linkId, 1))}>
              <ChevronDown className="h-4 w-4" />
            </IconBtn>
            <IconBtn label="Remove topic from this day" onClick={() => setConfirm(true)}>
              <Trash />
            </IconBtn>
          </>
        )}
      </div>

      {topic && (topic.otherDays.length > 0 || open) && (
        <p className="-mt-1.5 px-4 pb-2 pl-11 text-xs text-muted">
          {topic.otherDays.length > 0 && (
            <>
              Also learned{" "}
              {topic.otherDays.map((d, i) => (
                <Fragment key={d.shiurId}>
                  {i > 0 && ", "}
                  <Link href={`/shiur/${d.shiurId}`} className="underline underline-offset-2 hover:text-ink">
                    {formatDate(d.date, true)}
                  </Link>
                </Fragment>
              ))}
              {" · "}
            </>
          )}
          <Link href={`/sugya/${topic.sugyaId}`} className="underline underline-offset-2 hover:text-ink">
            Everything in this topic
          </Link>
        </p>
      )}

      {confirm && topic && (
        <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3 text-sm">
          <span>Remove this topic from today? Its passages and sources stay on the day.</span>
          <button className="btn-ghost !border-danger !py-1 !text-danger" onClick={() => run(() => removeSugyaFromDay(topic.linkId))}>
            Remove
          </button>
          <button className="btn-text" onClick={() => setConfirm(false)}>
            Cancel
          </button>
        </div>
      )}

      {open && (
        <div className="space-y-6 border-t border-line bg-paper/40 px-3 py-4 sm:px-5">
          <div>
            <h3 className="label mb-2">Highlighted text</h3>
            {myPassages.length ? (
              <ol className="space-y-4">
                {myPassages.map((p) => (
                  <PassageCard
                    key={p.id}
                    p={p}
                    topics={topics}
                    connected={connections.filter((c) => c.toPassageId === p.id).length}
                  />
                ))}
              </ol>
            ) : (
              <p className="text-sm text-faint">
                Nothing highlighted yet. Highlight words in the Gemara, Rashi or Tosafos above and choose this topic when saving.
              </p>
            )}
          </div>

          {topic && (
            <div>
              <h3 className="label mb-2">Notes</h3>
              <NotesEditor
                id={topic.linkId}
                initial={topic.notes}
                kind="topic"
                minHeight={110}
                placeholder={"Notes on this topic — questions, explanations, chakiros…\nכתוב בעברית או באנגלית"}
              />
            </div>
          )}

          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <h3 className="label">Sources</h3>
              <AddSources
                shiurId={shiurId}
                passages={passages}
                sources={sources}
                vocab={vocab}
                day={day}
                hbBooks={hbBooks}
                topicId={topic?.sugyaId ?? null}
                label="Add photos"
              />
            </div>
            {mySources.length ? (
              <SourceTree
                list={mySources.filter((s) => !s.parentSourceId || !mySources.some((x) => x.id === s.parentSourceId))}
                all={mySources}
                ctx={{ shiurId, day, topics, passages, sources, connections, vocab, hbBooks, topicId: topic?.sugyaId ?? null }}
                depth={0}
              />
            ) : (
              <p className="text-sm text-faint">No sources yet. Add photos from the packet.</p>
            )}
          </div>

          {mapConnections.length > 0 && (
            <div>
              <h3 className="label mb-2">How the sources connect</h3>
              <SugyaMap
                shiurId={shiurId}
                passages={myPassages}
                sources={sources}
                connections={connections}
                day={day}
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/* ───────────────────────── Source with its photo ───────────────────────── */

type TreeCtx = {
  shiurId: string;
  day: Day;
  topics: DaySugya[];
  passages: GemaraPassage[];
  sources: SourceWithImages[];
  connections: Connection[];
  vocab: SourceVocab;
  hbBooks: HbBook[];
  topicId: string | null;
};

/** Sources in your order, each followed (indented) by the sources brought inside it. */
function SourceTree({ list, all, ctx, depth }: { list: SourceWithImages[]; all: SourceWithImages[]; ctx: TreeCtx; depth: number }) {
  return (
    <ol className={depth === 0 ? "space-y-2" : "mt-2 space-y-2 border-l-2 border-line-strong pl-3 sm:pl-4"}>
      {list.map((s, i) => (
        <SourceItem
          key={s.id}
          s={s}
          ctx={ctx}
          first={i === 0}
          last={i === list.length - 1}
          depth={depth}
          kids={all.filter((x) => x.parentSourceId === s.id)}
          all={all}
        />
      ))}
    </ol>
  );
}

function SourceItem({
  s,
  ctx,
  first,
  last,
  depth,
  kids,
  all,
}: {
  s: SourceWithImages;
  ctx: TreeCtx;
  first: boolean;
  last: boolean;
  depth: number;
  kids: SourceWithImages[];
  all: SourceWithImages[];
}) {
  const { shiurId, day, topics, passages, sources, connections } = ctx;
  const router = useRouter();
  const [open, toggle] = usePersistentOpen(`source:${s.id}`, false);
  const [zoom, setZoom] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<unknown>) =>
    start(async () => {
      await fn();
      router.refresh();
    });
  const out = connections.filter((c) => c.fromSourceId === s.id);
  const sub = sourceSubtitle(s, day);
  const cover = s.images[0];

  return (
    <li>
    <div className="card overflow-hidden" data-source-card={s.id}>
      <div className="flex items-stretch">
        <button type="button" onClick={toggle} aria-expanded={open} className="flex min-w-0 flex-1 items-stretch gap-3 text-left">
          <span className="relative w-14 shrink-0 bg-paper sm:w-16">
            {cover && !open && cover.kind === "vilna" ? (
              <span className="absolute inset-0 flex flex-col items-center justify-center leading-tight text-muted">
                <span className="font-hebrew text-[11px]">ש״ס</span>
                <span className="font-hebrew text-[12px] text-ink">
                  {cover.vilnaDaf && cover.vilnaAmud ? dafLabelHe(cover.vilnaDaf, cover.vilnaAmud) : ""}
                </span>
              </span>
            ) : cover && !open && cover.kind === "hebrewbooks" ? (
              <span className="absolute inset-0 flex flex-col items-center justify-center text-[10px] leading-tight text-muted">
                <span className="font-semibold">HB</span>
                <span>p.{cover.hbPage}</span>
              </span>
            ) : cover && !open ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/images/${cover.id}`} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover object-top" />
            ) : (
              <span className="absolute inset-0 flex items-center justify-center text-faint">
                <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
              </span>
            )}
          </span>
          <span className="min-w-0 flex-1 py-2.5 pr-1">
            <span className="flex items-baseline gap-2" dir="rtl">
              <span className="font-hebrew truncate text-lg leading-snug">{sourceTitle(s)}</span>
              {s.type.trim() && s.sefer.trim() && (
                <span className="font-hebrew shrink-0 rounded bg-paper px-1.5 text-xs text-muted">{s.type}</span>
              )}
            </span>
            {sub && (
              <span className="font-hebrew block truncate text-sm text-muted" dir="rtl">
                {sub}
              </span>
            )}
            <span className="mt-1 flex flex-wrap gap-1.5">
              {out.map((c) => {
                const target = c.toPassageId
                  ? passages.find((p) => p.id === c.toPassageId)
                  : sources.find((x) => x.id === c.toSourceId);
                const name = !target ? "…" : "textSnapshot" in target ? passageTitle(target) : sourceTitle(target);
                return (
                  <span key={c.id} className="rounded bg-paper px-1.5 py-0.5 text-[11px] text-muted">
                    {RELATION_LABELS[c.relation].en} <span className="text-ink">{name}</span>
                  </span>
                );
              })}
            </span>
          </span>
        </button>
        <div className="flex flex-col justify-center border-l border-line">
          <button className="px-2.5 py-1.5 text-faint hover:text-ink disabled:opacity-20" disabled={first || pending} onClick={() => run(() => moveSource(s.id, -1))} aria-label="Move up" title="Move up">
            <ChevronDown className="h-4 w-4 rotate-180" />
          </button>
          <button className="px-2.5 py-1.5 text-faint hover:text-ink disabled:opacity-20" disabled={last || pending} onClick={() => run(() => moveSource(s.id, 1))} aria-label="Move down" title="Move down">
            <ChevronDown className="h-4 w-4" />
          </button>
        </div>
      </div>

      {open && (
        <div className="space-y-4 border-t border-line px-3 py-3 sm:px-4">
          {s.images.length === 0 && <p className="text-sm text-faint">No photo attached.</p>}
          {s.images.map((img, i) =>
            img.kind === "vilna" ? (
              <VilnaSourcePage key={img.id} img={img} sourceId={s.id} height="h-[75vh]" />
            ) : img.kind === "hebrewbooks" ? (
              <HbSourcePage key={img.id} img={img} sourceId={s.id} height="h-[75vh]" />
            ) : (
            <button
              key={img.id}
              type="button"
              onClick={() => setZoom(img.id)}
              className="block w-full overflow-hidden rounded-md border border-line bg-surface"
              aria-label={`Enlarge photo ${i + 1}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/images/${img.id}`}
                alt={`${sourceTitle(s)} — photo ${i + 1}`}
                width={img.width ?? undefined}
                height={img.height ?? undefined}
                className="h-auto w-full"
              />
            </button>
            ),
          )}
          <NotesEditor
            id={s.id}
            initial={s.notes}
            kind="source"
            minHeight={110}
            placeholder={"Notes on this source — explanation, questions, chakiros…\nכתוב בעברית או באנגלית"}
          />
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            {topics.length > 1 ? (
              <label className="flex items-center gap-2 text-xs text-muted">
                Topic
                <select
                  value={s.sugyaId ?? ""}
                  onChange={(e) => run(() => updateSource(s.id, { topicId: e.target.value || null }))}
                  className="rounded border border-line bg-surface px-1.5 py-0.5 text-ink"
                >
                  {topics.map((t) => (
                    <option key={t.sugyaId} value={t.sugyaId}>
                      {t.title}
                    </option>
                  ))}
                  <option value="">Not in a topic</option>
                </select>
              </label>
            ) : (
              <span />
            )}
            <Link href={`/shiur/${shiurId}/source/${s.id}`} className="btn-text">
              Details &amp; connections →
            </Link>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
            <span className="text-xs text-muted">
              Add a source brought here <span className="text-faint">(e.g. a Gemara it quotes)</span>
            </span>
            <AddSources
              shiurId={shiurId}
              passages={passages}
              sources={sources}
              vocab={ctx.vocab}
              day={day}
              hbBooks={ctx.hbBooks}
              topicId={ctx.topicId}
              parentId={s.id}
              label="Add photos"
              compact
            />
          </div>
        </div>
      )}
      {zoom && (
        <Lightbox
          imageId={zoom}
          originalType={s.images.find((i) => i.id === zoom)?.originalType}
          onClose={() => setZoom(null)}
        />
      )}
    </div>
    {kids.length > 0 && <SourceTree list={kids} all={all} ctx={ctx} depth={depth + 1} />}
    </li>
  );
}

/* ───────────────────────── Highlighted text ───────────────────────── */

/** Just the highlighted words, in full, with a small menu for everything else. */
function PassageCard({ p, topics, connected }: { p: GemaraPassage; topics: DaySugya[]; connected: number }) {
  const router = useRouter();
  const [label, setLabel] = useState(p.label);
  const [menu, setMenu] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();
  useEffect(() => setLabel(p.label), [p.label]);
  const isComm = p.textKind !== "gemara";
  const run = (fn: () => Promise<unknown>) =>
    start(async () => {
      await fn();
      router.refresh();
    });

  return (
    <li className="group">
      <div className="flex items-center gap-2 text-xs text-muted">
        <span className={isComm ? "font-hebrew text-sm text-ink" : "font-hebrew text-sm"} dir="rtl">
          {isComm ? passageKindLabel(p) : "גמרא"} · {dafLabelHe(p.daf, p.amud)}
        </span>
        {p.label && (
          <span className="font-medium text-ink" dir="auto">
            {p.label}
          </span>
        )}
        {p.isPrimary && <Star filled className="h-3.5 w-3.5 text-mark-strong" />}
        {connected > 0 && (
          <span className="text-faint">
            · {connected} source{connected === 1 ? "" : "s"}
          </span>
        )}
        <span className="ml-auto flex items-center">
          <IconBtn label="Show in the Gemara" onClick={() => locatePassage(p.id)}>
            <Locate />
          </IconBtn>
          <button
            type="button"
            onClick={() => setMenu((m) => !m)}
            aria-expanded={menu}
            aria-label="More options"
            title="More options"
            className="rounded px-1.5 py-0.5 text-base leading-none text-faint hover:bg-paper hover:text-ink"
          >
            ⋯
          </button>
        </span>
      </div>
      <blockquote
        dir="rtl"
        onClick={() => locatePassage(p.id)}
        className={`mt-1 cursor-pointer border-r-[3px] pr-3 text-ink ${
          p.isPrimary ? "border-mark-strong" : "border-mark"
        } ${isComm ? "comm !text-[1.05rem]" : "font-hebrew text-[1.22rem] leading-[1.9]"}`}
      >
        <span className="bg-mark/45 box-decoration-clone px-0.5">{p.textSnapshot}</span>
      </blockquote>

      {menu && (
        <div className="mt-2 space-y-2 rounded-md border border-line bg-surface p-3 text-sm">
          <label className="flex items-center gap-2">
            <span className="w-14 shrink-0 text-xs text-muted">Label</span>
            <input
              aria-label="Passage label"
              dir="auto"
              value={label}
              placeholder="e.g. הקושיא"
              onChange={(e) => setLabel(e.target.value)}
              onBlur={() => label !== p.label && run(() => updatePassage(p.id, { label }))}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              className="field !py-1.5"
              maxLength={200}
            />
          </label>
          {topics.length > 1 && (
            <label className="flex items-center gap-2">
              <span className="w-14 shrink-0 text-xs text-muted">Topic</span>
              <select
                value={p.sugyaId ?? ""}
                onChange={(e) => run(() => updatePassage(p.id, { sugyaId: e.target.value || null }))}
                className="field !py-1.5"
              >
                {topics.map((t) => (
                  <option key={t.sugyaId} value={t.sugyaId}>
                    {t.title}
                  </option>
                ))}
                <option value="">Not in a topic</option>
              </select>
            </label>
          )}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {!p.isPrimary && (
              <button className="btn-text" disabled={pending} onClick={() => run(() => updatePassage(p.id, { isPrimary: true }))}>
                <Star /> Make main passage of the day
              </button>
            )}
            <button className="btn-text hover:!text-danger" onClick={() => setConfirmDelete(true)}>
              <Trash /> Delete highlight
            </button>
          </div>
          {confirmDelete && (
            <div className="flex flex-wrap items-center gap-3 border-t border-line pt-2">
              <span>
                Delete this highlight?
                {connected > 0 && (
                  <span className="block text-danger">
                    {connected} source connection{connected === 1 ? "" : "s"} to it will be removed too.
                  </span>
                )}
              </span>
              <button className="btn-ghost !border-danger !py-1 !text-danger" disabled={pending} onClick={() => run(() => deletePassage(p.id))}>
                Delete
              </button>
              <button className="btn-text" onClick={() => setConfirmDelete(false)}>
                Cancel
              </button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

/* ───────────────────────── Add a topic ───────────────────────── */

function AddTopic({ shiurId, known }: { shiurId: string; known: string[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const submit = () =>
    start(async () => {
      const res = await addSugyaToDay(shiurId, title);
      if (!res.ok) {
        setError(res.error ?? "Couldn't add.");
        return;
      }
      setTitle("");
      setOpen(false);
      setError(null);
      router.refresh();
    });
  if (!open)
    return (
      <button className="btn-ghost w-full justify-center border-dashed !py-2.5" onClick={() => setOpen(true)}>
        <Plus /> Add a topic
      </button>
    );
  return (
    <div className="card p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          autoFocus
          dir="auto"
          list="known-topics"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && title.trim() && submit()}
          placeholder="Topic name — or pick an earlier one to continue it"
          className="field !py-2 sm:flex-1"
          maxLength={200}
          aria-label="New topic name"
        />
        <datalist id="known-topics">
          {known.map((k) => (
            <option key={k} value={k} />
          ))}
        </datalist>
        <div className="flex gap-2">
          <button className="btn-primary !py-2" disabled={!title.trim() || pending} onClick={submit}>
            Add
          </button>
          <button className="btn-ghost" onClick={() => setOpen(false)}>
            Cancel
          </button>
        </div>
      </div>
      {error && <p className="mt-1 text-sm text-danger">{error}</p>}
    </div>
  );
}

function IconBtn({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="rounded p-1.5 text-faint transition-colors hover:bg-paper hover:text-ink disabled:opacity-30"
    >
      {children}
    </button>
  );
}
