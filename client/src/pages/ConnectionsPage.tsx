import { useState } from "react";
import type { FormEvent } from "react";
import axios from "axios";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";

import ConnectionGraph from "../components/ConnectionGraph";
import ThemeSelector from "../components/ThemeSelector";
import { listEntries } from "../services/worldEntries";
import type { WorldEntry } from "../services/worldEntries";
import {
  deleteRelationship,
  listRelationships,
  saveRelationship,
} from "../services/worldRelationships";
import type {
  RelationshipInput,
  RelationshipKind,
  WorldRelationship,
} from "../services/worldRelationships";

const fieldClass =
  "w-full min-w-0 rounded-lg border border-[var(--border)] " +
  "bg-[var(--surface)] px-3 py-2 text-[var(--text)]";

const panelClass =
  "grid gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5";

function describeError(error: unknown) {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail;
    if (typeof detail === "string") return detail;
    if (error.response?.status === 422) return "Check the entries, type, and label.";
    if (error.response?.status === 401) return "Your session has expired. Sign in again.";
  }
  return "Couldn’t confirm the request. Refresh the connections and try again.";
}

export default function ConnectionsPage({ userId }: { userId: string }) {
  const { projectId } = useParams();
  if (!projectId) return <Link to="/library">Return to bookshelf</Link>;

  return (
    <ConnectionsWorkspace
      key={`${userId}:${projectId}`}
      projectId={projectId}
      userId={userId}
    />
  );
}

function ConnectionsWorkspace({
  projectId,
  userId,
}: {
  projectId: string;
  userId: string;
}) {
  const queryClient = useQueryClient();
  const edgeKey = ["world-relationships", userId, projectId] as const;

  const entriesQuery = useQuery({
    queryKey: ["world-entries", userId, projectId],
    queryFn: () => listEntries(projectId),
    retry: false,
    refetchOnMount: "always",
  });

  const edgesQuery = useQuery({
    queryKey: edgeKey,
    queryFn: () => listRelationships(projectId),
    retry: false,
    refetchOnMount: "always",
  });

  const [family, setFamily] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [form, setForm] = useState<"new" | WorldRelationship | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const entries = entriesQuery.data ?? [];
  const relationships = edgesQuery.data ?? [];
  const names = new Map(entries.map((entry) => [entry.id, entry.name]));
  const selected = entries.find((entry) => entry.id === selectedId);
  const listed = family
    ? relationships.filter((edge) => edge.kind === "parent_of")
    : relationships;

  function openForm(next: "new" | WorldRelationship) {
    setError("");
    setMessage("");
    setForm(next);
  }

  async function refresh() {
    await Promise.all([entriesQuery.refetch(), edgesQuery.refetch()]);
  }

  async function save(input: RelationshipInput) {
    if (!form || busy) return;
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const saved = await saveRelationship(
        projectId,
        input,
        form === "new" ? undefined : form.id
      );

      queryClient.setQueryData<WorldRelationship[]>(edgeKey, (old = []) => [
        ...old.filter((edge) => edge.id !== saved.id),
        saved,
      ]);

      setForm(null);
      setMessage("Connection saved.");
      await queryClient.invalidateQueries({ queryKey: edgeKey, exact: true });
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(edge: WorldRelationship) {
    if (busy) return;

    const source = names.get(edge.source_entry_id) ?? "entry";
    const target = names.get(edge.target_entry_id) ?? "entry";
    if (!window.confirm(`Remove “${source} → ${edge.label} → ${target}”?`)) return;

    setBusy(true);
    setError("");
    setMessage("");

    try {
      await deleteRelationship(projectId, edge.id);
      queryClient.setQueryData<WorldRelationship[]>(edgeKey, (old = []) =>
        old.filter((item) => item.id !== edge.id)
      );
      setMessage("Connection removed. Both entries are still in your world.");
      await queryClient.invalidateQueries({ queryKey: edgeKey, exact: true });
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  const loadError = entriesQuery.error ?? edgesQuery.error;
  const ready = entriesQuery.isSuccess && edgesQuery.isSuccess;

  return (
    <main className="min-h-screen bg-[var(--background)] text-[var(--text)]">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] bg-[var(--surface)] px-6 py-4">
        <Link to={`/projects/${projectId}`}>← Workspace</Link>
        <ThemeSelector />
      </header>

      <section className="mx-auto grid max-w-6xl gap-5 px-5 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl">Connections</h1>
          <Link className="underline" to={`/projects/${projectId}/world-building`}>
            Open world entries
          </Link>
        </div>

        {loadError && (
          <div role="alert">
            <p>{describeError(loadError)}</p>
            <button className="underline" onClick={() => void refresh()}>
              Try again
            </button>
          </div>
        )}

        {!loadError && !ready && <p role="status">Loading connections…</p>}
        {message && <p role="status">{message}</p>}
        {error && <p role="alert" className="text-[var(--danger)]">{error}</p>}

        {ready && (
          <>
            <div className="flex flex-wrap items-center gap-4">
              <label className="grid gap-1">
                View
                <select
                  className={fieldClass}
                  value={family ? "family" : "all"}
                  disabled={busy || form !== null}
                  onChange={(event) => {
                    setFamily(event.target.value === "family");
                    setSelectedId("");
                  }}
                >
                  <option value="all">All connections</option>
                  <option value="family">Family tree</option>
                </select>
              </label>

              {!form && (
                <button
                  className="primary-button"
                  disabled={busy || entries.filter(
                    (entry) => !family || entry.kind === "character"
                  ).length < 2}
                  onClick={() => openForm("new")}
                >
                  + Add connection
                </button>
              )}
            </div>

            {form && (
              <RelationshipForm
                key={form === "new" ? "new" : form.id}
                entries={entries}
                original={form === "new" ? undefined : form}
                familyView={family}
                busy={busy}
                onSave={save}
                onCancel={() => {
                  setForm(null);
                  setError("");
                }}
              />
            )}

            <ConnectionGraph
              entries={entries}
              relationships={relationships}
              family={family}
              onOpen={setSelectedId}
            />

            {selected && (
              <article className={panelClass}>
                <h2 className="text-xl">{selected.name}</h2>
                <p className="text-sm text-[var(--muted)]">{selected.kind}</p>
                {selected.summary && <p>{selected.summary}</p>}
                {selected.notes && (
                  <details>
                    <summary>Notes</summary>
                    <p className="mt-2 whitespace-pre-wrap">{selected.notes}</p>
                  </details>
                )}
              </article>
            )}

            <section className={panelClass}>
              <h2 className="text-xl">{family ? "Family relationships" : "Relationships"}</h2>

              {listed.length === 0 && (
                <p>
                  {family
                    ? "Choose two characters to add the first parent–child connection."
                    : "Choose two world entries to add the first connection."}
                </p>
              )}

              {listed.map((edge) => (
                <div key={edge.id} className="flex flex-wrap items-center gap-3">
                  <span className="flex-1">
                    {names.get(edge.source_entry_id) ?? "Unknown entry"}
                    {" → "}{edge.label}{" → "}
                    {names.get(edge.target_entry_id) ?? "Unknown entry"}
                  </span>
                  <button
                    className="underline"
                    disabled={busy || form !== null}
                    onClick={() => openForm(edge)}
                  >
                    Edit
                  </button>
                  <button
                    className="text-[var(--danger)] underline"
                    disabled={busy || form !== null}
                    onClick={() => void remove(edge)}
                  >
                    Delete
                  </button>
                </div>
              ))}
            </section>
          </>
        )}
      </section>
    </main>
  );
}

interface FormProps {
  entries: WorldEntry[];
  original?: WorldRelationship;
  familyView: boolean;
  busy: boolean;
  onSave: (input: RelationshipInput) => Promise<void>;
  onCancel: () => void;
}

function RelationshipForm({
  entries, original, familyView, busy, onSave, onCancel,
}: FormProps) {
  const [kind, setKind] = useState<RelationshipKind>(
    original?.kind ?? (familyView ? "parent_of" : "general")
  );
  const [source, setSource] = useState(original?.source_entry_id ?? "");
  const [target, setTarget] = useState(original?.target_entry_id ?? "");
  const [label, setLabel] = useState(
    original?.kind === "general" ? original.label : ""
  );

  const isParent = kind === "parent_of";
  const choices = entries.filter((entry) => !isParent || entry.kind === "character");
  const targets = choices.filter((entry) => entry.id !== source);

  const valid =
    choices.some((entry) => entry.id === source) &&
    targets.some((entry) => entry.id === target) &&
    (isParent || label.trim().length > 0);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || busy) return;

    void onSave({
      source_entry_id: source,
      target_entry_id: target,
      kind,
      ...(isParent ? {} : { label: label.trim() }),
    });
  }

  return (
    <form className={panelClass} onSubmit={submit}>
      <h2 className="text-xl">{original ? "Edit connection" : "New connection"}</h2>

      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1">
          Connection type
          <select
            className={fieldClass}
            value={kind}
            disabled={familyView}
            onChange={(event) => {
              setKind(event.target.value as RelationshipKind);
              setSource("");
              setTarget("");
            }}
          >
            <option value="general">General</option>
            <option value="parent_of">Parent of</option>
          </select>
        </label>

        {!isParent && (
          <label className="grid gap-1">
            Relationship label
            <input
              className={fieldClass}
              value={label}
              maxLength={100}
              placeholder="lives in"
              onChange={(event) => setLabel(event.target.value)}
              required
            />
          </label>
        )}

        <label className="grid gap-1">
          {isParent ? "Parent" : "From"}
          <select
            className={fieldClass}
            value={source}
            required
            onChange={(event) => {
              setSource(event.target.value);
              if (event.target.value === target) setTarget("");
            }}
          >
            <option value="">Choose an entry</option>
            {choices.map((entry) => (
              <option key={entry.id} value={entry.id}>{entry.name}</option>
            ))}
          </select>
        </label>

        <label className="grid gap-1">
          {isParent ? "Child" : "To"}
          <select
            className={fieldClass}
            value={target}
            required
            onChange={(event) => setTarget(event.target.value)}
          >
            <option value="">Choose an entry</option>
            {targets.map((entry) => (
              <option key={entry.id} value={entry.id}>{entry.name}</option>
            ))}
          </select>
        </label>

        <div className="flex items-center gap-4 sm:col-span-2">
          <button className="primary-button" type="submit" disabled={!valid || busy}>
            {busy ? "Saving…" : "Save connection"}
          </button>
          <button type="button" className="underline" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </fieldset>
    </form>
  );
}