import { zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { decodeFec, parsePipe, unzipText } from '../../ingest/lib/fec.ts'

const bytes = (...parts: (string | number[])[]) =>
  new Uint8Array(parts.flatMap(p => (typeof p === 'string' ? [...Buffer.from(p, 'latin1')] : p)))

describe('FEC bulk decoding', () => {
  it('reads valid UTF-8 as UTF-8', () => {
    // cn24: H2NY04236|SOLAGES, CARRIÉ, with É as the UTF-8 bytes C3 89.
    expect(decodeFec(bytes('H2NY04236|SOLAGES, CARRI', [0xC3, 0x89], '|DEM'))).toBe('H2NY04236|SOLAGES, CARRIÉ|DEM')
  })

  it('reads fields that are not valid UTF-8 as Latin-1 (windows-1252)', () => {
    expect(decodeFec(bytes('PE', [0xD1], 'A, JOS', [0xC9], '|DEM'))).toBe('PEÑA, JOSÉ|DEM')
    expect(decodeFec(bytes([0x93], 'BUD', [0x94]))).toBe('“BUD”')
  })

  it('decides each field on its own', () => {
    const text = decodeFec(bytes('CARRI', [0xC3, 0x89], '|JOS', [0xC9], '\nPE', [0xD1], 'A|OK\n'))
    expect(text).toBe('CARRIÉ|JOSÉ\nPEÑA|OK\n')
    expect(parsePipe(text, ['A', 'B'] as const)).toEqual([{ A: 'CARRIÉ', B: 'JOSÉ' }, { A: 'PEÑA', B: 'OK' }])
  })

  it('unzips and decodes the single file in a bulk zip', () => {
    const zip = zipSync({ 'cn.txt': bytes('A|CARRI', [0xC3, 0x89], '|JOS', [0xC9]) })
    expect(unzipText(zip)).toBe('A|CARRIÉ|JOSÉ')
    expect(() => unzipText(zipSync({ 'a.txt': bytes('a'), 'b.txt': bytes('b') }))).toThrow(/one file/)
  })
})
