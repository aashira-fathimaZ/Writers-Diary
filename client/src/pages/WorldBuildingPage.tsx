import { useState } from "react";
import type { FormEvent } from "react";
import axios from "axios";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";

import ThemeSelector from "../components/ThemeSelector";
import {
  createEntry,
  deleteEntry,
  entryKinds,
  listEntries,
  updateEntry,
} from "../services/worldEntries";
import type {
  EntryInput,
  EntryKind,
  WorldEntry,
} from "../services/worldEntries";

const kindLabels: Record<EntryKind, string> = {
  character: "Character",
  place: "Place",
  group: "Group",
  item: "Item",
  lore: "Lore",
};

const fieldClass =
  "w-full rounded-lg border border-[var(--border)] " +
  "bg-[var(--surface)] px-3 py-2 text-[var(--text)]";

const cardClass =
  "rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5";

function errorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    switch (error.response?.status) {
      case 401:
        return "Your session has expired. Sign in again.";
      case 403:
        return "The server declined this request. Check your session and origin.";
      case 404:
        return "This project or entry is unavailable.";
      case 422:
        return "Check the entry type and name. Names must contain 1–255 characters.";
    }
  }
  return "Couldn’t confirm the request. Check your connection and refresh the list.";
}

type Action =
  | { type: "create" }
  | { type: "edit"; original: WorldEntry };

export default function WorldBuildingPage({ userId }: { userId: string }) {
  const { projectId } = useParams();

  if (!projectId) {
    return <Link to="/library">Return to bookshelf</Link>;
  }

  return (
    <WorldBuildingWorkspace
      key={`${userId}:${projectId}`}
      userId={userId}
      projectId={projectId}
    />
  );
}

function WorldBuildingWorkspace({
  userId,
  projectId,
}: {
  userId: string;
  projectId: string;
}) {
  const queryClient = useQueryClient();
  const queryKey = ["world-entries", userId, projectId] as const;

  const entriesQuery = useQuery({
    queryKey,
    queryFn: () => listEntries(projectId),
    retry: false,
  });

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<EntryKind | "all">("all");
  const [action, setAction] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const entries = entriesQuery.data ?? [];
  const term = search.trim().toLowerCase();

  const visible = entries.filter((entry) => {
    const matchesKind = filter === "all" || entry.kind === filter;
    const text = [entry.name, entry.summary, entry.notes]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return matchesKind && text.includes(term);
  });

  function start(next: Action) {
    setMessage("");
    setError("");
    setAction(next);
  }

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey, exact: true });
  }

  async function save(input: EntryInput) {
    if (!action || busy) return;
    setBusy(true);
    setError("");

    try {
      let saved: WorldEntry;

      if (action.type === "create") {
        saved = await createEntry(projectId, input);
      } else {
        const old = action.original;
        const changes: Partial<EntryInput> = {};

        if (old.kind !== input.kind) changes.kind = input.kind;
        if (old.name !== input.name) changes.name = input.name;
        if (old.summary !== input.summary) changes.summary = input.summary;
        if (old.notes !== input.notes) changes.notes = input.notes;

        if (Object.keys(changes).length === 0) {
          setAction(null);
          setMessage("No changes to save.");
          return;
        }

        saved = await updateEntry(projectId, old.id, changes);
      }

      queryClient.setQueryData<WorldEntry[]>(queryKey, (old = []) =>
        [...old.filter((entry) => entry.id !== saved.id), saved].sort(
          (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)
        )
      );

      setAction(null);
      setMessage(`Saved “${saved.name}”.`);
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(entry: WorldEntry) {
    if (busy || !window.confirm(`Delete “${entry.name}” from this project?`)) {
      return;
    }

    setBusy(true);
    setMessage("");
    setError("");

    try {
      await deleteEntry(projectId, entry.id);

      queryClient.setQueryData<WorldEntry[]>(queryKey, (old = []) =>
        old.filter((item) => item.id !== entry.id)
      );

      setMessage(`Deleted “${entry.name}”.`);
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[var(--background)] text-[var(--text)]">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] bg-[var(--surface)] px-6 py-4">
        <Link to={`/projects/${projectId}`} className="text-[var(--accent)]">
          ← Workspace
        </Link>
        <ThemeSelector />
      </header>

      <section className="mx-auto grid max-w-5xl gap-5 px-5 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl">World building</h1>

          {!action && entriesQuery.isSuccess && (
            <button
              type="button"
              className="primary-button"
              disabled={busy}
              onClick={() => start({ type: "create" })}
            >
              + New entry
            </button>
          )}
        </div>

        {message && <p role="status">{message}</p>}
        {error && <p role="alert" className="text-[var(--danger)]">{error}</p>}

        {action ? (
          <EntryForm
            original={action.type === "edit" ? action.original : undefined}
            busy={busy}
            onSave={save}
            onCancel={() => {
              setAction(null);
              setError("");
            }}
          />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
              <label className="grid gap-1">
                Search entries
                <input
                  type="search"
                  className={fieldClass}
                  placeholder="Find a name, detail, or note"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>

              <label className="grid gap-1">
                Type
                <select
                  className={fieldClass}
                  value={filter}
                  onChange={(event) =>
                    setFilter(event.target.value as EntryKind | "all")
                  }
                >
                  <option value="all">All types</option>
                  {entryKinds.map((kind) => (
                    <option key={kind} value={kind}>{kindLabels[kind]}</option>
                  ))}
                </select>
              </label>
            </div>

            {entriesQuery.isPending && <p role="status">Loading entries…</p>}

            {entriesQuery.isError && (
              <div role="alert">
                <p>{errorMessage(entriesQuery.error)}</p>
                <button
                  type="button"
                  className="underline"
                  onClick={() => void entriesQuery.refetch()}
                >
                  Try again
                </button>
              </div>
            )}

            {entriesQuery.isSuccess && visible.length === 0 && (
              <p>
                {entries.length === 0
                  ? "Your world is ready for its first entry."
                  : "No entries match this search and type."}
              </p>
            )}

            {entriesQuery.isSuccess && (
              <div className="grid items-start gap-4 md:grid-cols-2">
                {visible.map((entry) => (
                  <article key={entry.id} className={`${cardClass} grid gap-3`}>
                    <div>
                      <p className="text-sm text-[var(--muted)]">
                        {kindLabels[entry.kind]}
                      </p>
                      <h2 className="break-words text-2xl">{entry.name}</h2>
                    </div>

                    {entry.summary && (
                      <p className="whitespace-pre-wrap break-words">
                        {entry.summary}
                      </p>
                    )}

                    {entry.notes && (
                      <details>
                        <summary className="cursor-pointer">Notes</summary>
                        <p className="mt-2 whitespace-pre-wrap break-words">
                          {entry.notes}
                        </p>
                      </details>
                    )}

                    <div className="flex gap-4">
                      <button
                        type="button"
                        className="text-[var(--accent)] underline"
                        disabled={busy}
                        aria-label={`Edit ${entry.name}`}
                        onClick={() => start({ type: "edit", original: entry })}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="text-[var(--danger)] underline"
                        disabled={busy}
                        aria-label={`Delete ${entry.name}`}
                        onClick={() => void remove(entry)}
                      >
                        Delete
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}

function EntryForm({
  original,
  busy,
  onSave,
  onCancel,
}: {
  original?: WorldEntry;
  busy: boolean;
  onSave: (input: EntryInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(original?.name ?? "");
  const [kind, setKind] = useState<EntryKind>(original?.kind ?? "character");
  const [summary, setSummary] = useState(original?.summary ?? "");
  const [notes, setNotes] = useState(original?.notes ?? "");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !name.trim()) return;

    void onSave({
      kind,
      name: name.trim(),
      summary: summary.trim() || null,
      notes: notes.trim() || null,
    });
  }

  return (
    <form onSubmit={submit} className={`${cardClass} max-w-2xl`}>
      <h2 className="mb-4 text-2xl">
        {original ? `Edit ${original.name}` : "New world entry"}
      </h2>

      <fieldset disabled={busy} className="grid gap-4">
        <label className="grid gap-1">
          Name
          <input
            className={fieldClass}
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={255}
            autoFocus
          />
        </label>

        <label className="grid gap-1">
          Type
          <select
            className={fieldClass}
            value={kind}
            onChange={(event) => setKind(event.target.value as EntryKind)}
          >
            {entryKinds.map((value) => (
              <option key={value} value={value}>{kindLabels[value]}</option>
            ))}
          </select>
        </label>

        <label className="grid gap-1">
          Summary
          <textarea
            className={fieldClass}
            rows={2}
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
          />
        </label>

        <label className="grid gap-1">
          Notes
          <textarea
            className={fieldClass}
            rows={6}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </label>

        <div className="flex flex-wrap items-center gap-4">
          <button className="primary-button" disabled={!name.trim()} type="submit">
            {busy ? "Saving…" : "Save entry"}
          </button>
          <button type="button" className="underline" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </fieldset>
    </form>
  );
}