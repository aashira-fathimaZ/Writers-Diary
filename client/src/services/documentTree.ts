import type { DocumentSummary } from "../types";

export function outlineRows(documents: DocumentSummary[]) {
  const children = new Map<string | null, DocumentSummary[]>();

  for (const item of documents) {
    const siblings = children.get(item.parent_id) ?? [];
    siblings.push(item);
    children.set(item.parent_id, siblings);
  }

  for (const siblings of children.values()) {
    siblings.sort(
      (a, b) =>
        a.sort_order - b.sort_order ||
        a.created_at.localeCompare(b.created_at) ||
        a.id.localeCompare(b.id)
    );
  }

  const rows: { item: DocumentSummary; depth: number }[] = [];

  function visit(parentId: string | null, depth: number) {
    for (const item of children.get(parentId) ?? []) {
      rows.push({ item, depth });
      visit(item.id, depth + 1);
    }
  }

  visit(null, 0);
  return rows;
}

export function nextPosition(
  documents: DocumentSummary[],
  parentId: string | null
) {
  return (
    documents.reduce(
      (highest, item) =>
        item.parent_id === parentId
          ? Math.max(highest, item.sort_order)
          : highest,
      -10
    ) + 10
  );
}

export function allowedParents(
  documents: DocumentSummary[],
  movingId: string
): DocumentSummary[] {
  const byId = new Map(documents.map((item) => [item.id, item]));

  return documents.filter((candidate) => {
    if (!["folder", "chapter"].includes(candidate.document_type)) {
      return false;
    }

    let current: DocumentSummary | undefined = candidate;
    while (current) {
      if (current.id === movingId) return false;
      current = current.parent_id ? byId.get(current.parent_id) : undefined;
    }
    return true;
  });
}