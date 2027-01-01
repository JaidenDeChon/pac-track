/** Time for the browser to start a download before the file's temporary address is dropped. */
const ADDRESS_KEPT_MS = 60_000

/** Saves a file the page made or fetched to the reader's device. */
export function downloadBlob(blob: Blob, fileName: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), ADDRESS_KEPT_MS)
}

/** "pac-track-ruben-gallego-pac-contributors-2026.csv" */
export function downloadName(extension: 'csv' | 'png', ...parts: string[]): string {
  const name = parts.filter(Boolean).join('-').normalize('NFD').toLowerCase().replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `pac-track-${name}.${extension}`
}
