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
} from "../services/documents";

import type { StoryDocument } from "../types";

import "../styles/editor.css";


function ManuscriptPage() {

  const { projectId } = useParams();
  const { user } = useAuth();

  const queryClient = useQueryClient();

  const [selectedDraft, setSelectedDraft] = useState("");
  const [selectedDocument, setSelectedDocument] = useState("");

  const [dirty, setDirty] = useState(false);
  const blocker = useBlocker(dirty);

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);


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


  async function addChapter() {

    if (!manuscriptId || busy) return;

    if (dirty) {
      setError("Save your current document first.");
      return;
    }

    const title = window.prompt(
      "Chapter title",
      `Chapter ${documents.length + 1}`
    );

    if (!title?.trim()) return;

    setBusy(true);
    setError("");

    try {

      const chapter = await createDocument(
        manuscriptId,
        {
          title: title.trim(),
          document_type: "chapter",
          parent_id: null,
          sort_order: documents.length,
        }
      );

      await queryClient.invalidateQueries({
        queryKey: documentsKey,
      });

      setSelectedDocument(chapter.id);

    } catch {
      setError("Unable to create chapter.");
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
            {dirty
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

          <hr />

          <h3>Chapters</h3>

          {documents.map((document) => (

            <button
              key={document.id}

              className={
                selectedDocument === document.id
                  ? "chapter-item active"
                  : "chapter-item"
              }

              disabled={
                busy || document.document_type === "folder"
              }

              onClick={() =>
                openDocument(document.id)
              }
            >

              {document.document_type === "folder"
                ? <Folder size={17} />
                : <FileText size={17} />}

              <span>{document.title}</span>

            </button>
          ))}

          {manuscriptId && (
            <button
              className="sidebar-action"
              onClick={addChapter}
              disabled={busy}
            >
              <Plus size={17} />
              Add chapter
            </button>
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