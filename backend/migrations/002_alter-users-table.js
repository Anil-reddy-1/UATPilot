/**
 * Migration 002: Alter existing users table to match PRD schema
 *
 * Changes from old CampusIQ schema:
 * - Rename `name` → `display_name`
 * - Convert `role` from varchar(50)+CHECK → user_role enum
 * - Drop columns not in PRD: phone, department, avatar_url, is_active
 * - Convert varchar columns to text (no data change, only metadata)
 *
 * If the table doesn't exist yet, creates it from scratch.
 */

/** @type {import('node-pg-migrate').ColumnDefinitions | undefined} */
exports.shorthands = undefined;

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.up = (pgm) => {
  // Check if users table already exists (from the old createTables.js)
  // If it does, ALTER it. If not, CREATE it.
  // We use raw SQL with IF EXISTS for the ALTER path.

  pgm.sql(`
    DO $$
    BEGIN
      -- Only run ALTER logic if the table already exists
      IF EXISTS (SELECT FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users') THEN

        -- 1. Drop the old inline CHECK constraint on role (may have various names)
        DECLARE
          _constraint_name text;
        BEGIN
          FOR _constraint_name IN
            SELECT con.conname
            FROM pg_constraint con
            JOIN pg_attribute att ON att.attnum = ANY(con.conkey) AND att.attrelid = con.conrelid
            WHERE con.conrelid = 'users'::regclass
              AND att.attname = 'role'
              AND con.contype = 'c'
          LOOP
            EXECUTE format('ALTER TABLE users DROP CONSTRAINT %I', _constraint_name);
          END LOOP;
        END;

        -- 2. Convert role column to enum type
        -- Must drop default first — Postgres can't auto-cast varchar default to enum
        ALTER TABLE users ALTER COLUMN role DROP DEFAULT;
        ALTER TABLE users ALTER COLUMN role TYPE user_role USING role::user_role;
        ALTER TABLE users ALTER COLUMN role SET DEFAULT 'business_user'::user_role;

        -- 3. Rename name → display_name (if name column exists)
        IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'name') THEN
          ALTER TABLE users RENAME COLUMN name TO display_name;
        END IF;

        -- 4. Widen varchar columns to text
        ALTER TABLE users ALTER COLUMN firebase_uid TYPE text;
        ALTER TABLE users ALTER COLUMN email TYPE text;
        ALTER TABLE users ALTER COLUMN display_name TYPE text;

        -- 5. Drop columns not in PRD schema (if they exist)
        IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'phone') THEN
          ALTER TABLE users DROP COLUMN phone;
        END IF;
        IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'department') THEN
          ALTER TABLE users DROP COLUMN department;
        END IF;
        IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'avatar_url') THEN
          ALTER TABLE users DROP COLUMN avatar_url;
        END IF;
        IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'is_active') THEN
          ALTER TABLE users DROP COLUMN is_active;
        END IF;

      ELSE
        -- Fresh install: create the table from scratch
        CREATE EXTENSION IF NOT EXISTS "pgcrypto";

        CREATE TABLE users (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          firebase_uid TEXT UNIQUE NOT NULL,
          email TEXT UNIQUE NOT NULL,
          display_name TEXT,
          role user_role NOT NULL DEFAULT 'business_user',
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

      END IF;
    END
    $$;
  `);

  // Ensure indexes exist (idempotent)
  pgm.sql('CREATE INDEX IF NOT EXISTS idx_users_firebase_uid ON users(firebase_uid);');
  pgm.sql('CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);');
  pgm.sql('CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);');
};

/** @param pgm {import('node-pg-migrate').MigrationBuilder} */
exports.down = (pgm) => {
  pgm.sql(`
    DO $$
    BEGIN
      IF EXISTS (SELECT FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users') THEN
        -- Rename display_name back to name
        IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'display_name') THEN
          ALTER TABLE users RENAME COLUMN display_name TO name;
        END IF;

        -- Add back dropped columns
        ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(30);
        ALTER TABLE users ADD COLUMN IF NOT EXISTS department VARCHAR(100);
        ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

        -- Convert role back to varchar with CHECK
        ALTER TABLE users ALTER COLUMN role SET DEFAULT 'business_user';
        ALTER TABLE users ALTER COLUMN role TYPE VARCHAR(50) USING role::VARCHAR;
        ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('business_user', 'pm_ba', 'business_owner', 'admin'));

        -- Convert text columns back to varchar
        ALTER TABLE users ALTER COLUMN firebase_uid TYPE VARCHAR(128);
        ALTER TABLE users ALTER COLUMN email TYPE VARCHAR(255);
        ALTER TABLE users ALTER COLUMN name TYPE VARCHAR(255);
      END IF;
    END
    $$;
  `);
};
