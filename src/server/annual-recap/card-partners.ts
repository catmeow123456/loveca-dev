// Mine recurring packages in distinct 60-card builds. Replaying the same build does not change its support.
import type { rankMainDeckCardUsage } from '../services/ranked-environment-service.js';

type Observation = Parameters<typeof rankMainDeckCardUsage>[0][number];
interface Build {
  players: Set<string>;
  codes: string[];
}
interface Itemset {
  items: number[];
  builds: number[];
}
interface Candidate extends Itemset {
  excess: number;
  lift: number;
}

function intersection(left: number[], right: number[]) {
  const common: number[] = [];
  let i = 0,
    j = 0;
  while (i < left.length && j < right.length) {
    if (left[i] < right[j]) i++;
    else if (left[i] > right[j]) j++;
    else {
      common.push(left[i]);
      i++;
      j++;
    }
  }
  return common;
}

// Compare even a four-card set with a familiar trio plus an independent card, or two independent pairs.
function strongestIndependentBaseline(items: number[], counts: Map<string, number>, total: number) {
  let expected = 0;
  for (let mask = 1; mask < (1 << items.length) - 1; mask += 2) {
    const a: number[] = [],
      b: number[] = [];
    items.forEach((item, i) => (mask & (1 << i) ? a : b).push(item));
    expected = Math.max(
      expected,
      (counts.get(a.join(','))! * counts.get(b.join(','))!) / (total * total)
    );
  }
  return expected;
}

export function findCardPartners(observations: readonly Observation[]) {
  const unique = new Map<string, Build>();
  const cards = new Map<string, Observation['cards'][number]>();
  for (const row of observations) {
    const sorted = [...row.cards].sort((a, b) => (a.baseCardCode < b.baseCardCode ? -1 : 1));
    const fingerprint = JSON.stringify(sorted.map((c) => [c.baseCardCode, c.count]));
    let build = unique.get(fingerprint);
    if (!build) {
      build = { players: new Set(), codes: sorted.map((c) => c.baseCardCode) };
      unique.set(fingerprint, build);
    }
    build.players.add(row.user_id);
    for (const card of sorted) {
      const previous = cards.get(card.baseCardCode);
      if (!previous || card.cardCode < previous.cardCode) cards.set(card.baseCardCode, card);
    }
  }
  const builds = [...unique.values()];
  const total = builds.length;
  const minimum = Math.max(8, Math.ceil(total * 0.03));
  if (total < minimum) return [];
  const codes = [...cards.keys()].sort();
  const postings = new Map(codes.map((code) => [code, [] as number[]]));
  builds.forEach((build, i) => build.codes.forEach((code) => postings.get(code)!.push(i)));
  const counts = new Map<string, number>();
  let level = codes
    .map((code, i) => ({ items: [i], builds: postings.get(code)! }))
    .filter((entry) => entry.builds.length >= minimum);
  const candidates: Candidate[] = [];
  for (let size = 2; size <= 4 && level.length; size++) {
    const buckets = new Map<string, Itemset[]>();
    for (const set of level) {
      counts.set(set.items.join(','), set.builds.length);
      const prefix = set.items.slice(0, -1).join(',');
      const bucket = buckets.get(prefix) ?? [];
      bucket.push(set);
      buckets.set(prefix, bucket);
    }
    const next: Itemset[] = [];
    for (const siblings of buckets.values()) {
      for (let i = 0; i < siblings.length; i++) {
        const left = siblings[i];
        for (let j = i + 1; j < siblings.length; j++) {
          const right = siblings[j];
          const hits = intersection(left.builds, right.builds);
          if (hits.length < minimum) continue;
          const items = [...left.items, right.items[right.items.length - 1]];
          const set = { items, builds: hits };
          if (size < 4) next.push(set);
          const baseline = strongestIndependentBaseline(items, counts, total);
          const observed = hits.length / total;
          const lift = observed / baseline;
          const excess = observed - baseline;
          if (lift >= 1.6 && excess >= 0.025) candidates.push({ ...set, excess, lift });
        }
      }
    }
    level = next;
  }
  // If a quartet and its subsets have identical evidence, show the complete quartet once.
  candidates.sort(
    (a, b) => b.excess - a.excess || b.lift - a.lift || b.items.length - a.items.length
  );
  const selected: Candidate[] = [];
  for (const candidate of candidates) {
    const repeats = selected.some((previous) => {
      if (previous.items.length === candidate.items.length) return true;
      const shared = intersection(candidate.builds, previous.builds).length;
      return shared / Math.min(candidate.builds.length, previous.builds.length) >= 0.75;
    });
    if (repeats) continue;
    const people = new Set<string>();
    for (const index of candidate.builds) {
      for (const id of builds[index].players) people.add(id);
      if (people.size >= 6) break;
    }
    if (people.size >= 6) selected.push(candidate);
    if (selected.length === 3) break;
  }
  selected.sort((a, b) => a.items.length - b.items.length);
  return selected.map((set) => ({
    cardCodes: set.items.map((i) => cards.get(codes[i])!.cardCode),
    buildCount: set.builds.length,
    totalBuilds: total,
    playerCount: new Set(set.builds.flatMap((i) => [...builds[i].players])).size,
    lift: set.lift,
  }));
}
