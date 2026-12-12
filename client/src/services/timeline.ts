import api from "./api";

export interface TimelineInput {
  title: string;
  description: string | null;
  act_label: string | null;
  time_label: string | null;
}

export interface TimelineEvent extends TimelineInput {
  id: string;
  project_id: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export type MoveDirection = "up" | "down";

function timelineUrl(projectId: string) {
  return `/projects/${projectId}/timeline-events`;
}

export async function listEvents(projectId: string) {
  const response = await api.get<TimelineEvent[]>(timelineUrl(projectId));
  return response.data;
}

export async function createEvent(projectId: string, input: TimelineInput) {
  const response = await api.post<TimelineEvent>(timelineUrl(projectId), input);
  return response.data;
}

export async function updateEvent(
  projectId: string,
  eventId: string,
  changes: Partial<TimelineInput>
) {
  const response = await api.patch<TimelineEvent>(
    `${timelineUrl(projectId)}/${eventId}`,
    changes
  );
  return response.data;
}

export async function moveEvent(
  projectId: string,
  eventId: string,
  direction: MoveDirection
) {
  const response = await api.post<TimelineEvent[]>(
    `${timelineUrl(projectId)}/${eventId}/move`,
    { direction }
  );
  return response.data;
}

export async function deleteEvent(projectId: string, eventId: string) {
  await api.delete(`${timelineUrl(projectId)}/${eventId}`);
}