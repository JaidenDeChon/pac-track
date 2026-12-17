import { randomBytes } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'

const root = join(import.meta.dirname, '../..')

/**
 * A fresh database with the Supabase stub and every migration applied.
 * TEST_DATABASE_URL must point at a server where the user can create databases,
 * e.g. postgres://postgres@localhost:5432/postgres.
 */
export async function createTestDb(): Promise<{ db: pg.Client, drop: () => Promise<void> }> {
  const url = process.env.TEST_DATABASE_URL
  if (!url) throw new Error('Set TEST_DATABASE_URL to run database tests')
  const name = `pt_test_${randomBytes(4).toString('hex')}`

  const server = new pg.Client({ connectionString: url })
  await server.connect()
  await server.query(`create database ${name}`)

  const dbUrl = new URL(url)
  dbUrl.pathname = `/${name}`
  const db = new pg.Client({ connectionString: dbUrl.toString() })
  await db.connect()

  await db.query(readFileSync(join(root, 'test/db/supabase-stub.sql'), 'utf8'))
  const dir = join(root, 'supabase/migrations')
  for (const file of readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) {
    await db.query(readFileSync(join(dir, file), 'utf8'))
  }

  return {
    db,
    drop: async () => {
      await db.end()
      await server.query(`drop database if exists ${name}`)
      await server.end()
    }
  }
}
