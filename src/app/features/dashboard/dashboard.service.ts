import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { DashboardData } from './dashboard.models';

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);

  /** Resumen de personas; con sesión, también cuántos de cada grupo ya marcaron asistencia. */
  async summary(eventSessionId: number | null): Promise<DashboardData> {
    const params: Record<string, number> = eventSessionId ? { eventSessionId } : {};
    const response = await firstValueFrom(
      this.http.get<{ data: DashboardData }>(`${environment.apiUrl}/Dashboard`, { params })
    );
    return response.data;
  }
}
