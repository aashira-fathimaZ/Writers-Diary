import {
  createStore,
  set,
  del,
  get,
  entries,
} from "idb-keyval";

import type { JSONContent } from "@tiptap/react";

const store = createStore(
  "writers-diary-recovery",
  "drafts"
);

export interface RecoveryDraft {
  id: string;
  userId: string;
  projectId: string;
  manuscriptId: string;
  documentId: string;
  baseVersion: number;
  content: JSONContent;
  updatedAt: string;
}

export async function saveRecovery(
  draft: RecoveryDraft
): Promise<void> {
  await set(draft.id, draft, store);
}

export async function removeRecovery(
  id: string
): Promise<void> {
  await del(id, store);
}

export async function getRecovery(
  id: string
): Promise<RecoveryDraft | undefined> {
  return get<RecoveryDraft>(id, store);
}

export async function findRecoveries(
  userId: string,
  projectId: string,
  manuscriptId: string,
  documentId: string
): Promise<RecoveryDraft[]> {
  const records = await entries<string, RecoveryDraft>(
    store
  );

  return records
    .map(([, draft]) => draft)
    .filter(
      (draft) =>
        draft.userId === userId &&
        draft.projectId === projectId &&
        draft.manuscriptId === manuscriptId &&
        draft.documentId === documentId
    )
    .sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );
}