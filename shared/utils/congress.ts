const FIRST_CONGRESS_YEAR = 1789
const JANUARY = 0
const FIRST_DAY_OF_CONGRESS = 3

/** The Congress in session on a date. Each one starts on January 3 of an odd year (as public.congress_on). */
export function congressOn(date = new Date()): number {
  const year = date.getUTCFullYear()
  const beforeSwearingIn = year % 2 === 1 && date.getUTCMonth() === JANUARY && date.getUTCDate() < FIRST_DAY_OF_CONGRESS
  return Math.floor(((beforeSwearingIn ? year - 1 : year) - FIRST_CONGRESS_YEAR) / 2) + 1
}
