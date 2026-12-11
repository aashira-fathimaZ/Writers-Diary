import type { JSONContent } from "@tiptap/react";

import api from "./api";

import type {
  DocumentInput,
  DocumentSummary,
  StoryDocument,
  Revision,
} from "../types";


export async function getDocuments(
  manuscriptId: string
): Promise<DocumentSummary[]> {

  const response = await api.get<DocumentSummary[]>(
    `/manuscripts/${manuscriptId}/documents`
  );

  return response.data;
}


export async function getDocument(
  documentId: string
): Promise<StoryDocument> {

  const response = await api.get<StoryDocument>(
    `/documents/${documentId}`
  );

  return response.data;
}


export async function createDocument(
  manuscriptId: string,
  data: DocumentInput
): Promise<StoryDocument> {

  const response = await api.post<StoryDocument>(
    `/manuscripts/${manuscriptId}/documents`,
    data
  );

  return response.data;
}


export async function updateDocument(
  documentId: string,
  data: Partial<
    Pick<DocumentInput, "title" | "parent_id" | "sort_order">
  >
): Promise<StoryDocument> {

  const response = await api.patch<StoryDocument>(
    `/documents/${documentId}`,
    data
  );

  return response.data;
}


export async function saveDocumentContent(
  documentId: string,
  content: JSONContent,
  version: number
): Promise<StoryDocument> {

  const response = await api.put<StoryDocument>(
    `/documents/${documentId}/content`,
    {
      content,
      version,
    }
  );

  return response.data;
}


export async function deleteDocument(
  documentId: string
): Promise<void> {

  await api.delete(`/documents/${documentId}`);
}


export async function getRevisions(
  documentId: string
): Promise<Revision[]> {

  const response = await api.get<Revision[]>(
    `/documents/${documentId}/revisions`
  );

  return response.data;
}


export async function createRevision(
  documentId: string,
  label: string
): Promise<Revision> {

  const response = await api.post<Revision>(
    `/documents/${documentId}/revisions`,
    { label }
  );

  return response.data;
}


export async function restoreRevision(
  documentId: string,
  revisionId: string,
  version: number
): Promise<StoryDocument> {

  const response = await api.post<StoryDocument>(
    `/documents/${documentId}/revisions/${revisionId}/restore`,
    { version }
  );

  return response.data;
}