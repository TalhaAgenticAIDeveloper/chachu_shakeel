#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Client } from 'pg';
import dotenv from 'dotenv';

// This script applies all SQL files in supabase/migrations to the DATABASE_URL.
// It is intended to be run from developer machines (predev) where DATABASE_URL
// and proper credentials are available. It will create missing tables/functions.

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const migrationsDir = path.resolve(__dirname, '..', 'supabase', 'migrations');

  // Load .env from project root so DATABASE_URL can be provided via .env
  try {
    const envPath = path.resolve(__dirname, '..', '.env');
    dotenv.config({ path: envPath });
    // Note: dotenv sets process.env values if present in .env
  } catch (err) {
    // ignore — we'll rely on existing process.env if dotenv isn't available
  }

async function main() {
  // Read env var and normalize common accidental formats like
  // "DATABASE_URL=postgres://..." which sometimes happen when users paste an env line
  let databaseUrlRaw = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || '';
  if (!databaseUrlRaw) {
    console.warn('DATABASE_URL or SUPABASE_DB_URL not set — skipping migrations');
    return;
  }

  let databaseUrl = databaseUrlRaw.trim();
  // If someone exported the whole line (eg. "DATABASE_URL=postgres://..."), strip the prefix
  const prefixMatch = databaseUrl.match(/^[A-Za-z_][A-Za-z0-9_]*=(.+)$/);
  if (prefixMatch) {
    console.warn('[migrations] Detected env-line style DATABASE_URL value; stripping key prefix.');
    databaseUrl = prefixMatch[1];
  }

  const files = fs.readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  if (files.length === 0) {
    console.info('No migration files found in', migrationsDir);
    return;
  }

  function maskConnectionString(cs) {
    try {
      const url = new URL(cs);
      if (url.password) url.password = '***';
      return url.toString();
    } catch (e) {
      return cs.replace(/:[^:@]+@/, ':***@');
    }
  }

  // Validate host part so common mistakes are surfaced early
  try {
    const urlObj = new URL(databaseUrl);
    if (!urlObj.hostname || urlObj.hostname === 'base') {
      console.error('[migrations] Invalid DATABASE_URL host:', urlObj.hostname);
      console.error('[migrations] Your DATABASE_URL looks like:', maskConnectionString(databaseUrlRaw));
      console.error('[migrations] Please set a valid DATABASE_URL (postgres://user:pass@host:5432/db)');
      process.exit(1);
    }
  } catch (err) {
    console.error('[migrations] DATABASE_URL is not a valid URL. Common cause: you pasted the whole env line including the key.');
    console.error('[migrations] Received value:', databaseUrlRaw);
    console.error('[migrations] Hint (Windows cmd): use `set DATABASE_URL=postgres://user:pass@host:5432/db` — do NOT include "DATABASE_URL=" in the value.');
    console.error('[migrations] Error:', err && err.message ? err.message : err);
    process.exit(1);
  }

  const client = new Client({ connectionString: databaseUrl });
  try {
    await client.connect();
    console.info('Connected to database — applying migrations');

    // Ensure schema_migrations table exists to track applied files
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.schema_migrations (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    for (const file of files) {
      const filePath = path.join(migrationsDir, file);
      // Skip already-applied migrations
      const { rows } = await client.query('SELECT 1 FROM public.schema_migrations WHERE name = $1 LIMIT 1', [file]);
      if (rows.length > 0) {
        console.info('Skipping already-applied migration', file);
        continue;
      }

      console.info('Applying', file);
      const sql = fs.readFileSync(filePath, 'utf8');
      try {
        // Run each migration inside a transaction so partial execution is rolled back on failure
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('INSERT INTO public.schema_migrations(name) VALUES($1)', [file]);
        await client.query('COMMIT');
        console.info('Applied', file);
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        const msg = err && err.message ? String(err.message).toLowerCase() : '';
        const alreadyExists = /already exists|duplicate_table|duplicate key value|relation .* already exists/.test(msg);
        if (alreadyExists) {
          console.warn('Migration appears to already be applied (object exists). Recording migration as applied and continuing:', file);
          try {
            await client.query('INSERT INTO public.schema_migrations(name) VALUES($1)', [file]);
          } catch (insErr) {
            console.error('Failed to mark migration as applied for', file, insErr && insErr.message ? insErr.message : insErr);
            await client.end().catch(() => {});
            process.exit(1);
          }
          continue;
        }
        console.error('Failed to apply', file, err && err.message ? err.message : err);
        // treat migration failures as fatal — exit with non-zero status so CI/devs notice
        await client.end().catch(() => {});
        process.exit(1);
      }
    }

    console.info('Migrations complete');
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('Migration runner error:', err);
  process.exit(1);
});
