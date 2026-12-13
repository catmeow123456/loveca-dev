import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import {
  CardAbilityCategory,
  type CardAbilityDefinition,
} from '../../src/application/card-effects/ability-definition-types.js';
import {
  BP4_003_ACTIVATED_ABILITY_ID,
  ELI_ACTIVATED_ABILITY_ID,
  PB1_019_ACTIVATED_ABILITY_ID,
  RIN_ACTIVATED_ABILITY_ID,
} from '../../src/application/card-effects/ability-ids.js';
import { CARD_ABILITY_DEFINITIONS } from '../../src/application/card-effects/definitions/index.js';
import { GRANTED_ABILITY_DEFINITIONS } from '../../src/application/card-effects/definitions/granted.js';
import { getBaseCardCode } from '../../src/shared/utils/card-code.js';
import { rawOnlyWorkflows, summaryExamples } from './battle-log-evidence.js';

const statuses = [
  'RAW_ONLY',
  'BASIC',
  'STRUCTURED',
  'EXPLAINED',
  'PASSIVE',
  'UNVERIFIED',
  'EXCLUDED',
] as const;
type Status = (typeof statuses)[number];
type Registration = { abilityId: string; registry: 'starter' | 'activated'; workflow: string };
type Example = (typeof summaryExamples)[number];

export interface InventoryRow {
  baseCardCode: string | null;
  abilityId: string;
  category: CardAbilityCategory;
  sourceZone: CardAbilityDefinition['sourceZone'];
  triggerCondition: CardAbilityDefinition['triggerCondition'] | null;
  workflow: string | null;
  status: Status;
  fileSummaryKinds: string[];
  examples: Example[];
}

// 历史起动入口只为兼容旧步骤保留。不能从注册表反推出两条新卡效。
const aliases = new Map([
  [ELI_ACTIVATED_ABILITY_ID, PB1_019_ACTIVATED_ABILITY_ID],
  [BP4_003_ACTIVATED_ABILITY_ID, RIN_ACTIVATED_ABILITY_ID],
]);

function definitionKey(row: InventoryRow) {
  return JSON.stringify([row.abilityId, row.category, row.sourceZone, row.triggerCondition]);
}

function rowKey(row: InventoryRow) {
  return JSON.stringify([row.baseCardCode, definitionKey(row)]);
}

// 只提供定位源码的线索，不能据此断言一个能力、费用分支或目标选择一定发出摘要。
function readFileSummaryKinds(workflow: string) {
  const source = readFileSync(
    resolve(__dirname, '../../src/application/card-effects/workflows', workflow),
    'utf8'
  );
  const matches = source.matchAll(/\beffectKind:\s*['"]([A-Z_]+)['"]/g);
  return [...new Set(Array.from(matches, (match) => match[1]))].sort();
}

function buildInventory(registrations: Registration[]) {
  const handlers = new Map<string, Registration>();
  for (const entry of registrations) {
    if (handlers.has(entry.abilityId)) throw new Error('重复注册 ' + entry.abilityId);
    handlers.set(entry.abilityId, entry);
  }
  const excluded = [];
  for (const [abilityId, target] of aliases) {
    const entry = handlers.get(abilityId);
    if (!entry) continue;
    if (entry.registry !== 'activated' || handlers.get(target)?.workflow !== entry.workflow) {
      throw new Error('兼容入口与目标不一致 ' + abilityId);
    }
    excluded.push({ ...entry, target, status: 'EXCLUDED' });
    handlers.delete(abilityId);
  }

  const rows: InventoryRow[] = [];
  const used = new Set<string>();
  const kinds = new Map<string, string[]>();
  function addDefinition(definition: CardAbilityDefinition, granted: boolean) {
    const { abilityId, category, sourceZone, triggerCondition, baseCardCodes, implemented } =
      definition;
    if (granted !== (baseCardCodes.length === 0)) throw new Error('基础卡号归属异常 ' + abilityId);
    const passive = category === CardAbilityCategory.CONTINUOUS;
    const entry = handlers.get(abilityId);
    if (implemented && !passive) {
      const expected = definition.queued
        ? 'starter'
        : category === CardAbilityCategory.ACTIVATED
          ? 'activated'
          : null;
      if (!entry || entry.registry !== expected)
        throw new Error('找不到匹配的注册入口 ' + abilityId);
      used.add(abilityId);
    }
    const workflow = entry?.workflow ?? null;
    if (workflow && !kinds.has(workflow)) kinds.set(workflow, readFileSummaryKinds(workflow));
    const fileSummaryKinds = workflow ? kinds.get(workflow)! : [];
    for (const baseCardCode of granted ? [null] : baseCardCodes) {
      let status: Status = 'UNVERIFIED';
      if (!implemented) status = 'EXCLUDED';
      else if (passive) status = 'PASSIVE';
      else if (workflow && rawOnlyWorkflows.has(workflow) && !fileSummaryKinds.length)
        status = 'RAW_ONLY';
      rows.push({
        baseCardCode,
        abilityId,
        category,
        sourceZone,
        triggerCondition: triggerCondition ?? null,
        workflow,
        status,
        fileSummaryKinds,
        examples: [],
      });
    }
  }
  for (const definition of CARD_ABILITY_DEFINITIONS) addDefinition(definition, false);
  for (const definition of GRANTED_ABILITY_DEFINITIONS) addDefinition(definition, true);
  if (
    new Set(rows.map(definitionKey)).size !==
    CARD_ABILITY_DEFINITIONS.length + GRANTED_ABILITY_DEFINITIONS.length
  ) {
    throw new Error('能力定义无法唯一定位，请核对来源和触发条件');
  }
  for (const id of handlers.keys()) {
    if (!used.has(id)) throw new Error('发现没有对应定义的注册入口 ' + id);
  }
  if (new Set(rows.map(rowKey)).size !== rows.length)
    throw new Error('台账键重复，请区分触发条件或来源');

  const testFiles = new Map<string, string>();
  for (const example of summaryExamples) {
    const matches = rows.filter(
      (row) =>
        row.abilityId === example.abilityId &&
        row.baseCardCode === example.baseCardCode &&
        (example.triggerCondition === undefined ||
          example.triggerCondition === row.triggerCondition)
    );
    const row = matches[0];
    // 登记入口可能委托其他工作流写摘要，不能要求本文件出现相应字面量。
    if (matches.length !== 1 || !row.workflow || row.status === 'EXCLUDED') {
      throw new Error('公开摘要样例失效或无法唯一定位触发条件 ' + example.abilityId);
    }
    // 文件级检查仅用于提醒复核。具体分支的实际行为仍由对应的集成测试验证。
    const test =
      testFiles.get(example.testFile) ??
      readFileSync(resolve(__dirname, '../..', example.testFile), 'utf8');
    testFiles.set(example.testFile, test);
    if (
      !test.includes('getPublicEventsSince') ||
      !test.includes('CardEffectSummary') ||
      !test.includes(example.kind) ||
      !test.includes(example.caseList ? `.each(${example.caseList})` : example.baseCardCode)
    ) {
      throw new Error('请复核公开事件断言 ' + example.testFile);
    }
    row.status = 'STRUCTURED';
    row.examples.push(example);
  }
  rows.sort((a, b) => rowKey(a).localeCompare(rowKey(b), 'en'));
  return { rows, excluded };
}

function summarize(rows: InventoryRow[]) {
  const printed = rows.filter((row) => row.baseCardCode !== null);
  return {
    definitions: new Set(rows.map(definitionKey)).size,
    abilityIds: new Set(rows.map((row) => row.abilityId)).size,
    baseCards: new Set(printed.map((row) => row.baseCardCode)).size,
    cardAbilities: new Set(printed.map((row) => JSON.stringify([row.baseCardCode, row.abilityId])))
      .size,
    rows: rows.length,
    workflows: new Set(rows.map((row) => row.workflow).filter(Boolean)).size,
    byStatus: Object.fromEntries(
      statuses.map((status) => [status, rows.filter((row) => row.status === status).length])
    ),
    unverifiedWithFileHint: rows.filter(
      (row) => row.status === 'UNVERIFIED' && row.fileSummaryKinds.length
    ).length,
  };
}

function printTopWorkflows(rows: InventoryRow[]) {
  const groups = new Map<string, InventoryRow[]>();
  for (const row of rows) {
    if (!row.workflow?.startsWith('shared/')) continue;
    if (!groups.has(row.workflow)) groups.set(row.workflow, []);
    groups.get(row.workflow)!.push(row);
  }
  const ranked = Array.from(groups, ([workflow, group]) => ({
    workflow,
    ...summarize(group),
  })).sort((a, b) => b.baseCards - a.baseCards || a.workflow.localeCompare(b.workflow, 'en'));
  console.log('\n基础卡数最多的共享工作流（各组可能包含同一张卡）');
  for (const group of ranked.slice(0, 10)) {
    console.log(
      `${group.baseCards} 张 · ${group.abilityIds} 个能力 ID · ${group.byStatus.STRUCTURED} 行有摘要样例  ${group.workflow}`
    );
  }
}

export function compareRows(before: InventoryRow[], after: InventoryRow[]) {
  const previous = new Map(before.map((row) => [rowKey(row), row]));
  const added = [];
  const changed = [];
  for (const row of after) {
    const key = rowKey(row);
    const old = previous.get(key);
    if (!old) added.push(row);
    else if (!isDeepStrictEqual(old, row)) changed.push({ before: old, after: row });
    previous.delete(key);
  }
  return { added, removed: [...previous.values()], changed };
}

function describeRow(row: InventoryRow) {
  return [
    row.baseCardCode ?? '授予',
    row.abilityId,
    row.triggerCondition ?? row.category,
    row.workflow ?? '—',
    row.status,
    row.fileSummaryKinds.join(',') || '—',
  ].join('\t');
}

export function runAudit(registrations: Registration[], args: string[]) {
  const { values } = parseArgs({
    args,
    options: {
      card: { type: 'string' },
      ability: { type: 'string' },
      workflow: { type: 'string' },
      status: { type: 'string' },
      json: { type: 'boolean' },
      list: { type: 'boolean' },
      help: { type: 'boolean' },
      compare: { type: 'string' },
    },
  });
  if (values.help) {
    console.log(
      'pnpm logs:audit [--card 基础或完整卡号] [--ability 能力ID] [--workflow 文件名片段] [--status 状态] [--list | --json]'
    );
    console.log('状态可选 ' + statuses.join('、'));
    console.log('pnpm logs:audit --compare 全量台账.json [--json]');
    return;
  }
  const { card, ability, workflow, status } = values;
  if (status !== undefined && !statuses.some((value) => value === status))
    throw new Error('未知状态 ' + status);
  const inventory = buildInventory(registrations);
  const filtered = [card, ability, workflow, status].some((value) => value !== undefined);
  if (values.compare !== undefined) {
    if (filtered || values.list) throw new Error('台账对比仅支持全量数据');
    const baseline = JSON.parse(readFileSync(values.compare, 'utf8'));
    if (
      baseline?.scope !== 'all' ||
      !Array.isArray(baseline.rows) ||
      baseline.rows.length !== baseline.summary?.rows
    ) {
      throw new Error('请使用未筛选的 --json 全量台账作为基线');
    }
    const diff = compareRows(baseline.rows, inventory.rows);
    if (values.json) console.log(JSON.stringify(diff, null, 2));
    else {
      console.log(
        `新增 ${diff.added.length} · 移除 ${diff.removed.length} · 变更 ${diff.changed.length}`
      );
      for (const row of diff.added) console.log('+ ' + describeRow(row));
      for (const row of diff.removed) console.log('- ' + describeRow(row));
      for (const { before, after } of diff.changed) {
        const detail =
          describeRow(before) === describeRow(after) ? '样例变更，详见 --json' : describeRow(after);
        console.log('~ ' + describeRow(before) + ' → ' + detail);
      }
    }
    return;
  }
  const base = card === undefined ? undefined : getBaseCardCode(card);
  const rows = inventory.rows.filter(
    (row) =>
      (base === undefined || row.baseCardCode === base) &&
      (ability === undefined || row.abilityId === ability) &&
      (workflow === undefined || row.workflow?.includes(workflow)) &&
      (status === undefined || row.status === status)
  );
  const excluded = inventory.excluded.filter(
    (row) =>
      base === undefined &&
      (ability === undefined || row.abilityId === ability) &&
      (workflow === undefined || row.workflow.includes(workflow)) &&
      (status === undefined || row.status === status)
  );
  const summary = summarize(rows);
  if (values.json) {
    console.log(
      JSON.stringify({ scope: filtered ? 'filtered' : 'all', summary, excluded, rows }, null, 2)
    );
    return;
  }
  console.log(
    `定义 ${summary.definitions} · 能力 ID ${summary.abilityIds} · 基础卡 ${summary.baseCards} · 卡与能力组合 ${summary.cardAbilities} · 工作流 ${summary.workflows} · 台账 ${summary.rows} 行`
  );
  console.log(
    '定义展开行 ' +
      Object.entries(summary.byStatus)
        .map(([key, count]) => key + ' ' + count)
        .join(' · ')
  );
  console.log(
    `待核验中有 ${summary.unverifiedWithFileHint} 行所在文件出现摘要线索。STRUCTURED 仅表示有具体分支样例。另列兼容入口 ${excluded.length} 个。`
  );
  if (values.list || filtered) {
    for (const row of rows) {
      console.log(describeRow(row));
      for (const example of row.examples)
        console.log('  ' + example.kind + '  ' + example.branch + '  ' + example.testFile);
    }
    for (const entry of excluded)
      console.log('EXCLUDED  ' + entry.abilityId + ' → ' + entry.target);
  } else printTopWorkflows(rows);
}
