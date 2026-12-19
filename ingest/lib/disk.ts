// Disk space on the runner. A GitHub ubuntu-latest runner has about 14 GB free
// (more after the workflow's "Free disk space" step); fec-contributions is the
// only job that needs gigabytes. A guard before each large write turns "no
// space left on device" halfway through a conversion into a clear error.
import { mkdirSync, statfsSync } from 'node:fs'
import type { DuckDBConnection } from '@duckdb/node-api'

/** Bytes free to this user on the file system that holds `dir`. */
export function freeBytes(dir: string): number {
  mkdirSync(dir, { recursive: true })
  const s = statfsSync(dir)
  return s.bavail * s.bsize
}

export const formatBytes = (bytes: number) => `${(bytes / 1e9).toFixed(2)} GB`

/**
 * Throws unless `dir` has `bytes` free plus a margin (default 1 GB, for logs,
 * DuckDB's own files and the runner). `what` names the step in the error.
 */
export function ensureFreeSpace(dir: string, bytes: number, what: string, margin = 1e9, free = freeBytes): void {
  const available = free(dir)
  if (available < bytes + margin) {
    throw new Error(`${what} needs ${formatBytes(bytes)} plus ${formatBytes(margin)} spare in ${dir}; ${formatBytes(available)} free`)
  }
}

/**
 * Caps how much DuckDB may spill to its temp directory, so a large sort or
 * join fails with a clear error instead of filling the disk. Default: what is
 * free now less `keep` bytes (2 GB), at least 1 GB.
 */
export async function limitDuckDbTemp(duck: DuckDBConnection, tempDir: string, keep = 2e9, free = freeBytes): Promise<number> {
  const limit = Math.max(1e9, free(tempDir) - keep)
  await duck.run(`set max_temp_directory_size = '${Math.floor(limit / 1e6)}MB'`)
  return limit
}

/**
 * Measured 2026-12-18 (FEC files of 2026-12-13): itcont.txt is 1.36 GB as
 * compressed in indiv26.zip and becomes 1.05 GB of Parquet (39.8M rows), 0.77
 * of its compressed size. Used to check space before a conversion.
 */
export const PARQUET_PER_COMPRESSED_BYTE = 0.8
