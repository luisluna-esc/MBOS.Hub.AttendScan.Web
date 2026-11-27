import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiMessage } from '../../core/auth/auth.models';
import { cleanParams } from '../../core/http/clean-params';
import { PagedResult } from '../../core/http/paged-result';
import { Person, PersonFilters, PersonImportResult, PersonRequest } from './person.models';

interface WriteResponse {
  id: number;
  messages: ApiMessage[];
}

/** Sin delete: los carnets nunca se anulan, y borrar a la persona anularía el suyo. */
@Injectable({ providedIn: 'root' })
export class PersonService {
  private readonly http = inject(HttpClient);

  async list(pageNumber: number, pageSize: number, filters: PersonFilters): Promise<PagedResult<Person>> {
    const response = await firstValueFrom(
      this.http.get<{ data: PagedResult<Person> }>(`${environment.apiUrl}/Persons`, {
        params: { pageNumber, pageSize, ...cleanParams(filters) },
      })
    );
    return response.data;
  }

  create(request: PersonRequest): Promise<WriteResponse> {
    return firstValueFrom(this.http.post<WriteResponse>(`${environment.apiUrl}/Persons`, request));
  }

  update(personId: number, request: PersonRequest): Promise<WriteResponse> {
    return firstValueFrom(this.http.put<WriteResponse>(`${environment.apiUrl}/Persons/${personId}`, request));
  }

  /** PNG del QR del carnet (solo contiene el código). */
  qrImage(personId: number): Promise<Blob> {
    return firstValueFrom(this.http.get(`${environment.apiUrl}/Persons/${personId}/qr`, { responseType: 'blob' }));
  }

  /** ZIP con el QR (PNG) de todas las personas. */
  allQrZip(): Promise<Blob> {
    return firstValueFrom(this.http.get(`${environment.apiUrl}/Persons/qr-zip`, { responseType: 'blob' }));
  }

  /** commit=false: vista previa (no guarda nada). commit=true: crea las nuevas con su código, todo o nada. */
  async importExcel(file: File, commit: boolean): Promise<PersonImportResult> {
    const form = new FormData();
    form.append('file', file);
    const response = await firstValueFrom(
      this.http.post<{ data: PersonImportResult }>(`${environment.apiUrl}/Persons/import`, form, {
        params: { commit },
      })
    );
    return response.data;
  }
}
