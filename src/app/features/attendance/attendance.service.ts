import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { cleanParams } from '../../core/http/clean-params';
import { PagedResult } from '../../core/http/paged-result';
import { AttendanceRow, ScanResult } from './attendance.models';

@Injectable({ providedIn: 'root' })
export class AttendanceService {
  private readonly http = inject(HttpClient);

  /**
   * Registra el carnet leído en la sesión. "Ya registrado", "carnet desconocido" o "QR ajeno"
   * no son errores: vuelven en ScanResult.status. Error HTTP solo si la sesión no existe o está cerrada.
   */
  async scan(eventSessionId: number, code: string): Promise<ScanResult> {
    const response = await firstValueFrom(
      this.http.post<{ data: ScanResult }>(`${environment.apiUrl}/Attendances/scan`, { eventSessionId, code })
    );
    return response.data;
  }

  async list(
    pageNumber: number,
    pageSize: number,
    filters: { eventSessionId: number; searchCriteria?: string }
  ): Promise<PagedResult<AttendanceRow>> {
    const response = await firstValueFrom(
      this.http.get<{ data: PagedResult<AttendanceRow> }>(`${environment.apiUrl}/Attendances`, {
        params: { pageNumber, pageSize, ...cleanParams(filters) },
      })
    );
    return response.data;
  }
}
