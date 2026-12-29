import type { EntranceMeshProfile } from '@/lib/cardEntranceProfiles';
import type { Stage, Room } from './drape';
import type { Role } from './roles';
import { lake } from './lake';
import { harbor } from './harbor';
import { clouds } from './clouds';
import { winter } from './winter';
import { garden } from './garden';
import { rooftop } from './rooftop';
import { station } from './station';
import { meadow } from './meadow';
import { aurora } from './aurora';
import { petals } from './petals';
import { deck } from './deck';
import { fireworks } from './fireworks';
import { regalia } from './regalia';
import { veranda } from './veranda';
import { silk } from './silk';
import { wake } from './wake';
import { ride } from './ride';
import { citrus } from './citrus';
import { willow } from './willow';
import { lily } from './lily';
import { orchard } from './orchard';
import { linen } from './linen';
import { daisy } from './daisy';
import { berry } from './berry';
import { gift } from './gift';
import { solo } from './solo';
import { promise } from './promise';
import { prism } from './prism';
import { tide } from './tide';
import { splash } from './splash';
import { bouquet } from './bouquet';
import { shores } from './shores';
import { souvenir } from './souvenir';
import { pier } from './pier';
import { yoyo } from './yoyo';
import { cabaret } from './cabaret';
import { nocturne } from './nocturne';
import { masque } from './masque';
import { rosette } from './rosette';
import { seaside } from './seaside';
import { terminal } from './terminal';
export const shows: Record<Role, (r: Room, mesh: EntranceMeshProfile) => Stage> = {
  kaho: lake,
  maki: harbor,
  umi: clouds,
  duo: winter,
  shiki: garden,
  kanon: rooftop,
  tomari: station,
  keke: meadow,
  nozomi: aurora,
  hanayo: petals,
  nico: fireworks,
  'nico-bp9': deck,
  kasumi: regalia,
  'sumire-pb2': veranda,
  seras: silk,
  you: wake,
  kinako: ride,
  mei: citrus,
  emma: willow,
  rurino: lily,
  kotori: orchard,
  riko: linen,
  hime: daisy,
  'hime-bp6': berry,
  'maki-bp8': gift,
  lanzhu: solo,
  eli: promise,
  'dia-cl1': prism,
  kanan: tide,
  hanamaru: splash,
  'next-step-trio': bouquet,
  'festival-trio': shores,
  'nico-ai-seras': souvenir,
  'sumire-double': pier,
  'chisato-natsumi': yoyo,
  mari: cabaret,
  yoshiko: nocturne,
  'seras-bp8': masque,
  honoka: rosette,
  shizuku: seaside,
  rina: terminal,
};
