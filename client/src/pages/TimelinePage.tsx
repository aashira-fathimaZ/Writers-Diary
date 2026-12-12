import { useRef, useState } from "react";
import type { FormEvent } from "react";
import axios from "axios";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";

import ThemeSelector from "../components/ThemeSelector";
import {
  createEvent,
  deleteEvent,
  listEvents,
  moveEvent,
  updateEvent,
} from "../services/timeline";
import type {
  MoveDirection,
  TimelineEvent,
  TimelineInput,
} from "../services/timeline";

const fieldClass =
  "w-full min-w-0 rounded-lg border border-[var(--border)] " +
  "bg-[var(--surface)] px-3 py-2 text-[var(--text)]";

const panelClass =
  "rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5";

const actionClass =
  "rounded px-2 py-1 text-[var(--accent)] underline " +
  "disabled:cursor-default disabled:opacity-40";

type EditorState = { mode: "new" } | { mode: "edit"; event: TimelineEvent };

function describeError(error: unknown) {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;

    if (status === 401) return "Your session has expired. Sign in again.";
    if (status === 404) return "This project or event is unavailable.";
    if (status === 422) return "Check the title and the lengths of your labels.";

    const detail = error.response?.data?.detail;
    if (typeof detail === "string") return detail;
  }

  return "Couldn’t confirm the request. Check your connection and refresh the timeline.";
}

export default function TimelinePage({ userId }: { userId: string }) {
  const { projectId } = useParams();

  if (!projectId) return <Link to="/library">Return to bookshelf</Link>;

  return (
    <TimelineWorkspace
      key={`${userId}:${projectId}`}
      userId={userId}
      projectId={projectId}
    />
  );
}

function TimelineWorkspace({
  userId,
  projectId,
}: {
  userId: string;
  projectId: string;
}) {
  const queryClient = useQueryClient();
  const queryKey = ["timeline-events", userId, projectId] as const;

  const timeline = useQuery({
    queryKey,
    queryFn: () => listEvents(projectId),
    retry: false,
  });

  const [editor, setEditor] = useState<EditorState | null>(null);
  const [busy, setBusy] = useState(false);
  const operationRunning = useRef(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function openEditor(next: EditorState) {
    setMessage("");
    setError("");
    setEditor(next);
  }

  async function perform(action: () => Promise<void>) {
    if (operationRunning.current) return;
    operationRunning.current = true;
    setBusy(true);
    setMessage("");
    setError("");

    try {
      // Prevent an older list request from replacing a newer mutation result.
      await queryClient.cancelQueries({ queryKey, exact: true });
      await action();
    } catch (err) {
      setError(describeError(err));
    } finally {
      operationRunning.current = false;
      setBusy(false);
    }
  }

  async function save(input: TimelineInput) {
    if (!editor) return;

    await perform(async () => {
      let saved: TimelineEvent;

      if (editor.mode === "new") {
        saved = await createEvent(projectId, input);
      } else {
        const old = editor.event;
        const changes: Partial<TimelineInput> = {};

        if (old.title !== input.title) changes.title = input.title;
        if (old.description !== input.description) changes.description = input.description;
        if (old.act_label !== input.act_label) changes.act_label = input.act_label;
        if (old.time_label !== input.time_label) changes.time_label = input.time_label;

        if (Object.keys(changes).length === 0) {
          setEditor(null);
          setMessage("No changes to save.");
          return;
        }

        saved = await updateEvent(projectId, old.id, changes);
      }

      queryClient.setQueryData<TimelineEvent[]>(queryKey, (old = []) =>
        [...old.filter((event) => event.id !== saved.id), saved].sort(
          (a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id)
        )
      );

      setEditor(null);
      setMessage(`Saved “${saved.title}”.`);
      await queryClient.invalidateQueries({ queryKey, exact: true });
    });
  }

  async function move(event: TimelineEvent, direction: MoveDirection) {
    await perform(async () => {
      const ordered = await moveEvent(projectId, event.id, direction);
      queryClient.setQueryData(queryKey, ordered);
      setMessage(`Moved “${event.title}” ${direction}.`);
    });
  }

  async function remove(event: TimelineEvent) {
    if (!window.confirm(`Delete “${event.title}” from this timeline?`)) return;

    await perform(async () => {
      await deleteEvent(projectId, event.id);
      queryClient.setQueryData<TimelineEvent[]>(queryKey, (old = []) =>
        old.filter((item) => item.id !== event.id)
      );
      setMessage(`Deleted “${event.title}”.`);
      await queryClient.invalidateQueries({ queryKey, exact: true });
    });
  }

  const events = timeline.data ?? [];

  return (
    <main className="min-h-screen bg-[var(--background)] text-[var(--text)]">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] bg-[var(--surface)] px-6 py-4">
        <Link to={`/projects/${projectId}`} className="text-[var(--accent)]">
          ← Workspace
        </Link>
        <ThemeSelector />
      </header>

      <section className="mx-auto grid max-w-4xl gap-5 px-5 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl">Story timeline</h1>

          {!editor && timeline.isSuccess && (
            <button
              type="button"
              className="primary-button"
              disabled={busy}
              onClick={() => openEditor({ mode: "new" })}
            >
              + Add event
            </button>
          )}
        </div>

        {message && <p role="status">{message}</p>}

        {error && (
          <div role="alert" className="text-[var(--danger)]">
            <p>{error}</p>
            <button
              type="button"
              className="underline"
              disabled={busy}
              onClick={() => void timeline.refetch()}
            >
              Refresh timeline
            </button>
          </div>
        )}

        {editor ? (
          <EventForm
            key={editor.mode === "new" ? "new" : editor.event.id}
            original={editor.mode === "edit" ? editor.event : undefined}
            busy={busy}
            onSave={save}
            onCancel={() => {
              setEditor(null);
              setError("");
            }}
          />
        ) : (
          <>
            {timeline.isPending && <p role="status">Loading timeline…</p>}

            {timeline.isError && (
              <div role="alert">
                <p>{describeError(timeline.error)}</p>
                <button
                  type="button"
                  className="underline"
                  onClick={() => void timeline.refetch()}
                >
                  Try again
                </button>
              </div>
            )}

            {timeline.isSuccess && events.length === 0 && (
              <p>Add the first event in your story.</p>
            )}

            {timeline.isSuccess && events.length > 0 && (
              <ol className="ml-2 grid gap-5 border-l-2 border-[var(--border)] pl-5">
                {events.map((event, index) => (
                  <li key={event.id} className={`relative ${panelClass}`}>
                    <span
                      aria-hidden="true"
                      className="absolute -left-[1.72rem] top-6 h-3 w-3 rounded-full bg-[var(--accent)]"
                    />

                    {(event.act_label || event.time_label) && (
                      <p className="mb-1 break-words text-sm text-[var(--muted)]">
                        {[event.act_label, event.time_label].filter(Boolean).join(" · ")}
                      </p>
                    )}

                    <h2 className="break-words text-2xl">{event.title}</h2>

                    {event.description && (
                      <p className="mt-2 whitespace-pre-wrap break-words">
                        {event.description}
                      </p>
                    )}

                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className={actionClass}
                        disabled={busy || index === 0}
                        aria-label={`Move ${event.title} up`}
                        onClick={() => void move(event, "up")}
                      >
                        ↑ Up
                      </button>
                      <button
                        type="button"
                        className={actionClass}
                        disabled={busy || index === events.length - 1}
                        aria-label={`Move ${event.title} down`}
                        onClick={() => void move(event, "down")}
                      >
                        ↓ Down
                      </button>
                      <button
                        type="button"
                        className={actionClass}
                        disabled={busy}
                        aria-label={`Edit ${event.title}`}
                        onClick={() => openEditor({ mode: "edit", event })}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="rounded px-2 py-1 text-[var(--danger)] underline"
                        disabled={busy}
                        aria-label={`Delete ${event.title}`}
                        onClick={() => void remove(event)}
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </section>
    </main>
  );
}

interface FormProps {
  original?: TimelineEvent;
  busy: boolean;
  onSave: (input: TimelineInput) => Promise<void>;
  onCancel: () => void;
}

function EventForm({ original, busy, onSave, onCancel }: FormProps) {
  const [title, setTitle] = useState(original?.title ?? "");
  const [act, setAct] = useState(original?.act_label ?? "");
  const [time, setTime] = useState(original?.time_label ?? "");
  const [description, setDescription] = useState(original?.description ?? "");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !title.trim()) return;

    void onSave({
      title: title.trim(),
      act_label: act.trim() || null,
      time_label: time.trim() || null,
      description: description.trim() || null,
    });
  }

  return (
    <form className={panelClass} onSubmit={submit}>
      <h2 className="mb-4 text-2xl">{original ? "Edit event" : "New event"}</h2>

      <fieldset className="grid gap-4" disabled={busy}>
        <label className="grid gap-1">
          Event title
          <input
            className={fieldClass}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={255}
            required
            autoFocus
          />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1">
            Act (optional)
            <input
              className={fieldClass}
              value={act}
              onChange={(event) => setAct(event.target.value)}
              maxLength={100}
              placeholder="Act I"
            />
          </label>

          <label className="grid gap-1">
            Story time (optional)
            <input
              className={fieldClass}
              value={time}
              onChange={(event) => setTime(event.target.value)}
              maxLength={120}
              placeholder="Before dawn"
            />
          </label>
        </div>

        <label className="grid gap-1">
          Description (optional)
          <textarea
            className={fieldClass}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={5}
          />
        </label>

        <div className="flex items-center gap-4">
          <button
            type="submit"
            className="primary-button"
            disabled={busy || !title.trim()}
          >
            {busy ? "Saving…" : "Save event"}
          </button>

          <button type="button" onClick={onCancel} className="underline">
            Cancel
          </button>
        </div>
      </fieldset>
    </form>
  );
}