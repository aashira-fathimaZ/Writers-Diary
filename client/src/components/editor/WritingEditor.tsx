import { useEffect, useRef, useState } from "react";

import {
  useEditor,
  EditorContent,
} from "@tiptap/react";
import type { JSONContent } from "@tiptap/react";

import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import TextAlign from "@tiptap/extension-text-align";

import {
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  List,
  ListOrdered,
  Quote,
  Undo2,
  Redo2,
  Save,
} from "lucide-react";

import axios from "axios";

import { saveDocumentContent } from "../../services/documents";
import {
  saveRecovery,
  removeRecovery,
  removeReviewedRecovery,
  findRecoveries,
} from "../../services/recovery";

import type { RecoveryDraft } from "../../services/recovery";
import type { StoryDocument } from "../../types";

import "../../styles/editor.css";


interface Props {
  userId: string;
  projectId: string;
  document: StoryDocument;
  onSaved: (document: StoryDocument) => void;
  onDirtyChange: (dirty: boolean) => void;
}


function WritingEditor({
  userId,
  projectId,
  document,
  onSaved,
  onDirtyChange,
}: Props) {

  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const [wordCount, setWordCount] = useState(
    document.word_count
  );

  const [error, setError] = useState("");

  const versionRef = useRef(document.version);
  const changeRef = useRef(0);
  const savingRef = useRef(false);
  const reviewedSourceRef = useRef<RecoveryDraft | null>(null);

  const [editNumber, setEditNumber] = useState(0);

  const [characterCount, setCharacterCount] = useState(0);

  const mountedRef = useRef(false);

  const lastSavedChangeRef = useRef(0);

  const AUTOSAVE_DELAY = 1500;

  const [recoveryId] = useState(
    () => crypto.randomUUID()
  );

  const [recoveries, setRecoveries] = useState<
    RecoveryDraft[]
  >([]);

  const [recoveryReady, setRecoveryReady] =
    useState(false);

  const [recoveryWarning, setRecoveryWarning] =
    useState("");

  const [reviewRequired, setReviewRequired] =
    useState(false);

  const recoveryQueue = useRef<Promise<void>>(
    Promise.resolve()
  );

  function queueRecovery(
    action: () => Promise<void>
  ) {
    recoveryQueue.current = recoveryQueue.current
      .then(action)
      .catch(() => {
        if (mountedRef.current) {
          setRecoveryWarning(
            "Local recovery is unavailable. Keep a separate copy of your writing."
          );
        }
      });
  }

  function persistRecovery(content: JSONContent) {
    const draft: RecoveryDraft = {
      id: recoveryId,
      userId,
      projectId,
      manuscriptId: document.manuscript_id,
      documentId: document.id,
      baseVersion: versionRef.current,
      content,
      updatedAt: new Date().toISOString(),
    };

    queueRecovery(() => saveRecovery(draft));
  }

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadRecovery() {
      try {
        const drafts = await findRecoveries(
          userId,
          projectId,
          document.manuscript_id,
          document.id
        );

        if (!cancelled) {
          setRecoveries(
            drafts.filter(
              (draft) => draft.id !== recoveryId
            )
          );
        }
      } catch {
        if (!cancelled) {
          setRecoveryWarning(
            "Unable to access local recovery storage."
          );
        }
      } finally {
        if (!cancelled) {
          setRecoveryReady(true);
        }
      }
    }

    void loadRecovery();

    return () => {
      cancelled = true;
    };
  }, [
    userId,
    projectId,
    document.id,
    document.manuscript_id,
    recoveryId,
  ]);

  const editor = useEditor({
    extensions: [
      StarterKit,

      Placeholder.configure({
        placeholder: "Once upon a time...",
      }),

      TextAlign.configure({
        types: ["heading", "paragraph"],
      }),
    ],

    content: document.content,

    editorProps: {
      attributes: {
        class: "writing-surface",
        "aria-label": "Manuscript editor",
        spellcheck: "true",
      },
    },

    onCreate: ({ editor }) => {
      const text = editor.getText();

      setCharacterCount(text.length);

      setWordCount(
        text.trim() ? text.trim().split(/\s+/).length : 0
      );
    },

    onUpdate: ({ editor }) => {
      const text = editor.getText();

      setCharacterCount(text.length);

      setWordCount(
        text.trim() ? text.trim().split(/\s+/).length : 0
      );

      changeRef.current += 1;

      setEditNumber(changeRef.current);

      setDirty(true);
      onDirtyChange(true);

      persistRecovery(editor.getJSON());
    },
  });


  async function handleSave() {
    if (!recoveryReady || recoveries.length > 0) {
      return;
    }

    if (
      !editor ||
      editor.isDestroyed ||
      !mountedRef.current ||
      savingRef.current ||
      changeRef.current === lastSavedChangeRef.current
    ) {
      return;
    }

    savingRef.current = true;

    setSaving(true);
    setError("");

    const savedChange = changeRef.current;
    const content = editor.getJSON();
    const expectedVersion = versionRef.current;

    try {
      const result = await saveDocumentContent(
        document.id,
        content,
        expectedVersion
      );

      versionRef.current = result.version;
      lastSavedChangeRef.current = savedChange;

      // Update the cache for the document that was saved.
      onSaved(result);

      if (!mountedRef.current) return;

      // The writer may have continued typing during the request.
      if (changeRef.current === savedChange) {
        const reviewed = reviewedSourceRef.current;
        reviewedSourceRef.current = null;

        queueRecovery(async () => {
          if (reviewed) {
            await removeReviewedRecovery(reviewed);
          }
          await removeRecovery(recoveryId);
        });

        if (mountedRef.current) {
          setDirty(false);
          onDirtyChange(false);
          setReviewRequired(false);
        }
      } else if (
        mountedRef.current &&
        !editor.isDestroyed
      ) {
        persistRecovery(editor.getJSON());
      }
    } catch (err) {
      if (!mountedRef.current) return;

      if (
        axios.isAxiosError(err) &&
        err.response?.status === 409
      ) {
        setError(
          "Another session saved a newer version. Copy your unsaved writing before reloading."
        );
      } else if (
        axios.isAxiosError(err) &&
        err.response?.status === 401
      ) {
        setError(
          "Your session has expired. Copy your writing before signing in again."
        );
      } else {
        setError(
          "Your changes could not be saved. Check your connection and press Save to retry."
        );
      }
    } finally {
      savingRef.current = false;

      if (mountedRef.current) {
        setSaving(false);
      }
    }
  }


  const saveFunctionRef = useRef(handleSave);

  useEffect(() => {
    saveFunctionRef.current = handleSave;
  });

  useEffect(() => {
    if (
      !editor ||
      !dirty ||
      saving ||
      error ||
      !recoveryReady ||
      recoveries.length > 0 ||
      reviewRequired
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      void saveFunctionRef.current();
    }, AUTOSAVE_DELAY);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    editor,
    dirty,
    saving,
    error,
    editNumber,
    recoveryReady,
    recoveries.length,
    reviewRequired,
  ]);


  useEffect(() => {

    function warnBeforeLeaving(event: BeforeUnloadEvent) {

      if (!dirty) return;

      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener(
      "beforeunload",
      warnBeforeLeaving
    );

    return () => {
      window.removeEventListener(
        "beforeunload",
        warnBeforeLeaving
      );
    };

  }, [dirty]);


  useEffect(() => {

    function handleKeyboard(event: KeyboardEvent) {

      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "s"
      ) {
        event.preventDefault();
        void handleSave();
      }
    }

    window.addEventListener("keydown", handleKeyboard);

    return () => {
      window.removeEventListener("keydown", handleKeyboard);
    };
  });


  async function recoverDraft(draft: RecoveryDraft) {
    if (!editor) return;

    const versionChanged =
      draft.baseVersion !== versionRef.current;

    if (
      versionChanged &&
      !window.confirm(
        "The server version has changed. Load the local copy for review? Nothing will be saved to the server automatically."
      )
    ) {
      return;
    }

    try {
      await saveRecovery({
        ...draft,
        id: recoveryId,
        updatedAt: new Date().toISOString(),
      });

      setReviewRequired(true);

      editor.commands.setContent(draft.content, {
        emitUpdate: true,
        errorOnInvalidContent: true,
      });

      reviewedSourceRef.current = draft;

      setRecoveries([]);

      setError("");
    } catch {
      setRecoveryWarning(
        "Recovery failed. Your original local copy has been retained."
      );
    }
  }

  async function discardRecovery(draft: RecoveryDraft) {
    const confirmed = window.confirm(
      "Delete this local recovery copy permanently? This will not change your saved manuscript."
    );

    if (!confirmed) return;

    try {
      await removeRecovery(draft.id);

      setRecoveries((previous) =>
        previous.filter((item) => item.id !== draft.id)
      );
    } catch {
      setRecoveryWarning(
        "Unable to remove the local recovery copy."
      );
    }
  }


  if (!editor || !recoveryReady) {
    return <p>Preparing your manuscript...</p>;
  }

  if (recoveries.length > 0) {
    return (
      <section className="flex flex-1 items-center justify-center overflow-auto p-8">
        <div className="w-full max-w-xl rounded-2xl border p-8 shadow-sm">

          <h2 className="mb-4 font-serif text-3xl">
            We found unsaved writing
          </h2>

          <p className="mb-6">
            A local copy of this chapter exists on this device.
            It may also belong to another open tab.
          </p>

          {recoveries.map((draft) => (
            <div
              key={draft.id}
              className="mb-5 rounded-xl border p-4"
            >
              <p className="mb-2 font-semibold">
                {document.title}
              </p>

              <p className="mb-2 text-sm">
                {new Date(
                  draft.updatedAt
                ).toLocaleString()}
              </p>

              <p className="mb-4 text-sm">
                Local base version {draft.baseVersion}
                {" · "}
                Server version {document.version}
              </p>

              <div className="flex flex-wrap gap-3">

                <button
                  type="button"
                  className="primary-button"
                  onClick={() => void recoverDraft(draft)}
                >
                  Recover writing
                </button>

                <button
                  type="button"
                  className="rounded-lg border px-4 py-2"
                  onClick={() =>
                    void discardRecovery(draft)
                  }
                >
                  Delete local copy
                </button>

              </div>
            </div>
          ))}

          <button
            type="button"
            className="underline"
            onClick={() => setRecoveries([])}
          >
            Continue with saved version
          </button>

          {recoveryWarning && (
            <p role="alert" className="mt-4 text-red-600">
              {recoveryWarning}
            </p>
          )}

        </div>
      </section>
    );
  }


  return (
    <div className="editor-layout">

      <section className="editor-center">

        {recoveryWarning && (
          <div
            role="alert"
            className="bg-amber-100 px-5 py-3 text-sm text-amber-950"
          >
            {recoveryWarning}
          </div>
        )}

        {reviewRequired && (
          <div
            role="status"
            className="bg-amber-100 px-5 py-3 text-sm text-amber-950"
          >
            Recovered writing loaded. Review your changes and
            press Save to update the server version.
          </div>
        )}

        <div className="editor-toolbar">

          <button
            title="Undo"
            onClick={() =>
              editor.chain().focus().undo().run()
            }
          >
            <Undo2 size={18} />
          </button>

          <button
            title="Redo"
            onClick={() =>
              editor.chain().focus().redo().run()
            }
          >
            <Redo2 size={18} />
          </button>

          <span
            aria-live="polite"
            className="editor-save-status"
          >
            {saving
              ? "Saving..."
              : error
                ? "Save failed"
                : dirty
                  ? "Unsaved changes"
                  : "Saved"}
          </span>

          <button
            className="primary-button editor-save"
            disabled={!dirty || saving}
            onClick={handleSave}
          >
            <Save size={16} />
            Save
          </button>

        </div>


        {error && (
          <p className="editor-error" role="alert">
            {error}
          </p>
        )}


        <div className="editor-scroll">

          <div className="manuscript-paper">

            <h1 className="chapter-heading">
              {document.title}
            </h1>

            <div className="chapter-ornament">
              ❦
            </div>

            <EditorContent editor={editor} />

          </div>

        </div>


        <footer className="editor-footer">

          <span>{wordCount.toLocaleString()} words</span>

          <span>
            {characterCount.toLocaleString()} characters
          </span>

          <span>
            Version {versionRef.current}
          </span>

        </footer>

      </section>


      <aside className="format-panel">

        <h2>Formatting</h2>

        <div className="format-section">

          <p>Text style</p>

          <div className="format-buttons">

            <button
              title="Bold"
              onClick={() =>
                editor.chain().focus().toggleBold().run()
              }
            >
              <Bold size={19} />
            </button>

            <button
              title="Italic"
              onClick={() =>
                editor.chain().focus().toggleItalic().run()
              }
            >
              <Italic size={19} />
            </button>

            <button
              title="Underline"
              onClick={() =>
                editor.chain().focus().toggleUnderline().run()
              }
            >
              <Underline size={19} />
            </button>

          </div>

        </div>


        <div className="format-section">

          <p>Paragraph</p>

          <div className="format-buttons">

            <button
              title="Align left"
              onClick={() =>
                editor.chain().focus()
                  .setTextAlign("left").run()
              }
            >
              <AlignLeft size={19} />
            </button>

            <button
              title="Align center"
              onClick={() =>
                editor.chain().focus()
                  .setTextAlign("center").run()
              }
            >
              <AlignCenter size={19} />
            </button>

            <button
              title="Align right"
              onClick={() =>
                editor.chain().focus()
                  .setTextAlign("right").run()
              }
            >
              <AlignRight size={19} />
            </button>

          </div>

        </div>


        <div className="format-section">

          <p>Headings</p>

          <div className="format-buttons">

            <button
              onClick={() =>
                editor.chain().focus()
                  .toggleHeading({ level: 1 }).run()
              }
            >
              H1
            </button>

            <button
              onClick={() =>
                editor.chain().focus()
                  .toggleHeading({ level: 2 }).run()
              }
            >
              H2
            </button>

            <button
              onClick={() =>
                editor.chain().focus()
                  .setParagraph().run()
              }
            >
              ¶
            </button>

          </div>

        </div>


        <div className="format-section">

          <p>Lists and quotes</p>

          <div className="format-buttons">

            <button
              title="Bullet list"
              onClick={() =>
                editor.chain().focus()
                  .toggleBulletList().run()
              }
            >
              <List size={19} />
            </button>

            <button
              title="Numbered list"
              onClick={() =>
                editor.chain().focus()
                  .toggleOrderedList().run()
              }
            >
              <ListOrdered size={19} />
            </button>

            <button
              title="Quote"
              onClick={() =>
                editor.chain().focus()
                  .toggleBlockquote().run()
              }
            >
              <Quote size={19} />
            </button>

          </div>

        </div>


        <div className="format-decoration">
          ❦
        </div>

      </aside>

    </div>
  );
}

export default WritingEditor;