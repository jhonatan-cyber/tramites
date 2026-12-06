export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3001').replace(/\/$/, '');

export interface Identity {
  id: string;
  email: string;
  roles: string[];
  permissions: string[];
}

export interface Session {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

export interface WorkflowStage {
  key: string;
  label: string;
  defaultDueDays?: number;
}

export interface WorkflowConfiguration {
  initialStageKey: string;
  finalStageKey: string;
  stages: WorkflowStage[];
  transitions: Record<string, string[]>;
}

export interface WorkflowSummary {
  id: string;
  key: string;
  label: string;
  currentVersion: number;
  configuration: WorkflowConfiguration | null;
}

export interface CaseEvent {
  id: string;
  actorUserId: string;
  eventType: string;
  fromValue: Record<string, unknown> | null;
  toValue: Record<string, unknown> | null;
  note: string | null;
  createdAt: string;
}

export interface CaseAttachment {
  id: string;
  originalName: string;
  contentType: string;
  sizeBytes: string;
  createdAt: string;
}

export interface CaseSummary {
  id: string;
  caseNumber: string;
  applicantUserId: string;
  workflowVersionId: string;
  currentStageKey: string;
  status: 'processing' | 'needs_information' | 'closed';
  assignedUserId: string | null;
  subject: string;
  description: string;
  dueAt: string | null;
  createdAt: string;
}

export interface CaseDetail extends CaseSummary {
  workflow: { version: number; configuration: WorkflowConfiguration };
  events: CaseEvent[];
  attachments: CaseAttachment[];
}

export interface Assignee {
  id: string;
  email: string;
}

export interface NotificationItem {
  id: string;
  caseFileId: string | null;
  eventType: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationInbox {
  items: NotificationItem[];
  unreadCount: number;
}

export interface NotificationPreferences {
  emailNotificationsEnabled: boolean;
}

export async function apiRequest<T>(path: string, token?: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${API_URL}${path}`, { ...init, headers });
  if (!response.ok) {
    let detail = `La solicitud falló (${response.status}).`;
    try {
      const body = await response.json();
      if (typeof body.message === 'string') detail = body.message;
      else if (Array.isArray(body.message)) detail = body.message.join(' ');
    } catch { /* La respuesta no contiene JSON. */ }
    throw new Error(detail);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}