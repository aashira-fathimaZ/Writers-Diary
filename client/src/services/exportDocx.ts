import type { Paragraph, TextRun } from "docx";

type ExportDocument = {
  title: string;
  document_type: string;
  content: unknown;
};

type EditorNode = {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type?: string }[];
  content?: EditorNode[];
};

export async function downloadDraftDocx(
  draftTitle: string,
  orderedDocuments: readonly ExportDocument[],
): Promise<void> {
  const {
    AlignmentType,
    Document,
    HeadingLevel,
    LevelFormat,
    Packer,
    Paragraph,
    TextRun,
  } = await import("docx");

  const paragraphs: Paragraph[] = [
  new Paragraph({
    text: draftTitle,
    heading: HeadingLevel.TITLE,
  }),
];
  const numberedLists: string[] = [];
  const headingLevels = [
    HeadingLevel.HEADING_1,
    HeadingLevel.HEADING_2,
    HeadingLevel.HEADING_3,
    HeadingLevel.HEADING_4,
    HeadingLevel.HEADING_5,
    HeadingLevel.HEADING_6,
  ];

  function inlineRuns(node: EditorNode): TextRun[] {
    if (node.type === "hardBreak") {
      return [new TextRun({ break: 1 })];
    }

    if (node.type === "text") {
      const marks = new Set(node.marks?.map((mark) => mark.type));

      return [
        new TextRun({
          text: node.text ?? "",
          bold: marks.has("bold"),
          italics: marks.has("italic"),
          underline: marks.has("underline") ? {} : undefined,
          strike: marks.has("strike"),
        }),
      ];
    }

    return (node.content ?? []).flatMap(inlineRuns);
  }

  type ListMarker = {
    level: number;
    reference?: string;
  };

  function writeBlock(
    node: EditorNode,
    depth = 0,
    quoted = false,
    marker?: ListMarker,
  ): void {
    const children = node.content ?? [];

    if (node.type === "bulletList" || node.type === "orderedList") {
      const level = Math.min(depth, 8);
      let reference: string | undefined;

      if (node.type === "orderedList") {
        reference = `ordered-${numberedLists.length + 1}`;
        numberedLists.push(reference);
      }

      for (const item of children) {
        const blocks = item.content ?? [];
        blocks.forEach((block, index) => {
          writeBlock(
            block,
            depth + 1,
            quoted,
            index === 0 ? { level, reference } : undefined,
          );
        });
      }
      return;
    }

    if (node.type === "blockquote") {
      children.forEach((child, index) =>
        writeBlock(child, depth, true, index === 0 ? marker : undefined),
      );
      return;
    }

    if (node.type === "paragraph" || node.type === "heading") {
      const alignments = {
        left: AlignmentType.LEFT,
        center: AlignmentType.CENTER,
        right: AlignmentType.RIGHT,
        justify: AlignmentType.JUSTIFIED,
      };
      const align = node.attrs?.textAlign;
      const level = Number(node.attrs?.level ?? 1);
      const heading = node.type === "heading"
        ? headingLevels[level - 1] ?? HeadingLevel.HEADING_1
        : undefined;

      paragraphs.push(
        new Paragraph({
          children: inlineRuns(node),
          heading,
          alignment:
            typeof align === "string" && Object.hasOwn(alignments, align)
              ? alignments[align as keyof typeof alignments]
              : undefined,
          bullet: marker && !marker.reference
            ? { level: marker.level }
            : undefined,
          numbering: marker?.reference
            ? { reference: marker.reference, level: marker.level }
            : undefined,
          indent: quoted && !marker ? { left: 720 } : undefined,
        }),
      );
      return;
    }

    // Preserve readable text from other text-bearing editor blocks.
    const runs = inlineRuns(node);
    if (runs.length > 0) {
      paragraphs.push(new Paragraph({ children: runs }));
    }
  }

  let chapterCount = 0;

  for (const item of orderedDocuments) {
    // Keep folder handling consistent with the TXT export.
    // This version treats folders as navigation-only.
    if (item.document_type === "folder") {
  paragraphs.push(
    new Paragraph({
      text: item.title,
      heading: HeadingLevel.HEADING_1,
    }),
  );
  continue;
}

    const chapter = item.document_type === "chapter";

    paragraphs.push(
      new Paragraph({
        text: item.title,
        heading: chapter ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2,
        pageBreakBefore: chapter && chapterCount > 0,
      }),
    );

    if (chapter) chapterCount += 1;

    if (item.content && typeof item.content === "object") {
      const root = item.content as EditorNode;
      for (const block of root.content ?? []) {
        writeBlock(block);
      }
    }
  }

  const file = new Document({
    title: draftTitle,
    numbering: {
      config: numberedLists.map((reference) => ({
        reference,
        levels: Array.from({ length: 9 }, (_, level) => ({
          level,
          format: LevelFormat.DECIMAL,
          text: `%${level + 1}.`,
          start: 1,
          alignment: AlignmentType.LEFT,
          style: {
            paragraph: {
              indent: { left: 720 * (level + 1), hanging: 360 },
            },
          },
        })),
      })),
    },
    sections: [{ children: paragraphs }],
  });

  const blob = await Packer.toBlob(file);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const filename = draftTitle
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, "-")
    .trim()
    .replace(/[. ]+$/, "");

  link.href = url;
  link.download = `${filename || "Manuscript"}.docx`;
  document.body.appendChild(link);
  link.click();
  link.remove();

  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}