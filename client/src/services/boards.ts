import api from "./api";

export type BoardKind = "vision" | "whiteboard";

export interface ReferenceCard {
  id: string;
  type: "reference";
  caption: string;
  source_url: string | null;
  x: number;
  y: number;
}

export interface TextCard {
  id: string;
  type: "text";
  text: string;
  color: string;
  x: number;
  y: number;
}

export interface PenStroke {
  id: string;
  type: "stroke";
  color: string;
  width: number;
  points: [number, number][];
}

export type VisionCard = ReferenceCard | TextCard;
export type BoardItem = VisionCard | PenStroke;

export interface BoardConnection {
  id: string;
  source_id: string;
  target_id: string;
}

export interface BoardContent {
  items: BoardItem[];
  connections: BoardConnection[];
}

export interface ProjectBoard {
  project_id: string;
  kind: BoardKind;
  version: number;
  content: BoardContent;
}

function boardUrl(projectId: string, kind: BoardKind) {
  return `/projects/${projectId}/boards/${kind}`;
}

export async function getBoard(projectId: string, kind: BoardKind) {
  const response = await api.get<ProjectBoard>(boardUrl(projectId, kind));
  return response.data;
}

export async function saveBoard(
  projectId: string,
  kind: BoardKind,
  version: number,
  content: BoardContent
) {
  const response = await api.put<ProjectBoard>(boardUrl(projectId, kind), {
    version,
    content,
  });
  return response.data;
}