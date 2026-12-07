import {
  PB1_019_LIKE_SELF_SACRIFICE_MEMBER_BASE_CARD_CODES,
  RIN_LIKE_SELF_SACRIFICE_LIVE_BASE_CARD_CODES,
} from '../../application/card-effects/definitions/shared-abilities.js';

export const annualCardUsageExclusions: ReadonlySet<string> = new Set([
  ...PB1_019_LIKE_SELF_SACRIFICE_MEMBER_BASE_CARD_CODES,
  ...RIN_LIKE_SELF_SACRIFICE_LIVE_BASE_CARD_CODES,
]);
