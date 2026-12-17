/**
 * 로컬 DB의 "채점 도우미" 테스트 데이터를 운영 DB(Neon)에 옮기기 위한 SQL 추출 스크립트
 * 실행: node scripts/export_grading_data.js
 * 결과: db/grading_data_export.sql 파일 생성 (이 파일 내용을 운영 DB SQL Editor에서 실행하면 됨)
 */
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

function loadEnvLocal() {
  const envPath = path.join(__dirname, '..', '.env.local');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf-8');
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    const value = trimmed.slice(idx + 1).trim();
    if (!process.env[key]) process.env[key] = value;
  }
}
loadEnvLocal();

const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD,
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'khia_portal',
});

function esc(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  if (typeof val === 'number') return String(val);
  if (val instanceof Date) return `'${val.toISOString()}'`;
  if (Array.isArray(val)) {
    if (val.length === 0) return 'ARRAY[]::text[]';
    return 'ARRAY[' + val.map((v) => `'${String(v).replace(/'/g, "''")}'`).join(',') + ']::text[]';
  }
  if (typeof val === 'object') {
    return `'${JSON.stringify(val).replace(/'/g, "''")}'::jsonb`;
  }
  // string (includes numeric-as-string from pg driver)
  return `'${String(val).replace(/'/g, "''")}'`;
}

const TABLES = [
  'exams',
  'exam_areas',
  'exam_questions',
  'exam_files',
  'exam_placement_rules',
  'submissions',
  'submission_answers',
  'submission_area_results',
];

async function main() {
  let out = '-- KHIA 채점 도우미: 로컬 테스트 데이터 → 운영 DB 이전용 SQL\n';
  out += '-- 생성 시각: ' + new Date().toISOString() + '\n\n';
  out += 'BEGIN;\n\n';

  const counts = {};

  for (const table of TABLES) {
    const { rows } = await pool.query(`SELECT * FROM ${table} ORDER BY id`);
    counts[table] = rows.length;
    if (rows.length === 0) {
      out += `-- ${table}: 데이터 없음 (0건)\n\n`;
      continue;
    }
    const columns = Object.keys(rows[0]);
    out += `-- ${table}: ${rows.length}건\n`;
    for (const row of rows) {
      const values = columns.map((c) => esc(row[c])).join(', ');
      out += `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${values}) ON CONFLICT (id) DO NOTHING;\n`;
    }
    out += `SELECT setval('${table}_id_seq', (SELECT COALESCE(MAX(id), 1) FROM ${table}), true);\n\n`;
  }

  out += 'COMMIT;\n';

  const outPath = path.join(__dirname, '..', 'db', 'grading_data_export.sql');
  fs.writeFileSync(outPath, out, 'utf-8');

  console.log('--- 추출 완료 ---');
  for (const t of TABLES) console.log(`${t}: ${counts[t]}건`);
  console.log('생성된 파일: db/grading_data_export.sql');

  await pool.end();
}

main().catch((err) => {
  console.error('오류 발생:', err.message);
  process.exit(1);
});
