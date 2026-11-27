/** Quita los filtros vacíos antes de mandarlos como query params (el backend los tomaría como ""). */
export function cleanParams(filters: object): Record<string, string | number | boolean> {
  const clean: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(filters)) {
    if (value !== null && value !== undefined && value !== '') {
      clean[key] = value as string | number | boolean;
    }
  }
  return clean;
}

/** Primer mensaje de error que devolvió la API (ResponsePost / ResponseGetObject), si hay. */
export function apiErrorMessage(error: unknown): string | undefined {
  return (error as { error?: { messages?: { description: string }[] } })?.error?.messages?.[0]?.description;
}
