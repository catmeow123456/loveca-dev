import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/require-auth.js';
import { requireAdmin } from '../middleware/require-admin.js';
import { validate } from '../middleware/validate.js';
import { pool } from '../db/pool.js';
import { adminStatus, currentYear, startCalculation } from '../annual-recap/service.js';
import { annualCardUsageExclusions } from '../annual-recap/card-usage-exclusions.js';

export const annualRecapRouter = Router();
annualRecapRouter.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
}, requireAuth);
annualRecapRouter.get('/availability', async (req, res) => {
  const year = currentYear();
  const r = await pool.query(
    `SELECT enabled, enabled AND EXISTS (
      SELECT 1 FROM annual_recap_players WHERE year=$1 AND user_id=$2
    ) AS "hasPersonal" FROM annual_recap_years WHERE year=$1`,
    [year, req.user!.id]
  );
  res.json({
    data: { year, ...(r.rows[0] ?? { enabled: false, hasPersonal: false }) },
    error: null,
  });
});

async function report(res: Response, admin: boolean, userId: string | null) {
  const year = currentYear();
  const r = await pool.query<{
    year: number;
    calculatedAt: Date;
    platform: unknown;
    personal: unknown;
  }>(
    `SELECT s.year,s.calculated_at AS "calculatedAt",s.report AS platform,
    CASE WHEN p.id IS NOT NULL THEN jsonb_build_object('name',coalesce(nullif(p.display_name,''),p.username),'data',u.report) END AS personal
    FROM annual_recap_platforms s JOIN annual_recap_years y USING(year)
    LEFT JOIN profiles p ON p.id=$2::uuid LEFT JOIN annual_recap_players u ON u.year=s.year AND u.user_id=p.id
    WHERE s.year=$1 AND ($3::boolean OR y.enabled) AND ($2::uuid IS NULL OR p.id IS NOT NULL)`,
    [year, userId, admin]
  );
  if (!r.rowCount) {
    res.status(404).json({
      data: null,
      error: { code: 'NOT_AVAILABLE', message: '这份年度报告暂未开放或尚未生成' },
    });
    return;
  }
  res.json({
    data: { ...r.rows[0], excludedCardCodes: [...annualCardUsageExclusions] },
    error: null,
  });
}
annualRecapRouter.get('/me', (req, res) => report(res, false, req.user!.id));
annualRecapRouter.get('/platform', (_req, res) => report(res, false, null));
annualRecapRouter.use('/admin', requireAdmin);
annualRecapRouter.get('/admin/status', async (_req, res) => {
  res.json({ data: await adminStatus(currentYear()), error: null });
});
annualRecapRouter.post('/admin/recalculate', async (_req, res) => {
  const year = currentYear();
  await startCalculation(year);
  res.status(202).json({ data: await adminStatus(year), error: null });
});
annualRecapRouter.put(
  '/admin/visibility',
  validate(z.object({ enabled: z.boolean() })),
  async (req, res) => {
    const year = currentYear(),
      enabled = req.body.enabled as boolean;
    const r = await pool.query(
      `INSERT INTO annual_recap_years(year,enabled)
    SELECT $1,$2 WHERE NOT $2 OR EXISTS(SELECT FROM annual_recap_platforms WHERE year=$1)
    ON CONFLICT(year) DO UPDATE SET enabled=excluded.enabled RETURNING year`,
      [year, enabled]
    );
    if (!r.rowCount) {
      res
        .status(409)
        .json({ data: null, error: { code: 'NO_SNAPSHOT', message: '请先生成今年的年度报告' } });
      return;
    }
    res.json({ data: await adminStatus(year), error: null });
  }
);
annualRecapRouter.get('/admin/platform', (_req, res) => report(res, true, null));
annualRecapRouter.get('/admin/players/:id', (req, res) => {
  const id = z.string().uuid().safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ data: null, error: { code: 'INVALID_ID', message: '用户 ID 无效' } });
    return;
  }
  return report(res, true, id.data);
});
annualRecapRouter.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[annual-recap]', err);
  res
    .status(500)
    .json({ data: null, error: { code: 'RECAP_ERROR', message: '读取或更新年度总结失败' } });
});
