/** "12 KB" (rounded up, at least 1 KB). */
export function formatSizeKb(bytes: number): string {
  return `${Math.max(1, Math.ceil(bytes / 1024)).toLocaleString('en-GB')} KB`
}
