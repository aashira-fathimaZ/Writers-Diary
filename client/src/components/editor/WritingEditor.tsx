import { useEffect, useRef, useState } from "react";

import {
  useEditor,
  EditorContent,
} from "@tiptap/react";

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

import type { StoryDocument } from "../../types";

import "../../styles/editor.css";


interface Props {
  document: StoryDocument;
  onSaved: (document: StoryDocument) => void;
  onDirtyChange: (dirty: boolean) => void;
}


function WritingEditor({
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

    onUpdate: ({ editor }) => {

      const text = editor.getText().trim();

      setWordCount(
        text ? text.split(/\s+/).length : 0
      );

      changeRef.current += 1;

      setDirty(true);
      onDirtyChange(true);
    },
  });


  async function handleSave() {

    if (!editor || savingRef.current || !dirty) {
      return;
    }

    savingRef.current = true;

    setSaving(true);
    setError("");

    const savedChange = changeRef.current;

    try {

      const result = await saveDocumentContent(
        document.id,
        editor.getJSON(),
        versionRef.current
      );

      versionRef.current = result.version;

      onSaved(result);

      if (changeRef.current === savedChange) {
        setDirty(false);
        onDirtyChange(false);
      }

    } catch (err) {

      if (
        axios.isAxiosError(err) &&
        err.response?.status === 409
      ) {
        setError(
          "A newer version exists. Copy your unsaved writing before reloading."
        );
      } else {
        setError(
          "Save failed. Your current text is still in the editor."
        );
      }

    } finally {

      savingRef.current = false;
      setSaving(false);
    }
  }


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


  if (!editor) {
    return <p>Preparing your manuscript...</p>;
  }


  return (
    <div className="editor-layout">

      <section className="editor-center">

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

          <span className="save-status">
            {saving
              ? "Saving..."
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

          <span>{wordCount} words</span>

          <span>
            {editor.getText().length} characters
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