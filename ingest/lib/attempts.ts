import { errorText } from './db.ts'

export interface Attempts {
  /** Runs one step; a failure is kept for `rethrow` and the next step still runs. */
  run: (step: () => Promise<void>) => Promise<void>
  /** Throws what failed, if anything did. */
  rethrow: () => void
}

/**
 * Runs the steps of a job that saves as it goes, so that one source's failure
 * does not cost the others' work. The job still fails: call `rethrow` last.
 */
export function attempts(): Attempts {
  const errors: unknown[] = []
  return {
    run: async (step) => {
      try {
        await step()
      } catch (error) {
        errors.push(error)
      }
    },
    rethrow: () => {
      if (errors.length > 1) throw new AggregateError(errors, errors.map(errorText).join('; '))
      if (errors.length) throw errors[0]
    }
  }
}
