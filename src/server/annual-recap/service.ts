import { fork } from 'node:child_process';
import { pool } from '../db/pool.js';

export const currentYear = () =>
  Number(
    new Intl.DateTimeFormat('en', { timeZone: 'Asia/Shanghai', year: 'numeric' }).format(new Date())
  );
export const calculationLockClass = 1380270928;

export async function adminStatus(year: number) {
  const result = await pool.query(
    `SELECT $1::int AS year, coalesce(y.enabled,false) AS enabled,
    p.calculated_at AS "calculatedAt", coalesce(y.failed_at > p.calculated_at,y.failed_at IS NOT NULL) AS failed,
    EXISTS(SELECT 1 FROM pg_locks WHERE locktype='advisory' AND database=(SELECT oid FROM pg_database WHERE datname=current_database())
      AND classid=$2 AND objid=$1 AND objsubid=2 AND granted) AS running
    FROM (VALUES(1)) seed(n) LEFT JOIN annual_recap_years y ON y.year=$1 LEFT JOIN annual_recap_platforms p ON p.year=y.year`,
    [year, calculationLockClass]
  );
  return result.rows[0];
}

export async function startCalculation(year: number) {
  const source = import.meta.url.endsWith('.ts');
  const child = fork(
    new URL(source ? './worker.ts' : './worker.js', import.meta.url),
    [String(year)],
    {
      execArgv: source ? ['--import', 'tsx'] : [],
      stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    }
  );
  await new Promise<void>((resolve, reject) => {
    child.once('message', () => resolve());
    child.once('error', reject);
    child.once('close', () => reject(new Error('年度总结计算进程未启动')));
  });
}
