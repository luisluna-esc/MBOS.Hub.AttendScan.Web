export interface Person extends Record<string, unknown> {
  personId: number;
  /** Código impreso en el QR del carnet. Lo genera el servidor y es permanente. */
  cardCode: string;
  listNumber: number | null;
  region: string | null;
  district: string | null;
  church: string | null;
  paternalSurname: string;
  maternalSurname: string | null;
  givenNames: string;
  /** "Paterno Materno Nombres". */
  fullName: string;
  position: string | null;
  delegateType: string | null;
  age: number | null;
  gender: 'M' | 'F' | null;
  registrationDate: string;
}

export interface PersonRequest {
  personId: number;
  listNumber: number | null;
  region: string | null;
  district: string | null;
  church: string | null;
  paternalSurname: string;
  maternalSurname: string | null;
  givenNames: string;
  position: string | null;
  delegateType: string | null;
  age: number | null;
  gender: 'M' | 'F' | null;
}

export interface PersonFilters {
  searchCriteria?: string;
  delegateType?: string;
}

export type PersonImportStatus = 'New' | 'Existing' | 'Error';

export interface PersonImportRow extends Record<string, unknown> {
  rowNumber: number;
  status: PersonImportStatus;
  fullName: string;
  district: string | null;
  delegateType: string | null;
  cardCode: string | null;
  errors: string[];
}

export interface PersonImportResult {
  committed: boolean;
  totalRows: number;
  newCount: number;
  existingCount: number;
  errorCount: number;
  rows: PersonImportRow[];
}
