import { expect, test, type Page } from '@playwright/test';
import { DECK_RECORD, prepareVisualPage } from '../visual/support/mockApp';

async function openDeck(page: Page, name: string) {
  await page.getByRole('button', { name: `查看 ${name} 牌表`, exact: true }).click();
  const preview = page.getByRole('dialog', { name, exact: true });
  await expect(preview.getByText('48 / 48')).toBeVisible();
  await expect(preview.getByText('12 / 12')).toHaveCount(2);
  return preview;
}

test('访客从教程选团，离线保存后仍可再复制一副', async ({ page }) => {
  await prepareVisualPage(page, 'light', false);
  await page.goto('/tutorial');
  await page.getByRole('button', { name: '选一副入门卡组' }).click();
  await expect(page).toHaveURL(/\/tutorial\/decks$/);
  await expect(page.getByRole('button', { name: /^查看 .+ 牌表$/ })).toHaveCount(8);
  const preview = await openDeck(page, '虹咲预组');
  await preview.getByRole('button', { name: '复制到我的卡组' }).click();
  await expect(page.getByRole('button', { name: '进入离线模式' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: '进入离线模式' }).click();
  await expect(page.getByPlaceholder('卡组名称', { exact: true })).toHaveValue('虹咲预组');
  await page.getByPlaceholder('卡组名称', { exact: true }).fill('我的虹咲');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByRole('heading', { name: '我的虹咲' })).toBeVisible();
  await page.getByRole('button', { name: '添加推荐卡组' }).click();
  await page.getByRole('button', { name: '使用 虹咲预组', exact: true }).click();
  await expect(page.getByPlaceholder('卡组名称', { exact: true })).toHaveValue('虹咲预组');
  await page.getByRole('button', { name: '取消编辑' }).click();
  await expect(page.getByRole('heading', { name: '我的虹咲' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '虹咲预组', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: '返回入门卡组' }).click();
  await expect(page).toHaveURL(/\/tutorial\/decks$/);
  await page.getByRole('button', { name: '返回新手教程' }).click();
  await expect(page).toHaveURL(/\/tutorial$/);
});

for (const empty of [true, false]) {
  test(`${empty ? '空列表' : '已有卡组'}可从推荐目录直接开始编辑，保存时新增独立卡组`, async ({
    page,
  }) => {
    await prepareVisualPage(page, 'light', true);
    const records = empty ? [] : [DECK_RECORD];
    const writes: string[] = [];
    await page.route('**/api/decks', async (route) => {
      if (route.request().method() === 'POST') {
        writes.push('POST');
        const created = { ...DECK_RECORD, ...route.request().postDataJSON(), id: 'new-starter' };
        records.push(created);
        await route.fulfill({ json: { data: created, error: null } });
      } else {
        await route.fulfill({ json: { data: records, error: null } });
      }
    });
    await page.goto('/?page=deck-manager');
    if (empty) {
      await expect(page.getByRole('button', { name: '绿莲-6弹ver', exact: true })).toBeVisible();
    } else {
      await expect(page.getByRole('heading', { name: DECK_RECORD.name })).toBeVisible();
    }
    await page.getByRole('button', { name: '添加推荐卡组' }).click();
    await page.getByRole('button', { name: '使用 Saint Snow × Aqours', exact: true }).click();
    await expect(page.getByPlaceholder('卡组名称', { exact: true })).toHaveValue(
      'Saint Snow × Aqours'
    );
    expect(writes).toEqual([]);
    await page.getByRole('button', { name: '保存', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Saint Snow × Aqours' })).toBeVisible();
    if (!empty) await expect(page.getByRole('heading', { name: DECK_RECORD.name })).toBeVisible();
    expect(records.at(-1)?.description).toBe('');
    expect(writes).toEqual(['POST']);
  });
}
