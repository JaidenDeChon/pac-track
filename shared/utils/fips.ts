/**
 * State FIPS codes (as in Census GEOIDs) to lowercase postal codes, as in
 * public.state_code. States, DC and the territories with a seat in the House.
 */
export const FIPS_TO_STATE: Readonly<Record<string, string>> = {
  '01': 'al', '02': 'ak', '04': 'az', '05': 'ar', '06': 'ca', '08': 'co', '09': 'ct', '10': 'de',
  '11': 'dc', '12': 'fl', '13': 'ga', '15': 'hi', '16': 'id', '17': 'il', '18': 'in', '19': 'ia',
  '20': 'ks', '21': 'ky', '22': 'la', '23': 'me', '24': 'md', '25': 'ma', '26': 'mi', '27': 'mn',
  '28': 'ms', '29': 'mo', '30': 'mt', '31': 'ne', '32': 'nv', '33': 'nh', '34': 'nj', '35': 'nm',
  '36': 'ny', '37': 'nc', '38': 'nd', '39': 'oh', '40': 'ok', '41': 'or', '42': 'pa', '44': 'ri',
  '45': 'sc', '46': 'sd', '47': 'tn', '48': 'tx', '49': 'ut', '50': 'vt', '51': 'va', '53': 'wa',
  '54': 'wv', '55': 'wi', '56': 'wy', '60': 'as', '66': 'gu', '69': 'mp', '72': 'pr', '78': 'vi'
}

/**
 * A congressional district code from a Census GEOID or CD field ('07', '00',
 * '98') as stored in public.terms and public.races: '07', or 'at-large' for an
 * at-large seat or a delegate (00 and 98). Null for 'ZZ' (water, no district)
 * or anything else that is not a district.
 */
export function districtFromCensus(code: string): string | null {
  if (!/^[0-9]{2}$/.test(code)) return null
  if (code === '00' || code === '98') return 'at-large'
  return code
}
