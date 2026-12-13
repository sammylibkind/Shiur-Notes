"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addConnection, deleteConnection, deleteSource } from "@/app/source-actions";
import { Trash } from "@/components/icons";
import { passageTitle, snippet, sourceTitle } from "@/components/sources/names";
import type { Connection, GemaraPassage, Relation } from "@/lib/db/schema";
import type { SourceWithImages } from "@/lib/data";
import { RELATION_LABELS, RELATION_ORDER } from "@/lib/sources-shared";

/**
 * What this source says about other things (outgoing), and what other sources
 * say about it (incoming). Every connection is entered explicitly.
 */
export function ConnectionsEditor({
  source,
  shiurId,
  passages,
  sources,
  connections,
}: {
  source: SourceWithImages;
  shiurId: string;
  passages: GemaraPassage[];
  sources: SourceWithImages[];
  connections: Connection[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [relation, setRelation] = useState<Relation>("explains");
  const [target, setTarget] = useState<string>(() => {
    const p = passages.find((x) => x.isPrimary) ?? passages[0];
    return p ? `p:${p.id}` : "";
  });
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const outgoing = connections.filter((c) => c.fromSourceId === source.id);
  const incoming = connections.filter((c) => c.toSourceId === source.id);
  const others = sources.filter((s) => s.id !== source.id);
  const me = sourceTitle(source);

  const targetView = (c: Connection) => {
    if (c.toPassageId) {
      const p = passages.find((x) => x.id === c.toPassageId);
      return p ? (
        <span>
          <span className="text-ink">{passageTitle(p)}</span>
          <span className="font-hebrew block text-[15px] text-muted" dir="rtl">
            {snippet(p.textSnapshot, 10)}
          </span>
        </span>
      ) : null;
    }
    const s = sources.find((x) => x.id === c.toSourceId);
    return s ? (
      <Link href={`/shiur/${shiurId}/source/${s.id}`} className="font-hebrew text-lg text-ink underline-offset-4 hover:underline" dir="rtl">
        {sourceTitle(s)}
        {s.dibburHamaschil ? <span className="text-muted"> · ד״ה {s.dibburHamaschil}</span> : null}
      </Link>
    ) : null;
  };

  const add = () =>
    start(async () => {
      setError(null);
      const res = await addConnection({
        fromSourceId: source.id,
        toPassageId: target.startsWith("p:") ? target.slice(2) : undefined,
        toSourceId: target.startsWith("s:") ? target.slice(2) : undefined,
        relation,
        note,
      });
      if (!res.ok) return setError(res.error ?? "Couldn't add the connection.");
      setNote("");
      router.refresh();
    });

  const remove = (id: string) =>
    start(async () => {
      await deleteConnection(id);
      router.refresh();
    });

  return (
    <div className="space-y-6">
      <div>
        <h3 className="label mb-2">This source…</h3>
        {outgoing.length === 0 ? (
          <p className="text-sm text-faint">No connections yet.</p>
        ) : (
          <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
            {outgoing.map((c) => (
              <li key={c.id} className="flex items-start gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-muted">
                    <span className="font-hebrew text-ink">{me}</span> {RELATION_LABELS[c.relation].en}{" "}
                    <span className="font-hebrew text-faint">({RELATION_LABELS[c.relation].he})</span>
                  </p>
                  <div className="mt-0.5">{targetView(c)}</div>
                  {c.note && (
                    <p className="mt-1 text-sm" dir="auto">
                      {c.note}
                    </p>
                  )}
                </div>
                <button
                  className="rounded p-1.5 text-faint hover:bg-paper hover:text-danger"
                  onClick={() => remove(c.id)}
                  disabled={pending}
                  aria-label="Remove connection"
                  title="Remove connection"
                >
                  <Trash />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {incoming.length > 0 && (
        <div>
          <h3 className="label mb-2">Other sources about this one</h3>
          <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
            {incoming.map((c) => {
              const from = sources.find((s) => s.id === c.fromSourceId);
              if (!from) return null;
              return (
                <li key={c.id} className="px-4 py-3">
                  <Link
                    href={`/shiur/${shiurId}/source/${from.id}`}
                    className="font-hebrew text-lg underline-offset-4 hover:underline"
                    dir="rtl"
                  >
                    {sourceTitle(from)}
                  </Link>{" "}
                  <span className="text-sm text-muted">
                    {RELATION_LABELS[c.relation].en} this source{" "}
                    <span className="font-hebrew text-faint">({RELATION_LABELS[c.relation].he})</span>
                  </span>
                  {c.note && (
                    <p className="mt-1 text-sm" dir="auto">
                      {c.note}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="rounded-lg border border-dashed border-line-strong p-4">
        <h3 className="label mb-3">Add a connection</h3>
        {passages.length === 0 && others.length === 0 ? (
          <p className="text-sm text-muted">Save a Gemara passage or add another source first.</p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <span className="font-hebrew shrink-0 text-lg">{me}</span>
              <select
                value={relation}
                onChange={(e) => setRelation(e.target.value as Relation)}
                className="field !py-2 text-sm sm:!w-auto"
                aria-label="Relationship"
              >
                {RELATION_ORDER.map((r) => (
                  <option key={r} value={r}>
                    {RELATION_LABELS[r].en} · {RELATION_LABELS[r].he}
                  </option>
                ))}
              </select>
            </div>
            <select
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="field !py-2 text-sm"
              aria-label="Connects to"
            >
              {!target && <option value="">Choose…</option>}
              {passages.length > 0 && (
                <optgroup label="Gemara passages">
                  {passages.map((p) => (
                    <option key={p.id} value={`p:${p.id}`}>
                      {passageTitle(p)} — {snippet(p.textSnapshot, 6)}
                    </option>
                  ))}
                </optgroup>
              )}
              {others.length > 0 && (
                <optgroup label="Sources">
                  {others.map((s) => (
                    <option key={s.id} value={`s:${s.id}`}>
                      {sourceTitle(s)}
                      {s.dibburHamaschil ? ` — ד״ה ${s.dibburHamaschil}` : ""}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              dir="auto"
              placeholder="Short note (optional) — e.g. the Rashba's answer is a chakira"
              className="field !py-2 text-sm"
              maxLength={500}
            />
            {error && <p className="text-sm text-danger">{error}</p>}
            <button className="btn-primary" onClick={add} disabled={pending || !target}>
              Add connection
            </button>
          </div>
        )}
      </div>

      <div className="border-t border-line pt-6">
        {deleting ? (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span>
              Delete this source, its photos, notes and connections? This can&apos;t be undone.
              {sources.some((x) => x.parentSourceId === source.id) && (
                <span className="block text-muted">
                  The sources brought inside it will stay, moved up one level.
                </span>
              )}
            </span>
            <button
              className="btn-ghost !border-danger !text-danger"
              disabled={pending}
              onClick={() => start(async () => void (await deleteSource(source.id, true)))}
            >
              Delete
            </button>
            <button className="btn-text" onClick={() => setDeleting(false)}>
              Cancel
            </button>
          </div>
        ) : (
          <button className="btn-text hover:!text-danger" onClick={() => setDeleting(true)}>
            <Trash /> Delete this source
          </button>
        )}
      </div>
    </div>
  );
}
