import { useRef, useState } from "react";
import type { FormEvent } from "react";
import axios from "axios";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";

import ThemeSelector from "../components/ThemeSelector";
import {
  createIdea,
  deleteIdea,
  listIdeas,
  updateIdea,
} from "../services/ideas";
import type { IdeaInput, IdeaNote } from "../services/ideas";

const fieldClass =
  "w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] " +
  "px-3 py-2 text-[var(--text)]";

const cardClass =
  "grid gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5";

function errorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    if (status === 401) return "Your session has expired. Sign in again.";
    if (status === 404) return "This project or idea is unavailable.";
    if (status === 422) return "Enter a thought and keep the title within 255 characters.";
  }

  return "Couldn’t confirm the request. Refresh the list before trying again.";
}

function noteName(note: IdeaNote) {
  return note.title || note.body.split("\n")[0].slice(0, 70);
}

export default function IdeaDumpPage({ userId }: { userId: string }) {
  const { projectId } = useParams();

  if (!projectId) return <Link to="/library">Return to bookshelf</Link>;

  return (
    <IdeaWorkspace
      key={`${userId}:${projectId}`}
      userId={userId}
      projectId={projectId}
    />
  );
}

function IdeaWorkspace({
  userId,
  projectId,
}: {
  userId: string;
  projectId: string;
}) {
  const queryClient = useQueryClient();
  const queryKey = ["ideas", userId, projectId] as const;

  const ideas = useQuery({
    queryKey,
    queryFn: () => listIdeas(projectId),
    retry: false,
  });

  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<IdeaNote | null>(null);
  const [body, setBody] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const bodyField = useRef<HTMLTextAreaElement>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const notes = ideas.data ?? [];
  const term = search.trim().toLowerCase();
  const visible = notes.filter((note) =>
    `${note.title ?? ""}\n${note.body}`.toLowerCase().includes(term)
  );

  const hasDraft = editing
    ? body !== editing.body || title !== (editing.title ?? "")
    : Boolean(body.trim() || title.trim());

  function resetForm() {
    setEditing(null);
    setBody("");
    setTitle("");
    setError("");
  }

  function startEdit(note: IdeaNote) {
    if (editing?.id === note.id) {
      bodyField.current?.focus();
      return;
    }

    if (hasDraft && !window.confirm("Discard the unsaved form and open this idea?")) {
      return;
    }

    setEditing(note);
    setBody(note.body);
    setTitle(note.title ?? "");
    setError("");
    setMessage("");
    bodyField.current?.focus();
  }

  async function perform(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setMessage("");

    try {
      await queryClient.cancelQueries({ queryKey, exact: true });
      await action();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!body.trim() || busy) return;

    const input: IdeaInput = {
      body: body.trim(),
      title: title.trim() || null,
    };

    void perform(async () => {
      let saved: IdeaNote;

      if (editing) {
        const changes: Partial<IdeaInput> = {};
        if (input.body !== editing.body) changes.body = input.body;
        if (input.title !== editing.title) changes.title = input.title;

        if (Object.keys(changes).length === 0) {
          resetForm();
          setMessage("No changes to save.");
          return;
        }

        saved = await updateIdea(projectId, editing.id, changes);
      } else {
        saved = await createIdea(projectId, input);
      }

      queryClient.setQueryData<IdeaNote[]>(queryKey, (old = []) => [
        saved,
        ...old.filter((note) => note.id !== saved.id),
      ]);

      resetForm();
      setMessage("Idea saved.");
      await queryClient.invalidateQueries({ queryKey, exact: true });
    });
  }

  function remove(note: IdeaNote) {
    if (busy || !window.confirm(`Delete “${noteName(note)}”?`)) return;

    void perform(async () => {
      await deleteIdea(projectId, note.id);

      queryClient.setQueryData<IdeaNote[]>(queryKey, (old = []) =>
        old.filter((item) => item.id !== note.id)
      );

      if (editing?.id === note.id) resetForm();
      setMessage("Idea deleted.");
      await queryClient.invalidateQueries({ queryKey, exact: true });
    });
  }

  return (
    <main className="min-h-screen bg-[var(--background)] text-[var(--text)]">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] bg-[var(--surface)] px-6 py-4">
        <Link to={`/projects/${projectId}`} className="text-[var(--accent)]">
          ← Workspace
        </Link>
        <ThemeSelector />
      </header>

      <section className="mx-auto grid max-w-4xl gap-6 px-5 py-8">
        <h1 className="text-3xl">Idea dump</h1>

        {ideas.isPending && <p role="status">Opening your ideas…</p>}

        {ideas.isError && (
          <div role="alert">
            <p>{errorMessage(ideas.error)}</p>
            <button
              type="button"
              className="underline"
              onClick={() => void ideas.refetch()}
            >
              Try again
            </button>
          </div>
        )}

        {message && <p role="status">{message}</p>}

        {error && (
          <div role="alert" className="text-[var(--danger)]">
            <p>{error}</p>
            <button
              type="button"
              className="underline"
              onClick={() => void ideas.refetch()}
            >
              Refresh list
            </button>
          </div>
        )}

        {ideas.isSuccess && (
          <>
            <form className={cardClass} onSubmit={submit}>
              <h2 className="text-xl">
                {editing ? "Edit idea" : "Capture an idea"}
              </h2>

              <fieldset disabled={busy} className="grid gap-3">
                <label className="grid gap-1">
                  Thought
                  <textarea
                    ref={bodyField}
                    className={fieldClass}
                    rows={4}
                    value={body}
                    onChange={(event) => setBody(event.target.value)}
                    placeholder="What if Mira forged the seal herself?"
                    required
                  />
                </label>

                <label className="grid gap-1">
                  Title (optional)
                  <input
                    className={fieldClass}
                    value={title}
                    maxLength={255}
                    onChange={(event) => setTitle(event.target.value)}
                  />
                </label>

                <div className="flex flex-wrap items-center gap-4">
                  <button
                    className="primary-button"
                    type="submit"
                    disabled={busy || !body.trim()}
                  >
                    {busy ? "Working…" : "Save idea"}
                  </button>

                  {editing && (
                    <button
                      type="button"
                      className="underline"
                      onClick={() => {
                        if (hasDraft && !window.confirm("Discard these edits?")) return;
                        resetForm();
                        setMessage("");
                      }}
                    >
                      Cancel edit
                    </button>
                  )}
                </div>
              </fieldset>
            </form>

            <label className="grid gap-1">
              Search ideas
              <input
                type="search"
                className={fieldClass}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search titles and thoughts"
              />
            </label>

            {visible.length === 0 && (
              <p>{notes.length ? "No ideas match this search." : "Your first idea goes here."}</p>
            )}

            <div className="grid items-start gap-4 md:grid-cols-2">
              {visible.map((note) => (
                <article key={note.id} className={cardClass}>
                  {note.title && <h2 className="break-words text-xl">{note.title}</h2>}

                  <p className="whitespace-pre-wrap break-words">{note.body}</p>

                  <small className="text-[var(--muted)]">
                    Edited{" "}
                    <time dateTime={note.updated_at}>
                      {new Date(note.updated_at).toLocaleString()}
                    </time>
                  </small>

                  <div className="flex gap-4">
                    <button
                      type="button"
                      className="text-[var(--accent)] underline"
                      disabled={busy}
                      aria-label={`Edit ${noteName(note)}`}
                      onClick={() => startEdit(note)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="text-[var(--danger)] underline"
                      disabled={busy}
                      aria-label={`Delete ${noteName(note)}`}
                      onClick={() => remove(note)}
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </section>
    </main>
  );
}