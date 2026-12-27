import type { Stage, Room } from './drape';
import type { Role } from './roles';
import { lake } from './lake';
import { harbor } from './harbor';
import { clouds } from './clouds';
import { winter } from './winter';
export const shows: Record<Role, (r: Room) => Stage> = {
  kaho: lake,
  maki: harbor,
  umi: clouds,
  duo: winter,
};
