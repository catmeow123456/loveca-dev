import { pool } from '../db/pool.js';
import { generateReports, beijingDay } from './generate.js';
import { calculationLockClass } from './service.js';

const year = Number(process.argv[2]);
const db = await pool.connect();
let locked = false;
try {
  locked = (
    await db.query('SELECT pg_try_advisory_lock($1,$2) AS locked', [calculationLockClass, year])
  ).rows[0].locked;
  if (locked) {
    await db.query('INSERT INTO annual_recap_years(year) VALUES($1) ON CONFLICT DO NOTHING', [
      year,
    ]);
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
    const cutoff = (await db.query('SELECT transaction_timestamp() AS cutoff')).rows[0]
      .cutoff as Date;
    if (Number(beijingDay(cutoff).slice(0, 4)) !== year) throw new Error('年度已切换，请重新计算');
    process.send?.('accepted');
    await generateReports(db, year, cutoff);
    await db.query('COMMIT');
  } else {
    process.send?.('accepted');
  }
} catch (error) {
  await db.query('ROLLBACK');
  if (locked) await db.query('UPDATE annual_recap_years SET failed_at=now() WHERE year=$1', [year]);
  console.error('[annual-recap] calculation failed', error);
  process.exitCode = 1;
} finally {
  // Closing this worker's connection also releases its advisory lock after a crash.
  db.release(true);
  await pool.end();
}
