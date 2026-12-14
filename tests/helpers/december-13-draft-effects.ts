import {
  createCardInstance,
  type BladeHearts,
  type HeartIcon,
  type MemberCardData,
} from '../../src/domain/entities/card';
import { CardType } from '../../src/shared/types/enums';
import { getBaseCardCode } from '../../src/shared/utils/card-code';
import prints from '../fixtures/december-13-draft-effects.json';

export function getDecember13MemberData(cardCodeOrBase: string): MemberCardData {
  const row = prints.find(
    (card) => card.cardCode === cardCodeOrBase || getBaseCardCode(card.cardCode) === cardCodeOrBase
  );
  if (!row || row.cardType !== CardType.MEMBER) {
    throw new Error(`Missing December 13 member: ${cardCodeOrBase}`);
  }
  return {
    cardCode: row.cardCode,
    cardType: CardType.MEMBER,
    rare: row.rare,
    name: row.nameCn,
    nameCn: row.nameCn,
    nameJp: row.nameJp,
    groupNames: row.groupNames,
    unitName: row.unitName,
    unitNameRaw: row.unitNameRaw,
    cost: row.cost,
    blade: row.blade,
    hearts: row.hearts as HeartIcon[],
    bladeHearts: row.bladeHearts as BladeHearts,
    cardText: row.cardTextCn,
    cardTextCn: row.cardTextCn,
    cardTextJp: row.cardTextJp,
  };
}

export function createDecember13DraftCard(
  cardCodeOrBase: string,
  ownerId: string,
  instanceId: string
) {
  return createCardInstance(getDecember13MemberData(cardCodeOrBase), ownerId, instanceId);
}
