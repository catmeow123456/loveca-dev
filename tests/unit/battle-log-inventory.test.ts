import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { compareRows, type InventoryRow } from '../../scripts/lib/battle-log-inventory';
import {
  BP4_003_ACTIVATED_ABILITY_ID,
  ELI_ACTIVATED_ABILITY_ID,
  GENERIC_DISCARD_LOOK_TOP_ABILITY_ID,
  HS_BP8_005_NO_OTHER_DOLLCHESTRA_SEND_SELF_ABILITY_ID,
  S_PB2_017_GRANTED_OPPONENT_PERFORMANCE_END_CLEAR_REMAINING_HEARTS_ABILITY_ID,
  SP_BP5_004_AUTO_OWN_EFFECT_MOVE_OR_PLACE_ENERGY_DRAW_RED_HEART_ABILITY_ID,
} from '../../src/application/card-effects/ability-ids';
import { CARD_ABILITY_DEFINITIONS } from '../../src/application/card-effects/definitions';
import { GRANTED_ABILITY_DEFINITIONS } from '../../src/application/card-effects/definitions/granted';
import { CardAbilityCategory } from '../../src/application/card-effects/ability-definition-types';
import { discardLookTopLogCases } from '../helpers/discard-look-top-log-cases';
import { drawThenDiscardLogCases } from '../helpers/draw-then-discard-log-cases';
import { memberOnEnterDrawLogCases } from '../helpers/member-on-enter-draw-log-cases';
import { waitingRoomToHandLogCases } from '../helpers/waiting-room-to-hand-log-cases';
import { selfSacrificeRecoveryLogCases } from '../helpers/self-sacrifice-recovery-log-cases';

function readInventory(...filters: string[]) {
  const output = execFileSync(
    process.execPath,
    ['scripts/audit-battle-log.cjs', '--json', ...filters],
    {
      encoding: 'utf8',
      maxBuffer: 8 * 1024 * 1024,
    }
  );
  return JSON.parse(output) as {
    scope: 'all' | 'filtered';
    rows: InventoryRow[];
    excluded: { abilityId: string; target: string }[];
    summary: { rows: number; definitions: number; abilityIds: number; baseCards: number };
  };
}

describe('battle log inventory', () => {
  const { summary, rows, excluded } = readInventory();

  it('covers the definition catalog without counting resolver aliases as abilities', () => {
    const definitions = [...CARD_ABILITY_DEFINITIONS, ...GRANTED_ABILITY_DEFINITIONS];
    const ids = new Set(definitions.map((def) => def.abilityId));
    const bases = definitions.flatMap((def) => def.baseCardCodes);
    expect(summary).toMatchObject({
      definitions: definitions.length,
      abilityIds: ids.size,
      baseCards: new Set(bases).size,
      rows: bases.length + GRANTED_ABILITY_DEFINITIONS.length,
    });
    expect(rows).toHaveLength(summary.rows);
    expect(excluded.map((entry) => entry.abilityId)).toEqual(
      expect.arrayContaining([ELI_ACTIVATED_ABILITY_ID, BP4_003_ACTIVATED_ABILITY_ID])
    );
    for (const entry of excluded) {
      expect(ids.has(entry.abilityId)).toBe(false);
      expect(ids.has(entry.target)).toBe(true);
    }
    const passive = rows.filter((row) => row.category === CardAbilityCategory.CONTINUOUS);
    expect(passive.length).toBeGreaterThan(0);
    expect(passive.every((row) => row.status === 'PASSIVE' && row.workflow === null)).toBe(true);
  });

  it('keeps grants and state triggers even without an intrinsic card or event type', () => {
    const granted = rows.find(
      (row) =>
        row.abilityId ===
        S_PB2_017_GRANTED_OPPONENT_PERFORMANCE_END_CLEAR_REMAINING_HEARTS_ABILITY_ID
    );
    expect(granted?.baseCardCode).toBeNull();
    expect(granted?.workflow).toBeTypeOf('string');
    expect(
      rows.find((row) => row.abilityId === HS_BP8_005_NO_OTHER_DOLLCHESTRA_SEND_SELF_ABILITY_ID)
    ).toMatchObject({ triggerCondition: null, workflow: 'cards/hs-bp8-005-kosuzu.ts' });
  });

  it('preserves distinct triggers for the same card and ability when filtering by print', () => {
    const result = readInventory(
      '--card',
      'PL!SP-bp5-004-P',
      '--ability',
      SP_BP5_004_AUTO_OWN_EFFECT_MOVE_OR_PLACE_ENERGY_DRAW_RED_HEART_ABILITY_ID
    );
    expect(result.scope).toBe('filtered');
    expect(result.summary).toMatchObject({
      definitions: 2,
      abilityIds: 1,
      baseCards: 1,
      cardAbilities: 1,
    });
    expect(result.rows.map((row) => row.triggerCondition).sort()).toEqual([
      'ON_ENERGY_PLACED_BY_CARD_EFFECT',
      'ON_MEMBER_SLOT_MOVED',
    ]);
    expect(result.excluded).toEqual([]);
  });

  it('distinguishes multiple examples and delegated writes from unverified file hints', () => {
    const family = rows.filter((row) => row.abilityId === GENERIC_DISCARD_LOOK_TOP_ABILITY_ID);
    expect(family.find((row) => row.baseCardCode === 'PL!SP-bp2-007')).toMatchObject({
      status: 'STRUCTURED',
      examples: expect.arrayContaining([
        expect.objectContaining({ testFile: 'tests/integration/discard-look-top-log.test.ts' }),
        expect.objectContaining({
          testFile: 'tests/integration/discard-look-top-select-to-hand.test.ts',
        }),
      ]),
    });
    expect(
      rows.some(
        (row) =>
          row.status === 'UNVERIFIED' &&
          row.fileSummaryKinds.includes('DISCARD_LOOK_TOP_SELECT_TO_HAND')
      )
    ).toBe(true);
    expect(rows.find((row) => row.workflow === 'cards/hs-bp2-003-kozue.ts')).toMatchObject({
      status: 'STRUCTURED',
      examples: [{ kind: 'ARRANGE_INSPECTED_DECK_TOP' }],
    });
  });

  it('selects both on-enter and live-success registrations of the direct mill pilot', () => {
    const result = readInventory('--workflow', 'direct-mill-top');
    expect(result.rows.every((row) => row.workflow === 'shared/direct-mill-top.ts')).toBe(true);
    expect(result.rows.map((row) => row.category)).toEqual(
      expect.arrayContaining(['ON_ENTER', 'LIVE_SUCCESS'])
    );
    const tested = result.rows.filter(
      (row) =>
        row.status === 'STRUCTURED' &&
        row.examples.some((example) => example.kind === 'DIRECT_MILL_TOP')
    );
    expect(tested.map((row) => row.baseCardCode)).toEqual(
      expect.arrayContaining(['PL!S-cl1-001', 'PL!N-bp7-031'])
    );
  });

  it.each([
    [
      'shared/discard-look-top-select-to-hand.ts',
      'DISCARD_LOOK_TOP_SELECT_TO_HAND',
      discardLookTopLogCases,
    ],
    ['shared/draw-then-discard.ts', 'DRAW_THEN_DISCARD', drawThenDiscardLogCases],
    ['shared/member-on-enter-draw.ts', 'DRAW', memberOnEnterDrawLogCases],
    ['shared/waiting-room-to-hand.ts', 'RECOVER_FROM_WAITING_ROOM', waitingRoomToHandLogCases],
    [
      'shared/self-sacrifice-waiting-room-to-hand.ts',
      'SELF_SACRIFICE_RECOVER_FROM_WAITING_ROOM',
      selfSacrificeRecoveryLogCases,
    ],
  ] as const)('matches registrations in %s to actual public log cases', (workflow, kind, cases) => {
    const registered = rows.filter((row) => row.workflow === workflow);
    const key = (row: { baseCardCode: string | null; abilityId: string }) =>
      `${row.baseCardCode} / ${row.abilityId}`;
    expect(registered.length).toBeGreaterThan(0);
    expect(cases.map(key).sort()).toEqual(registered.map(key).sort());
    for (const row of registered) {
      expect(row.status, key(row)).toBe('STRUCTURED');
      expect(
        row.examples.map((example) => example.kind),
        key(row)
      ).toContain(kind);
    }
  });

  it('filters evidence without including neighboring rows of the same workflow', () => {
    const result = readInventory(
      '--workflow',
      'self-sacrifice-waiting-room-to-hand',
      '--status',
      'STRUCTURED'
    );
    expect(result.rows.length).toBeGreaterThan(0);
    expect(result.rows).toEqual(
      rows.filter(
        (row) =>
          row.workflow === 'shared/self-sacrifice-waiting-room-to-hand.ts' &&
          row.examples.length > 0
      )
    );
    expect(result.excluded).toEqual([]);
  });

  it('compares stable keys instead of report order or ability ID alone', () => {
    const [first, second] = rows.filter(
      (row) =>
        row.abilityId === SP_BP5_004_AUTO_OWN_EFFECT_MOVE_OR_PLACE_ENERGY_DRAW_RED_HEART_ABILITY_ID
    );
    const changed = { ...second, workflow: 'shared/example.ts' };
    const added = { ...first, baseCardCode: 'another-card' };
    expect(compareRows([first, second], [second, first])).toEqual({
      added: [],
      removed: [],
      changed: [],
    });
    expect(compareRows([first, second], [changed, added])).toEqual({
      added: [added],
      removed: [first],
      changed: [{ before: second, after: changed }],
    });
  });
});
