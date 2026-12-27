import { glow, fade, spark, pulse, type C } from '../ren/light';
import { type Room, spot } from './drape';
import { water } from './optics';

// The tower, suspension bridge and downstage lamps all belong to one painted
// plate. Locate the waterline after the portrait crop, never from the viewport.
export function waterfront(room: Room) {
  const { w, scale: u, map, hasPlate, seeded } = room;
  const shore = map(0.1, 0.65).y;
  // Bright windows sampled once from the 1672 × 941 plate at authoring time.
  // Avoid a synchronous GPU readback on the opening frame.
  const lights = hasPlate
    ? [
        [8, 604],
        [14, 508],
        [42, 602],
        [52, 516],
        [68, 474],
        [80, 604],
        [110, 510],
        [120, 600],
        [140, 554],
        [184, 602],
        [190, 564],
        [220, 602],
        [220, 496],
        [264, 558],
        [272, 604],
        [302, 566],
        [310, 604],
        [348, 604],
        [396, 588],
        [432, 604],
        [502, 602],
        [546, 604],
        [584, 604],
        [640, 604],
        [1074, 604],
        [1120, 604],
        [1192, 604],
        [1242, 588],
        [1274, 602],
        [1306, 570],
        [1314, 604],
        [1348, 556],
        [1350, 604],
        [1400, 594],
        [1406, 548],
        [1456, 586],
        [1506, 578],
        [1562, 574],
        [1624, 528],
        [1626, 568],
        [1640, 604],
        [1668, 566],
      ]
        .map(([x, y], i) => ({ ...seeded[i + 20], ...map(x / 1672, y / 941), west: x < 836 }))
        .filter((a) => a.x > 0 && a.x < w && (a.west ? a.x < w * 0.41 : a.x > w * 0.59))
    : [];
  const lamps = [0.041, 0.085, 0.13, 0.873, 0.916, 0.96].map((x, i) =>
    map(x, [0.828, 0.812, 0.794][i < 3 ? i : 5 - i])
  );
  const stars = seeded.slice(0, 52);
  return (c: C, t: number, tint: string, strength: number) => {
    c.save();
    c.globalCompositeOperation = 'screen';
    const settle = fade(85, 363, t);
    for (const a of stars) {
      const x = a.x * w,
        y = a.y * shore * 0.77,
        phase = Math.sin(a.phase + t * (0.002 + a.f * 0.0015));
      const power = (0.33 + phase * 0.22) * a.a;
      if (a.r > 0.87) spark(c, x, y, (1.1 + 3.7 * a.speed) * u, '#c3eaff', power * settle, 0.13);
      else spot(c, x, y, (0.32 + 0.78 * a.speed) * u, '#ebf9ff', power);
    }
    for (const a of lights) {
      const show = pulse(t, 420 + Math.abs(a.x / w - 0.5) * 1360, 299);
      const level =
        (0.71 + 0.29 * a.a) *
        (0.17 + 0.135 * Math.sin(a.phase + 0.002 * t) + show * 0.42 + strength * 0.25);
      const tone = a.r > 0.33 ? '#ffca88' : '#9eecff';
      glow(c, a.x, a.y, (3 + a.f * 10) * u, (2 + a.f * 6) * u, tone, level);
      if (a.f > 0.87) glow(c, a.x, a.y, 18 * u, 1.2 * u, tone, level * 0.66);
    }
    for (const lamp of lamps) {
      if (Math.abs(lamp.x - w / 2) < 0.21 * w || !hasPlate) continue;
      const value = (0.12 + strength * 0.43) * settle;
      glow(c, lamp.x, lamp.y, 57 * u, 29 * u, tint, value);
      glow(c, lamp.x, lamp.y, 38 * u, 2.9 * u, '#ffeac5', value);
    }
    c.restore();
  };
}

// A source in the sky gets a broken, foreshortened echo in the water, stopping
// at the stage. Keep the centre and the lettering free of bright reflections.
export function reflected(
  c: C,
  r: Room,
  t: number,
  x: number,
  color: string,
  strength: number,
  index: number
) {
  if (strength < 0.008) return;
  const y = r.map(0.1, 0.65).y,
    depth = r.map(0.1, 0.78).y - y;
  const width = Math.min(r.w * 0.2, Math.max(61 * r.scale, depth * 1.28));
  glow(c, x, y - depth * 0.07, width * 1.22, depth * 0.644, color, strength * 0.58);
  glow(c, x, y + depth * 0.42, width * 0.72, depth * 0.69, color, strength * 0.38);
  water(c, r, t, { x, y }, depth, width, color, strength * 0.96, 29, index);
}
