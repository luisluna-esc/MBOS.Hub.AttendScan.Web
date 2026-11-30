import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiMessage } from '../../core/auth/auth.models';
import { formatCalendarDate } from '../../core/dates/calendar-date';
import { cleanParams } from '../../core/http/clean-params';
import { PagedResult } from '../../core/http/paged-result';
import { EventItem, EventRequest, EventSession, EventSessionRequest, SessionOption } from './event.models';

interface WriteResponse {
  id: number;
  messages: ApiMessage[];
}

/** Para los selects de sesión: alcanza de sobra para los eventos activos de una misión. */
const OPTIONS_PAGE_SIZE = 500;

@Injectable({ providedIn: 'root' })
export class EventService {
  private readonly http = inject(HttpClient);

  async listEvents(
    pageNumber: number,
    pageSize: number,
    filters: { searchCriteria?: string; isActive?: boolean }
  ): Promise<PagedResult<EventItem>> {
    const response = await firstValueFrom(
      this.http.get<{ data: PagedResult<EventItem> }>(`${environment.apiUrl}/Events`, {
        params: { pageNumber, pageSize, ...cleanParams(filters) },
      })
    );
    return response.data;
  }

  createEvent(request: EventRequest): Promise<WriteResponse> {
    return firstValueFrom(this.http.post<WriteResponse>(`${environment.apiUrl}/Events`, request));
  }

  updateEvent(eventId: number, request: EventRequest): Promise<WriteResponse> {
    return firstValueFrom(this.http.put<WriteResponse>(`${environment.apiUrl}/Events/${eventId}`, request));
  }

  deleteEvent(eventId: number): Promise<WriteResponse> {
    return firstValueFrom(this.http.delete<WriteResponse>(`${environment.apiUrl}/Events/${eventId}`));
  }

  async listSessions(filters: { eventId?: number; isOpen?: boolean }, pageSize = OPTIONS_PAGE_SIZE): Promise<EventSession[]> {
    const response = await firstValueFrom(
      this.http.get<{ data: PagedResult<EventSession> }>(`${environment.apiUrl}/EventSessions`, {
        params: { pageNumber: 1, pageSize, ...cleanParams(filters) },
      })
    );
    return response.data.items;
  }

  createSession(request: EventSessionRequest): Promise<WriteResponse> {
    return firstValueFrom(this.http.post<WriteResponse>(`${environment.apiUrl}/EventSessions`, request));
  }

  updateSession(sessionId: number, request: EventSessionRequest): Promise<WriteResponse> {
    return firstValueFrom(this.http.put<WriteResponse>(`${environment.apiUrl}/EventSessions/${sessionId}`, request));
  }

  deleteSession(sessionId: number): Promise<WriteResponse> {
    return firstValueFrom(this.http.delete<WriteResponse>(`${environment.apiUrl}/EventSessions/${sessionId}`));
  }

  /**
   * Sesiones de los eventos activos, con el nombre del evento delante, para elegir dónde se toma
   * (o se consulta) la asistencia. Con onlyOpen solo las que aceptan escaneos.
   */
  /** Nombres de los eventos activos que todavía no tienen ninguna sesión (no aparecen al escanear). */
  async activeEventsWithoutSessions(): Promise<string[]> {
    const [events, sessions] = await Promise.all([
      this.listEvents(1, OPTIONS_PAGE_SIZE, { isActive: true }),
      this.listSessions({}),
    ]);
    const withSessions = new Set(sessions.map((s) => s.eventId));
    return events.items.filter((e) => !withSessions.has(e.eventId)).map((e) => e.name);
  }

  async sessionOptions(onlyOpen: boolean): Promise<SessionOption[]> {
    const [events, sessions] = await Promise.all([
      this.listEvents(1, OPTIONS_PAGE_SIZE, { isActive: true }),
      this.listSessions(onlyOpen ? { isOpen: true } : {}),
    ]);
    const eventNames = new Map(events.items.map((event) => [event.eventId, event.name]));
    return sessions
      .filter((session) => eventNames.has(session.eventId))
      .map((session) => ({
        eventSessionId: session.eventSessionId,
        isOpen: session.isOpen,
        eventName: eventNames.get(session.eventId)!,
        sessionName: session.name,
        sessionDate: session.sessionDate,
        label: `${eventNames.get(session.eventId)} · ${session.name} (${formatCalendarDate(session.sessionDate)})`,
      }));
  }
}
