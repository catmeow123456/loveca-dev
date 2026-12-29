import type { Role } from './roles';
import base from './materials.glsl?raw';
import lake from './lake.glsl?raw';
import bay from './bay.glsl?raw';
import clouds from './clouds.glsl?raw';
import winter from './winter.glsl?raw';
import leaf from './leaf.glsl?raw';
import sunlight from './sunlight.glsl?raw';
import snow from './snow.glsl?raw';
import breeze from './breeze.glsl?raw';

import auroraLight from './aurora.glsl?raw';
import petalsLight from './petals.glsl?raw';
import deckLight from './deck.glsl?raw';
import fireworksLight from './fireworks.glsl?raw';
import regaliaLight from './regalia.glsl?raw';
import verandaLight from './veranda.glsl?raw';
import silkLight from './silk.glsl?raw';
import wakeLight from './wake.glsl?raw';
import rideLight from './ride.glsl?raw';
import citrusLight from './citrus.glsl?raw';
import willowLight from './willow.glsl?raw';
import lilyLight from './lily.glsl?raw';
import orchardLight from './orchard.glsl?raw';
import linenLight from './linen.glsl?raw';
import daisyLight from './daisy.glsl?raw';
import berryLight from './berry.glsl?raw';
import giftLight from './gift.glsl?raw';
import soloLight from './solo.glsl?raw';
import promiseLight from './promise.glsl?raw';
import prismLight from './prism.glsl?raw';
// Sample outlines in the atlas. Place the light in assembled coordinates
// so a hand and the object it holds cross the same line of light.
const posed = `
p=(portraitUV-.045)/.91;
bottom=smoothstep(.615,1.,p.y)*(1.-finish);
`;
import tideLight from './tide.glsl?raw';
import splashLight from './splash.glsl?raw';
import bouquetLight from './bouquet.glsl?raw';
import shoresLight from './shores.glsl?raw';
import souvenirLight from './souvenir.glsl?raw';
import pierLight from './pier.glsl?raw';
import yoyoLight from './yoyo.glsl?raw';
import cabaretLight from './cabaret.glsl?raw';
import nocturneLight from './nocturne.glsl?raw';
import masqueLight from './masque.glsl?raw';
import rosetteLight from './rosette.glsl?raw';
import seasideLight from './seaside.glsl?raw';
import terminalLight from './terminal.glsl?raw';
const material: Record<Role, string> = {
  kaho: lake,
  maki: bay,
  umi: clouds,
  duo: winter,
  shiki: leaf,
  kanon: sunlight,
  tomari: snow,
  keke: breeze,
  nozomi: auroraLight,
  hanayo: petalsLight,
  nico: fireworksLight,
  'nico-bp9': deckLight,
  kasumi: regaliaLight,
  'sumire-pb2': verandaLight,
  seras: silkLight,
  you: wakeLight,
  kinako: rideLight,
  mei: citrusLight,
  emma: willowLight,
  rurino: lilyLight,
  kotori: orchardLight,
  riko: linenLight,
  hime: posed + daisyLight,
  'hime-bp6': posed + berryLight,
  'maki-bp8': posed + giftLight,
  lanzhu: posed + soloLight,
  eli: posed + promiseLight,
  'dia-cl1': posed + prismLight,
  kanan: tideLight,
  hanamaru: splashLight,
  'next-step-trio': bouquetLight,
  'festival-trio': shoresLight,
  'nico-ai-seras': souvenirLight,
  'sumire-double': pierLight,
  'chisato-natsumi': yoyoLight,
  mari: posed + cabaretLight,
  yoshiko: nocturneLight,
  'seras-bp8': masqueLight,
  honoka: posed + rosetteLight,
  shizuku: seasideLight,
  rina: terminalLight,
};
// Lift midtones on the lit side. Preserve the ink and avoid clipping pale
// fabric, skin, the iris and the glass to the same solid white value.
const shoulder = `
vec3 neutral=color.rgb * (1.-bottom*.32) * mix(vec3(.55,.65,.75),vec3(1.),appear);
vec3 extra=col-neutral;
vec3 reflectance=clamp(vec3(1.)-.82*neutral,.15,1.);
vec3 highlightTail=max(vec3(0.),extra)*reflectance;
col=neutral+min(vec3(0.),extra)+highlightTail/(vec3(1.)+highlightTail*.83);
color=vec4(col,alpha);`;

export function repriseLight(role: Role) {
  return base + '\n' + material[role] + shoulder;
}
