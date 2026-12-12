import api from "./api";

export const entryKinds = [
  "character",
  "place",
  "group",
  "item",
  "lore",
] as const;

export type EntryKind = (typeof entryKinds)[number];

export interface EntryInput {
  kind: EntryKind;
  name: string;
  summary: string | null;
  notes: string | null;
}

export interface WorldEntry extends EntryInput {
  id: string;
  project_id: string;
  created_at: string;
  updated_at: string;
}

function entriesUrl(projectId: string) {
  return `/projects/${projectId}/world-entries`;
}

export async function listEntries(projectId: string) {
  const response = await api.get<WorldEntry[]>(entriesUrl(projectId));
  return response.data;
}

export async function createEntry(projectId: string, input: EntryInput) {
  const response = await api.post<WorldEntry>(entriesUrl(projectId), input);
  return response.data;
}

export async function updateEntry(
  projectId: string,
  entryId: string,
  changes: Partial<EntryInput>
) {
  const response = await api.patch<WorldEntry>(
    `${entriesUrl(projectId)}/${entryId}`,
    changes
  );
  return response.data;
}

export async function deleteEntry(projectId: string, entryId: string) {
  await api.delete(`${entriesUrl(projectId)}/${entryId}`);
}