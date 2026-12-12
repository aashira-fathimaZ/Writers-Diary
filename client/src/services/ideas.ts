import api from "./api";

export interface IdeaInput {
  body: string;
  title: string | null;
}

export interface IdeaNote extends IdeaInput {
  id: string;
  project_id: string;
  created_at: string;
  updated_at: string;
}

function ideasUrl(projectId: string) {
  return `/projects/${projectId}/ideas`;
}

export async function listIdeas(projectId: string) {
  const response = await api.get<IdeaNote[]>(ideasUrl(projectId));
  return response.data;
}

export async function createIdea(projectId: string, input: IdeaInput) {
  const response = await api.post<IdeaNote>(ideasUrl(projectId), input);
  return response.data;
}

export async function updateIdea(
  projectId: string,
  ideaId: string,
  changes: Partial<IdeaInput>
) {
  const response = await api.patch<IdeaNote>(
    `${ideasUrl(projectId)}/${ideaId}`,
    changes
  );
  return response.data;
}

export async function deleteIdea(projectId: string, ideaId: string) {
  await api.delete(`${ideasUrl(projectId)}/${ideaId}`);
}