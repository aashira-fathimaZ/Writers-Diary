import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { X, Check } from "lucide-react";

import BookCover, { covers } from "./BookCover";
import type { Project, ProjectInput } from "../types";

interface Props {
  project?: Project;
  onClose: () => void;
  onSave: (data: ProjectInput) => Promise<void>;
}

function ProjectModal({ project, onClose, onSave }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [title, setTitle] = useState(project?.title ?? "");
  const [genre, setGenre] = useState(project?.genre ?? "");
  const [description, setDescription] = useState(
    project?.description ?? ""
  );
  const [coverId, setCoverId] = useState(project?.cover_id ?? 0);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;

    dialog?.showModal();

    return () => dialog?.close();
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    if (busy || !title.trim()) return;

    setBusy(true);
    setError("");

    try {
      await onSave({
        title: title.trim(),
        genre: genre.trim() || null,
        description: description.trim() || null,
        cover_id: coverId,
      });

      onClose();
    } catch {
      setError("Unable to save your story. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="project-modal"
      aria-labelledby="modal-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div className="modal-header">
        <h2 id="modal-title">
          {project ? "Edit your story" : "Begin a new story"}
        </h2>

        <button
          onClick={onClose}
          disabled={busy}
          aria-label="Close"
        >
          <X />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="project-form">
        <label>
          Story title

          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Give your story a name"
            maxLength={255}
            required
          />
        </label>

        <label>
          Genre

          <input
            value={genre}
            onChange={(e) => setGenre(e.target.value)}
            placeholder="Fantasy, romance, mystery..."
            maxLength={100}
          />
        </label>

        <label>
          Synopsis

          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is your story about?"
            rows={4}
            maxLength={10000}
          />
        </label>

        <fieldset>
          <legend>Choose a cover</legend>

          <div className="cover-picker">
            {covers.map((cover) => (
              <button
                key={cover.id}
                type="button"
                title={cover.name}
                aria-label={cover.name}
                aria-pressed={coverId === cover.id}
                className={
                  coverId === cover.id
                    ? "cover-option selected"
                    : "cover-option"
                }
                onClick={() => setCoverId(cover.id)}
              >
                <BookCover
                  title=""
                  coverId={cover.id}
                  miniature
                />

                {coverId === cover.id && (
                  <span className="cover-check">
                    <Check size={14} />
                  </span>
                )}
              </button>
            ))}
          </div>
        </fieldset>

        {error && (
          <p role="alert" className="library-error">
            {error}
          </p>
        )}

        <div className="modal-actions">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="primary-button"
            disabled={busy || !title.trim()}
          >
            {busy
              ? "Saving..."
              : project
              ? "Save changes"
              : "Create story"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export default ProjectModal;