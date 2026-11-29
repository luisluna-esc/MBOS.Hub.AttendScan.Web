export interface EventItem extends Record<string, unknown> {
  eventId: number;
  name: string;
  description: string | null;
  /** Fecha de calendario "YYYY-MM-DD..." (ver core/dates/calendar-date.ts). */
  startDate: string;
  endDate: string | null;
  isActive: boolean;
}

export interface EventRequest {
  eventId: number;
  name: string;
  description: string | null;
  startDate: string;
  endDate: string | null;
  isActive: boolean;
}

export interface EventSession extends Record<string, unknown> {
  eventSessionId: number;
  eventId: number;
  name: string;
  sessionDate: string;
  isOpen: boolean;
  attendanceCount: number;
}

export interface EventSessionRequest {
  eventSessionId: number;
  eventId: number;
  name: string;
  sessionDate: string;
  isOpen: boolean;
}

/** Sesión lista para un select: "Congreso 2026 · Día 1 - Mañana". */
export interface SessionOption {
  eventSessionId: number;
  label: string;
  isOpen: boolean;
  eventName: string;
  sessionName: string;
  sessionDate: string;
}
