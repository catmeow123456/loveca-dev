import { expect, test } from '@playwright/test';
import { installVisualApiMocks, waitForVisualStability } from '../visual/support/mockApp';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });

test('年度来信只在本人拆信后收起，同年可重看，下一年重新投递', async ({ page }, testInfo) => {
  await installVisualApiMocks(page, true);
  let year = 2026;
  await page.route('**/api/annual-recap/availability', (route) =>
    route.fulfill({ json: { data: { enabled: true, hasPersonal: true, year }, error: null } })
  );
  await page.route('**/api/annual-recap/me', (route) =>
    route.fulfill({
      json: {
        data: {
          year,
          calculatedAt: `${year}-12-01T00:00:00Z`,
          excludedCardCodes: [],
          platform: {},
          personal: {
            name: '小星',
            data: { saved: [], logs: [{ mode: '对墙打', date: `${year}-06-13`, time: '19:30' }] },
          },
        },
        error: null,
      },
    })
  );
  await page.goto('/');
  const invitation = page.getByRole('button', { name: /你有一封年度来信/ });
  const reader = page.frameLocator('iframe[title="年度打牌日历"]');
  const open = reader.getByRole('button', { name: '拆开来信' });
  const back = page.getByRole('button', { name: '返回大厅' });
  const shortcut = page.getByRole('button', { name: '年度打牌日历', exact: true });
  await expect(invitation).toBeVisible();
  await expect(shortcut).toHaveCount(0);
  await waitForVisualStability(page);
  await page.screenshot({ path: testInfo.outputPath('lobby-letter.png'), animations: 'disabled' });
  await invitation.click();
  await expect(open).toBeVisible();
  await back.click();
  await invitation.click();
  await open.click();
  await expect(reader.getByRole('heading', { name: '我的打牌日历' })).toBeVisible();
  await back.click();
  await expect(shortcut).toBeVisible();
  await page.reload();
  await expect(shortcut).toBeVisible();
  await expect(invitation).toHaveCount(0);
  year++;
  await page.reload();
  await expect(invitation).toContainText(String(year));
});

test('报告开放时无个人记录的玩家可直达全站篇，关闭时收回入口', async ({ page }) => {
  await installVisualApiMocks(page, true);
  let enabled = true;
  await page.route('**/api/annual-recap/availability', (route) =>
    route.fulfill({ json: { data: { year: 2026, enabled, hasPersonal: false }, error: null } })
  );
  await page.route('**/api/annual-recap/me', (route) =>
    route.fulfill({
      json: {
        data: {
          year: 2026,
          calculatedAt: '2026-12-01T00:00:00Z',
          excludedCardCodes: [],
          platform: {
            cardUsage: [],
            cardPartners: [],
            activity: {
              hours: { practice: Array(24).fill(0), human: Array(24).fill(0) },
              entertainment: {},
            },
          },
          personal: { name: '小星', data: null },
        },
        error: null,
      },
    })
  );
  await page.goto('/');
  const entry = page.getByRole('button', { name: '年度打牌日历 · 全站篇' });
  await expect(entry).toBeVisible();
  await expect(page.getByRole('button', { name: /你有一封年度来信/ })).toHaveCount(0);
  await entry.click();
  await expect(
    page.frameLocator('iframe').getByRole('heading', { name: '大家都在几点开局？' })
  ).toBeVisible();
  await page.getByRole('button', { name: '返回大厅' }).click();
  await expect(entry).toBeVisible();
  enabled = false;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(entry).toHaveCount(0);
});
