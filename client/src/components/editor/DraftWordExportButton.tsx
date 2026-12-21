import { useState } from "react";

import { downloadDraftDocx } from "../../services/exportDocx";

type Props = {
  manuscriptId: string;
  disabled: boolean;
};

type ExportContent = {
  title: string;
  documents: {
    title: string;
    document_type: string;
    content: unknown;
  }[];
};

export default function DraftWordExportButton({
  manuscriptId,
  disabled,
}: Props) {
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");

  async function handleDownload() {
    if (disabled || exporting) return;

    setExporting(true);
    setError("");

    try {
      const response = await fetch(
        `/api/v1/manuscripts/${manuscriptId}/export/content`,
        {
          credentials: "same-origin",
          cache: "no-store",
        },
      );

      if (response.status === 401) {
        throw new Error("Your session expired. Sign in again to export.");
      }

      if (response.status === 404) {
        throw new Error("This draft is no longer available.");
      }

      if (!response.ok) {
        throw new Error("Could not load the saved draft. Please try again.");
      }

      const draft: ExportContent = await response.json();
      await downloadDraftDocx(draft.title, draft.documents);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not create the Word file. Please try again.",
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        className="sidebar-action"
        disabled={disabled || exporting}
        title={disabled ? "Finish saving before exporting this draft." : undefined}
        onClick={handleDownload}
      >
        {exporting ? "Preparing Word file…" : "Download draft (.docx)"}
      </button>

      {error && <p role="alert">{error}</p>}
    </div>
  );
}