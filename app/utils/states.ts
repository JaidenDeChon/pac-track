/** US states, D.C. and territories by lowercase postal code. */
export const STATE_NAMES: Record<string, string> = {
  al: 'Alabama', ak: 'Alaska', az: 'Arizona', ar: 'Arkansas', ca: 'California', co: 'Colorado',
  ct: 'Connecticut', de: 'Delaware', dc: 'District of Columbia', fl: 'Florida', ga: 'Georgia',
  hi: 'Hawaii', id: 'Idaho', il: 'Illinois', in: 'Indiana', ia: 'Iowa', ks: 'Kansas', ky: 'Kentucky',
  la: 'Louisiana', me: 'Maine', md: 'Maryland', ma: 'Massachusetts', mi: 'Michigan', mn: 'Minnesota',
  ms: 'Mississippi', mo: 'Missouri', mt: 'Montana', ne: 'Nebraska', nv: 'Nevada', nh: 'New Hampshire',
  nj: 'New Jersey', nm: 'New Mexico', ny: 'New York', nc: 'North Carolina', nd: 'North Dakota',
  oh: 'Ohio', ok: 'Oklahoma', or: 'Oregon', pa: 'Pennsylvania', ri: 'Rhode Island',
  sc: 'South Carolina', sd: 'South Dakota', tn: 'Tennessee', tx: 'Texas', ut: 'Utah', vt: 'Vermont',
  va: 'Virginia', wa: 'Washington', wv: 'West Virginia', wi: 'Wisconsin', wy: 'Wyoming',
  as: 'American Samoa', gu: 'Guam', mp: 'Northern Mariana Islands', pr: 'Puerto Rico',
  vi: 'U.S. Virgin Islands', aa: 'Armed Forces Americas', ae: 'Armed Forces Europe', ap: 'Armed Forces Pacific'
}

/** "az" -> "Arizona"; unknown codes come back in capitals; an empty code means none was filed. */
export function stateName(code: string | null | undefined): string {
  if (!code) return 'No state listed'
  return STATE_NAMES[code.toLowerCase()] ?? code.toUpperCase()
}
