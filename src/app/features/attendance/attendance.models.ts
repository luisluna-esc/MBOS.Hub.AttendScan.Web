export type ScanStatus = 'Registered' | 'AlreadyRegistered' | 'UnknownCard' | 'InvalidCode';

export interface ScanResult {
  status: ScanStatus;
  personId: number | null;
  fullName: string | null;
  cardCode: string | null;
  /** Hora de la asistencia (UTC): la nueva o, si ya estaba registrado, la original. */
  scannedAt: string | null;
  /** Total de asistentes de la sesión después de este escaneo. */
  attendanceCount: number;
}

export interface AttendanceRow extends Record<string, unknown> {
  attendanceId: number;
  eventSessionId: number;
  personId: number;
  cardCode: string;
  fullName: string;
  district: string | null;
  delegateType: string | null;
  scannedAt: string;
}
