"use client";

import { useState, useTransition } from "react";
import { deleteShiur } from "@/app/actions";
import { Trash } from "@/components/icons";

export function DeleteShiur({ id }: { id: string }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  if (!confirming)
    return (
      <button className="btn-text hover:!text-danger" onClick={() => setConfirming(true)}>
        <Trash /> Delete this shiur
      </button>
    );
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <span>Delete this day, its passages and notes? This can&apos;t be undone.</span>
      <button className="btn-ghost !border-danger !text-danger" disabled={pending} onClick={() => start(() => deleteShiur(id))}>
        {pending ? "Deleting…" : "Delete"}
      </button>
      <button className="btn-text" onClick={() => setConfirming(false)}>
        Cancel
      </button>
    </div>
  );
}
