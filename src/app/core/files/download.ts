/** Hace que el navegador descargue el archivo con ese nombre. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  // Se libera después: algunos navegadores todavía están leyendo el blob al volver de click().
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
