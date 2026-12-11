import api from "./api";

import type { Manuscript } from "../types";


export async function getManuscripts(
  projectId: string
): Promise<Manuscript[]> {

  const response = await api.get<Manuscript[]>(
    `/projects/${projectId}/manuscripts`
  );

  return response.data;
}


export async function createManuscript(
  projectId: string,
  title: string
): Promise<Manuscript> {

  const response = await api.post<Manuscript>(
    `/projects/${projectId}/manuscripts`,
    { title }
  );

  return response.data;
}


export async function updateManuscript(
  manuscriptId: string,
  title: string
): Promise<Manuscript> {

  const response = await api.patch<Manuscript>(
    `/manuscripts/${manuscriptId}`,
    { title }
  );

  return response.data;
}


export async function deleteManuscript(
  manuscriptId: string
): Promise<void> {

  await api.delete(
    `/manuscripts/${manuscriptId}`
  );
}