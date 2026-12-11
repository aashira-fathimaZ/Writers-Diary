import type { JSONContent } from "@tiptap/react";

export interface User {
  id: string;
  email: string;
  created_at: string;
}

export interface AuthCredentials {
  email: string;
  password: string;
}

export interface Project {
  id: string;
  owner_id: string;
  title: string;
  description: string | null;
  genre: string | null;
  cover_id: number;
  created_at: string;
  updated_at: string;
}

export interface ProjectInput {
  title: string;
  description: string | null;
  genre: string | null;
  cover_id: number;
}

export interface Manuscript {
  id: string;
  project_id: string;
  title: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export type DocumentType =
  | "folder"
  | "chapter"
  | "scene"
  | "document";

export interface DocumentSummary {
  id: string;
  manuscript_id: string;
  parent_id: string | null;
  title: string;
  document_type: DocumentType;
  sort_order: number;
  word_count: number;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface StoryDocument extends DocumentSummary {
  content: JSONContent;
}

export interface DocumentInput {
  title: string;
  document_type: DocumentType;
  parent_id: string | null;
  sort_order: number;
}

export interface Revision {
  id: string;
  document_id: string;
  version: number;
  title: string;
  label: string | null;
  created_at: string;
}