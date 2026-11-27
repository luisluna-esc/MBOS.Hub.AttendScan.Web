export interface DashboardGroup {
  key: string;
  total: number;
  /** Cuántos de este grupo ya marcaron en la sesión (null si no hay sesión elegida). */
  attended: number | null;
}

export interface DashboardData {
  totalPersons: number;
  eventSessionId: number | null;
  attended: number | null;
  /** Clave "M", "F" o "" (sin dato). */
  byGender: DashboardGroup[];
  byDelegateType: DashboardGroup[];
  /** Clave "" = sin región. */
  byRegion: DashboardGroup[];
}
