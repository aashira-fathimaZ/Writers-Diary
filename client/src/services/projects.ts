import api from "./api";

import type {
  Project,
  ProjectInput,
} from "../types";


export async function getProjects(): Promise<Project[]> {
  const projects: Project[] = [];

  const limit = 100;

  while (true) {
    const response = await api.get<Project[]>(
      "/projects",
      {
        params: {
          offset: projects.length,
          limit,
        },
      }
    );

    projects.push(...response.data);

    if (response.data.length < limit) {
      return projects;
    }
  }
}


export async function getProject(
  id: string
): Promise<Project> {

  const response = await api.get<Project>(
    `/projects/${id}`
  );

  return response.data;
}


export async function createProject(
  data: ProjectInput
): Promise<Project> {

  const response = await api.post<Project>(
    "/projects",
    data
  );

  return response.data;
}


export async function updateProject(
  id: string,
  data: Partial<ProjectInput>
): Promise<Project> {

  const response = await api.patch<Project>(
    `/projects/${id}`,
    data
  );

  return response.data;
}


export async function deleteProject(
  id: string
): Promise<void> {

  await api.delete(`/projects/${id}`);
}