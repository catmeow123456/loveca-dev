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
