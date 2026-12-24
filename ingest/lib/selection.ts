/**
 * What a setting such as FEC_CYCLES selected. Throws when it selected nothing:
 * a job that quietly loads nothing would look like a good run.
 */
export function selected<T>(setting: string, value: string, items: T[]): T[] {
  if (!items.length) throw new Error(`${setting}="${value}" selects nothing this job can load`)
  return items
}
