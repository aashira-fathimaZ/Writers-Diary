import api from "./api";

export type RelationshipKind = "general" | "parent_of";

export interface RelationshipInput {
  source_entry_id: string;
  target_entry_id: string;
  kind: RelationshipKind;
  label?: string;
}

export interface WorldRelationship extends RelationshipInput {
  id: string;
  project_id: string;
  label: string;
  created_at: string;
}

function url(projectId: string) {
  return `/projects/${projectId}/world-relationships`;
}

export async function listRelationships(projectId: string) {
  const result = await api.get<WorldRelationship[]>(url(projectId));
  return result.data;
}

export async function saveRelationship(
  projectId: string,
  input: RelationshipInput,
  relationshipId?: string
) {
  const result = relationshipId
    ? await api.put<WorldRelationship>(
        `${url(projectId)}/${relationshipId}`,
        input
      )
    : await api.post<WorldRelationship>(url(projectId), input);

  return result.data;
}

export async function deleteRelationship(
  projectId: string,
  relationshipId: string
) {
  await api.delete(`${url(projectId)}/${relationshipId}`);
}