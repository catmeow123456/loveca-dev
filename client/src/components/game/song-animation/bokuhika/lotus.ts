import { BOKUHIKA_CAST as cast, type BokuhikaContribution } from '../bokuhikaCast';
import { bokuhikaTiming, lightOrder, smooth } from './timing';
import { renderer, QUAD, type RenderTarget } from './gpu';
import { layout, makeAtlas, receiverMask, type Layout } from './layout';
import world from './shaders/world.glsl?raw';
import pond from './shaders/pond.frag?raw';
import bloomVS from './shaders/bloom.vert?raw';
import bloomFS from './shaders/bloom.frag?raw';
import cardVS from './shaders/card.vert?raw';
import cardFS from './shaders/card.frag?raw';
import flare from './shaders/flare.frag?raw';
import blur from './shaders/blur.frag?raw';
import compose from './shaders/compose.frag?raw';
import mistVS from './shaders/atmosphere.vert?raw';
import mistFS from './shaders/atmosphere.frag?raw';
import driftVS from './shaders/drift.vert?raw';
import driftFS from './shaders/drift.frag?raw';
import silkVS from './shaders/silk.vert?raw';
import silkFS from './shaders/silk.frag?raw';
export type Lotus = { draw: (t: number) => void; measure: () => void; dispose: () => void };
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
export function createLotus(
  root: HTMLElement,
  images: HTMLImageElement[],
  result: BokuhikaContribution,
  sourceObjectId: string | undefined,
  lost: () => void
): Lotus | null {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const device = renderer(canvas, lost);
  if (!device) return null;
  const g = device;
  try {
    const c = g.gl;
    const cols = 40,
      rows = 48;
    const dimensions = '#define COLUMNS ' + cols + '\n#define ROWS ' + rows + '\n';
    const camera = g.program(QUAD, pond, world),
      flower = g.program(bloomVS, bloomFS, dimensions + world);
    const aura = g.program(QUAD, flare, world),
      songCard = g.program(cardVS, cardFS, world);
    const soften = g.program(QUAD, blur),
      mix = g.program(QUAD, compose, world);
    const petals = g.grid(cols, rows),
      strands = g.grid(2, 63);
    const drift = g.program(driftVS, driftFS, world);
    const haze = g.program(mistVS, mistFS, world),
      silk = g.program(silkVS, silkFS, world);
    const n = result.scoreBonus,
      table = bokuhikaTiming(n);
    const ranks = lightOrder(result);
    const seat = new Float32Array(cast.flatMap((m, i) => [...rgb(m.color), ranks[i]]));
    const source = g.texture(),
      faces = g.texture(),
      song = g.texture();
    g.upload(faces, makeAtlas(images), true);
    g.upload(song, images[0], true);
    const faceAspect = images[0].naturalHeight / images[0].naturalWidth;
    const scene = g.makeTarget(true),
      mid = g.makeTarget(),
      temp = g.makeTarget(),
      low = g.makeTarget(),
      wide = g.makeTarget();
    let l: Layout | undefined;
    function measure() {
      l = layout(root, sourceObjectId);
      const { width, height } = l;
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      g.fit(scene, width, height);
      for (const fb of [mid, temp]) g.fit(fb, width / 3, height / 3);
      for (const fb of [low, wide]) g.fit(fb, width / 11, height / 11);
      g.upload(source, receiverMask(l));
      root.dataset.receiver = l.source ? 'card' : 'none';
    }
    function blurInto(src: RenderTarget, fb: RenderTarget, x: number, y: number, extract = false) {
      g.target(fb);
      g.use(soften, { kernel: [x / fb.w, y / fb.h, Number(extract), 0] }, { source: src.tex });
      g.full();
    }
    function draw(t: number) {
      if (!l || c.isContextLost()) return;
      const { w, h, cx, cy, rx, ry, phone, dpr, source: card, cardW } = l;
      const r = t - table.release,
        a = Number(table.all);
      const night =
        smooth(0, 404, t) * (1 - smooth(table.duration - (a ? 629 : 507), table.duration - 88, t));
      let energy = 0;
      for (let i = 0; i < n; i++) {
        const launch = table.first + table.stagger * i;
        energy += smooth(launch + 80, launch + table.fly, t) / n;
      }
      const gathered = energy * (0.4 + n * 0.066) * (1 - smooth(210, 760, r));
      const peak = n
        ? smooth(64, 212, r) * (1 - smooth(236, 651 + a * 114, r)) * (0.312 + 0.062 * n + 0.13 * a)
        : 0;
      const remaining = table.duration - t;
      const show =
        smooth(a ? 124 : 61, a ? 268 : 176, r) * smooth(a ? 309 : 197, a ? 512 : 405, remaining);
      const focal =
        1 - 0.12 * (1 - smooth(a ? 95 : 56, a ? 327 : 219, r)) + 0.015 * smooth(350, 813, r);
      const cardSize = cardW * focal * (a ? 1.075 : 1);
      const data = {
        frame: [w, h, cx, cy],
        lens: [rx, ry, phone, dpr],
        bearings: l.bearings,
        cue: [n, r],
        elapsed: t,
        wave: [table.first, table.stagger, table.fly, table.duration - t],
        seat,
        shine: [night, gathered, peak, show],
        origin: card
          ? [card.x + card.w * 0.5, card.y + card.h * 0.5, card.w, card.h]
          : [cx, cy, 0, 0],
        card: [cx, cy, cardSize, cardSize * faceAspect],
      };
      g.target(scene);
      c.disable(c.BLEND);
      c.disable(c.DEPTH_TEST);
      c.depthMask(true);
      c.clear(c.DEPTH_BUFFER_BIT);
      g.use(camera, data, { boundaries: source });
      g.full();
      c.enable(c.BLEND);
      c.blendFunc(c.ONE, c.ONE_MINUS_SRC_ALPHA);
      // Draw the submerged lights behind the depth-tested petals, then the air above them.
      const light = (pass: number, copies: number) => {
        g.use(haze, { ...data, family: pass });
        g.rect(copies);
      };
      const scatter = (depthSlice: number, copies: number) => {
        g.use(drift, { ...data, depthSlice });
        g.rect(copies);
      };
      light(0, 438);
      scatter(0, 57);
      if (t > 145 && r < 1050) {
        c.enable(c.DEPTH_TEST);
        c.depthFunc(c.LEQUAL);
        g.use(flower, data, { faces });
        petals(54);
        c.disable(c.DEPTH_TEST);
      }
      light(1, 148);
      if (n && r < 422) {
        g.use(silk, data);
        strands(27);
        light(2, 119);
        light(5, 18);
      }
      if (a && r > 0) light(3, 79);
      if (n && r > 0) light(4, 293);
      scatter(1, 15);
      if (a && r > 77) scatter(2, 48);
      g.use(aura, data);
      g.full();
      if (show > 0) {
        g.use(songCard, data, { song });
        g.rect();
      }
      c.disable(c.BLEND);
      // Two small separable blurs, without a second full-size glow target.
      blurInto(scene, temp, 1, 0, true);
      blurInto(temp, mid, 0, 1);
      blurInto(mid, low, 1.25, 0);
      blurInto(low, wide, 0, 1.25);
      g.target(null);
      g.use(mix, data, { scene: scene.tex, narrow: mid.tex, wide: wide.tex });
      g.full();
    }
    root.append(canvas);
    return {
      measure,
      draw,
      dispose() {
        canvas.remove();
        g.dispose();
      },
    };
  } catch (err) {
    g.dispose();
    throw err;
  }
}
