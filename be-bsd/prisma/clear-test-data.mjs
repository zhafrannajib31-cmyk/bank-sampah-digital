import 'dotenv/config';
import pg from 'pg';

/**
 * Mengosongkan data transaksi hasil uji/seed agar pengujian mulai dari nol.
 * Master data (users, units, kategori, harga, artikel) TIDAK dihapus.
 * Jalankan dari be-bsd: node prisma/clear-test-data.mjs
 */
const url = process.env.DATABASE_URL ?? '';
const isLocal = /(localhost|127\.0\.0\.1|::1|\.internal)/.test(url);
if (!isLocal && !process.argv.includes('--force')) {
  throw new Error(
    'DATABASE_URL bukan database lokal/terkelola internal. Tambahkan --force bila memang ingin mengosongkan.',
  );
}

// Urut anak -> induk supaya foreign key tidak menghalangi.
const TABLES = [
  'transaction_events',
  'transactions',
  'pickup_trackings',
  'deposit_items',
  'deposits',
  'withdrawals',
  'promo_claims',
  'notifications',
];

const client = new pg.Client({ connectionString: url });
await client.connect();

async function rows(table) {
  const { rows } = await client.query(`SELECT count(*)::int AS n FROM "${table}"`);
  return rows[0].n;
}

async function printCounts(label) {
  console.log(label);
  for (const table of TABLES) console.log(`  ${table}: ${await rows(table)}`);
}

await printCounts('Sebelum:');

await client.query('BEGIN');
for (const table of TABLES) await client.query(`DELETE FROM "${table}"`);
await client.query('COMMIT');

await printCounts('Sesudah:');

// Trigger PostgreSQL menghitung ulang saldo; query di bawah hanya verifikasi.
const { rows: users } = await client.query(
  `SELECT email, COALESCE(saldo, 0)::text AS saldo FROM users ORDER BY email`,
);
console.log('Saldo per akun:');
for (const user of users) console.log(`  ${user.email}: ${user.saldo}`);

await client.end();
