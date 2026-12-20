import { useState } from "react";

import { Link, useBlocker, useParams } from "react-router-dom";

import {
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import {
  ArrowLeft,
  FileText,
  Folder,
  Plus,
  Feather,
} from "lucide-react";

import WritingEditor from "../components/editor/WritingEditor";
import ThemeSelector from "../components/ThemeSelector";

import { useAuth } from "../hooks/useAuth";

import {
  getManuscripts,
  createManuscript,
} from "../services/manuscripts";

import {
  getDocuments,
  getDocument,
  createDocument,
  updateDocument,
} from "../services/documents";

import {
  outlineRows,
  nextPosition,
  allowedParents,
} from "../services/documentTree";

import type {
  DocumentSummary,
  DocumentType,
  StoryDocument,
} from "../types";

import "../styles/editor.css";

import DraftWordExportButton from "../components/editor/DraftWordExportButton";

function ManuscriptPage() {

  const { projectId } = useParams();
  const { user } = useAuth();

  const queryClient = useQueryClient();

  const [selectedDraft, setSelectedDraft] = useState("");
  const [selectedDocument, setSelectedDocument] = useState("");

  const [dirty, setDirty] = useState(false);
  const [historyBusy, setHistoryBusy] = useState(false);
  const blocker = useBlocker(dirty || historyBusy);

  const [error, setError] = useState("");
  const [outlineBusy, setBusy] = useState(false);
  const busy = outlineBusy || historyBusy;


  const draftsKey = [
    "manuscripts",
    user?.id,
    projectId,
  ];


  const draftsQuery = useQuery({
    queryKey: draftsKey,

    queryFn: () => getManuscripts(projectId!),

    enabled: Boolean(projectId && user),
  });


  const drafts = draftsQuery.data ?? [];

  const manuscriptId =
    selectedDraft || drafts[0]?.id || "";


  const documentsKey = [
    "documents",
    user?.id,
    manuscriptId,
  ];


  const documentsQuery = useQuery({
    queryKey: documentsKey,

    queryFn: () => getDocuments(manuscriptId),

    enabled: Boolean(manuscriptId && user),
  });


  const documents = documentsQuery.data ?? [];


  const documentQuery = useQuery({
    queryKey: [
      "document",
      user?.id,
      selectedDocument,
    ],

    queryFn: () => getDocument(selectedDocument),

    enabled: Boolean(selectedDocument && user),

    refetchOnWindowFocus: false,

    staleTime: 0,
  });


  function canLeaveDocument() {
    if (historyBusy) return false;

    if (!dirty) return true;

    return window.confirm(
      "This chapter has unsaved changes. Leave it?"
    );
  }


  function changeDraft(id: string) {

    if (!canLeaveDocument()) return;

    setSelectedDraft(id);
    setSelectedDocument("");
    setDirty(false);
  }


  function openDocument(id: string) {

    if (id === selectedDocument) return;

    if (!canLeaveDocument()) return;

    setSelectedDocument(id);
    setDirty(false);
  }


  async function addDraft() {

    if (busy || dirty) {
      if (dirty) setError("Save your current document first.");
      return;
    }

    const title = window.prompt(
      "Draft name",
      `Draft ${drafts.length + 1}`
    );

    if (!title?.trim() || !projectId) return;

    setBusy(true);
    setError("");

    try {

      const draft = await createManuscript(
        projectId,
        title.trim()
      );

      await queryClient.invalidateQueries({
        queryKey: draftsKey,
      });

      setSelectedDraft(draft.id);
      setSelectedDocument("");

    } catch {
      setError("Unable to create draft.");
    } finally {
      setBusy(false);
    }
  }


  async function addItem(
    type: DocumentType = "chapter",
    parentId: string | null = null
  ) {

    if (!manuscriptId || busy) return;

    if (dirty) {
      setError("Save your current document first.");
      return;
    }

    const title = window.prompt(`Title for the new ${type}`)?.trim();

    if (!title) return;

    setBusy(true);
    setError("");

    try {

      const created = await createDocument(
        manuscriptId,
        {
          title,
          document_type: type,
          parent_id: parentId,
          sort_order: nextPosition(documents, parentId),
        }
      );

      await queryClient.invalidateQueries({
        queryKey: documentsKey,
      });

      if (type !== "folder") {
        setSelectedDocument(created.id);
      }

    } catch {
      setError(`Unable to create ${type}.`);
    } finally {
      setBusy(false);
    }
  }


  async function moveItem(
    item: DocumentSummary,
    parentId: string | null,
    position: number
  ) {
    if (busy || dirty) return;

    if (!Number.isSafeInteger(position) || position < 0 || position > 2147483647) {
      setError("Enter a whole-number position between 0 and 2147483647.");
      return;
    }

    setBusy(true);
    setError("");

    try {
      await updateDocument(item.id, {
        parent_id: parentId,
        sort_order: position,
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: documentsKey }),
        queryClient.invalidateQueries({
          queryKey: ["document", user?.id, item.id],
        }),
      ]);
    } catch {
      setError("Unable to move this item. Check the destination and try again.");
    } finally {
      setBusy(false);
    }
  }


  function handleSaved(document: StoryDocument) {

    queryClient.setQueryData(
      ["document", user?.id, document.id],
      document
    );

    void queryClient.invalidateQueries({
      queryKey: [
        "documents",
        user?.id,
        document.manuscript_id,
      ],
    });

    void queryClient.invalidateQueries({
      queryKey: ["projects"],
    });

    setError("");
  }


  return (
    <main className="manuscript-page">

      {blocker.state === "blocked" && (
        <section
          role="alert"
          aria-label="Confirm navigation"
          className="fixed inset-x-4 top-4 z-50 mx-auto max-w-lg rounded-xl border bg-white p-4 text-stone-900 shadow-lg"
        >
          <p>
            {historyBusy
              ? "Please wait while the revision request finishes."
              : dirty
                ? "This chapter has changes that haven’t reached the server. Leave it?"
                : "Your chapter has finished saving. Continue to the previous destination?"}
          </p>

          <div className="mt-3 flex gap-4">
            <button
              type="button"
              className="primary-button"
              autoFocus
              onClick={() => blocker.reset()}
            >
              Stay here
            </button>

            <button
              type="button"
              className="underline"
              disabled={historyBusy}
              onClick={() => blocker.proceed()}
            >
              Leave chapter
            </button>
          </div>
        </section>
      )}

      <header className="manuscript-header">

        <Link to={`/projects/${projectId}`}>
          <ArrowLeft size={18} />
          Workspace
        </Link>

        <div className="editor-brand">
          <Feather size={22} />
          Writer's Diary
        </div>

        <ThemeSelector />

      </header>


      <div className="writing-workspace">

        <aside className="chapter-sidebar">

          <h2>Manuscript</h2>

          {drafts.length > 0 && (
            <select
              aria-label="Select draft"
              value={manuscriptId}
              onChange={(e) =>
                changeDraft(e.target.value)
              }
              disabled={busy}
            >
              {drafts.map((draft) => (
                <option
                  key={draft.id}
                  value={draft.id}
                >
                  {draft.title}
                </option>
              ))}
            </select>
          )}

          <button
            className="sidebar-action"
            onClick={addDraft}
            disabled={busy}
          >
            <Plus size={16} />
            New draft
          </button>

          {manuscriptId && (
  <div className="mt-2">
    {dirty || busy ? (
      <button
        type="button"
        className="sidebar-action"
        disabled
        title="Finish saving before exporting this draft."
      >
        Download draft (.txt)
      </button>
    ) : (
      <a
        className="sidebar-action"
        href={`/api/v1/manuscripts/${manuscriptId}/export/txt`}
        download
      >
        Download draft (.txt)
      </a>
    )}

    <DraftWordExportButton
      key={manuscriptId}
      manuscriptId={manuscriptId}
      disabled={dirty || busy}
    />

    {dirty || busy ? (
      <button
        type="button"
        className="sidebar-action"
        disabled
        title="Finish saving before printing this draft."
      >
        Print / Save as PDF
      </button>
    ) : (
      <a
        className="sidebar-action"
        href={`/api/v1/manuscripts/${manuscriptId}/export/print`}
        target="_blank"
        rel="noopener noreferrer"
      >
        Print / Save as PDF
      </a>
    )}
  </div>
)}

          <hr />

          <h3>Manuscript outline</h3>

          {outlineRows(documents).map(({ item, depth }) => (
            <div
              key={item.id}
              style={{ paddingInlineStart: `${depth * 14}px` }}
            >
              <button
                type="button"
                className={
                  selectedDocument === item.id
                    ? "chapter-item active"
                    : "chapter-item"
                }
                disabled={
                  busy || item.document_type === "folder"
                }
                onClick={() => openDocument(item.id)}
              >
                {item.document_type === "folder"
                  ? <Folder size={17} />
                  : <FileText size={17} />}
                <span>{item.title}</span>
              </button>

              {item.document_type === "folder" && (
                <button
                  type="button"
                  className="sidebar-action"
                  disabled={busy || dirty}
                  onClick={() => void addItem("chapter", item.id)}
                >
                  <Plus size={15} />
                  Add chapter here
                </button>
              )}

              {item.document_type === "chapter" && (
                <button
                  type="button"
                  className="sidebar-action"
                  disabled={busy || dirty}
                  onClick={() => void addItem("scene", item.id)}
                >
                  <Plus size={15} />
                  Add scene
                </button>
              )}

              <details>
                <summary>Move / order</summary>

                <form
                  key={`${item.id}:${item.parent_id}:${item.sort_order}`}
                  onSubmit={(event) => {
                    event.preventDefault();
                    const fields = new FormData(event.currentTarget);
                    const parentId = String(fields.get("parent") ?? "") || null;
                    const position = Number(fields.get("position"));
                    void moveItem(item, parentId, position);
                  }}
                >
                  <label>
                    Parent
                    <select name="parent" defaultValue={item.parent_id ?? ""}>
                      <option value="">Top level</option>
                      {allowedParents(documents, item.id).map((parent) => (
                        <option key={parent.id} value={parent.id}>
                          {parent.title}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Position
                    <input
                      name="position"
                      type="number"
                      min={0}
                      max={2147483647}
                      step={1}
                      required
                      defaultValue={item.sort_order}
                    />
                  </label>

                  <button type="submit" disabled={busy || dirty}>
                    Apply
                  </button>
                </form>
              </details>
            </div>
          ))}

          {manuscriptId && (
            <>
              <button
                type="button"
                className="sidebar-action"
                onClick={() => void addItem("folder")}
                disabled={busy || dirty}
              >
                <Plus size={17} />
                Add folder
              </button>

              <button
                type="button"
                className="sidebar-action"
                onClick={() => void addItem("chapter")}
                disabled={busy || dirty}
              >
                <Plus size={17} />
                Add chapter
              </button>
            </>
          )}

          {error && (
            <p className="editor-error" role="alert">
              {error}
            </p>
          )}

          {(draftsQuery.isError || documentsQuery.isError) && (
            <p className="editor-error">
              Unable to load manuscript data.
            </p>
          )}

          <div className="sidebar-word-count">
            {documents.reduce(
              (total, item) => total + item.word_count,
              0
            ).toLocaleString()} saved words
          </div>

        </aside>


        {user && projectId && selectedDocument && documentQuery.data ? (

          <WritingEditor
            key={`${user!.id}:${projectId}:${selectedDocument}`}
            userId={user!.id}
            projectId={projectId!}
            document={documentQuery.data}
            onSaved={handleSaved}
            onDirtyChange={setDirty}
            outlineBusy={outlineBusy}
            onHistoryBusyChange={setHistoryBusy}
          />

        ) : (

          <section className="editor-empty">

            <Feather size={48} strokeWidth={1.2} />

            <h1>
              {documentQuery.isError
                ? "Unable to open this chapter"
                : selectedDocument
                ? "Opening your chapter..."
                : draftsQuery.isPending
                ? "Loading your drafts..."
                : !manuscriptId
                ? "Begin your first draft"
                : "Your story awaits"}
            </h1>

            {!selectedDocument && !draftsQuery.isPending && (
              <p>
                {manuscriptId
                  ? "Open a chapter or create a new one."
                  : "Create a draft to begin writing."}
              </p>
            )}

          </section>
        )}

      </div>

    </main>
  );
}

export default ManuscriptPage;