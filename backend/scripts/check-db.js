const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

async function check() {
  const enums = await pool.query(`
    SELECT typname FROM pg_type
    WHERE typname IN ('user_role','brd_status','checklist_status',
      'checklist_item_status','issue_severity','issue_status','signoff_status')
  `);
  console.log('Existing enum types:', enums.rows.map(r => r.typname));

  const tables = await pool.query(`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public'
    ORDER BY table_name
  `);
  console.log('Existing tables:', tables.rows.map(r => r.table_name));

  const cols = await pool.query(`
    SELECT column_name, data_type, column_default, is_nullable
    FROM information_schema.columns
    WHERE table_name = 'users' AND table_schema = 'public'
    ORDER BY ordinal_position
  `);
  console.log('Users columns:', JSON.stringify(cols.rows, null, 2));

  await pool.end();
}
check();
