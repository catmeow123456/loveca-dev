import { BOKUHIKA_CAST, type BokuhikaContribution } from '../bokuhikaCast';

export const BOKUHIKA_STILL_MS = 550;
export const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(x, hi));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Canonical seats keep their orientation regardless of the order of the public facts. */
export function lightOrder(result: BokuhikaContribution): number[] {
  let rank = 0;
  return BOKUHIKA_CAST.map(({ id }) => (result.members.includes(id) ? rank++ : -1));
}

/** The clock only controls the drawing. The acknowledged rule event carries the score. */
export function bokuhikaTiming(n: number) {
  const all = n === 9;
  const first = n === 0 ? 0 : all ? 1370 : 1050 + Math.min(5, n - 1) * 39;
  const stagger = 41,
    fly = all ? 574 : 503;
  const last = n ? first + (n - 1) * stagger + fly : 1250;
  const release = last + (all ? 172 : 124);
  const duration = release + (all ? 1306 : n ? 1038 : 990);
  return { n, all, first, stagger, fly, last, release, duration };
}
