import { entranceCards } from './card-entrance.js';

/** Only the field presentation is SEC-specific. Abilities and entrances keep their base codes. */
export const bp67FieldCards = {
  maki: `${entranceCards.maki}-SEC`,
  kanata: `${entranceCards.kanata}-SEC`,
  you: `${entranceCards.you}-SEC`,
  kotori: `${entranceCards.kotori}-SEC`,
  riko: `${entranceCards.riko}-SEC`,
  kinako: `${entranceCards.kinako}-SEC`,
  mei: `${entranceCards.mei}-SEC`,
  hime: `${entranceCards['hime-bp6']}-SEC`,
} as const;
