const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }

/** Text for use in HTML or XML. Drops the control characters that XML cannot hold. */
export function escapeMarkup(text: string): string {
  // eslint-disable-next-line no-control-regex -- these characters are what XML 1.0 leaves out
  return text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/[&<>"']/g, c => ENTITIES[c]!)
}
