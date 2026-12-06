export const API_URL = import.meta.env.PUBLIC_API_URL ?? 'http://localhost:3001';
export const PUBLIC_WEB_URL = import.meta.env.PUBLIC_WEB_URL ?? 'http://localhost:4321';

export interface Session {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

export interface Identity {
  id: string;
  email: string;
  roles: string[];
  permissions: string[];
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

export interface AdminUser {
  id: string;
  email: string;
  isActive: boolean;
  createdAt: string;
  roles: Array<{ key: string; label: string }>;
}

export interface AdminRole {
  key: string;
  label: string;
  permissions: string[];
}

export interface PermissionItem {
  key: string;
  description: string;
}

export interface ReportsSummary {
  total: number;
  statusCounts: Record<string, number>;
  stageCounts: Record<string, number>;
  dueSoonCount: number;
  overdueCount: number;
  completedCount: number;
  averageResolutionHours: number | null;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = sessionStorage.getItem('tramites_access_token');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${API_URL.replace(/\/$/, '')}${path}`, { ...init, headers });
  if (response.status === 401) {
    sessionStorage.removeItem('tramites_access_token');
    window.location.assign('/login');
    throw new Error('Tu sesión ha caducado.');
  }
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

export async function downloadFile(path: string, fileName: string): Promise<void> {
  const token = sessionStorage.getItem('tramites_access_token');
  const response = await fetch(`${API_URL.replace(/\/$/, '')}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error(response.status === 401 ? 'Tu sesión ha caducado.' : 'No se pudo descargar el documento.');

  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}