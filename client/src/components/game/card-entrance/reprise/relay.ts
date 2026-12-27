import { getBattleStageAnchor } from '@/lib/battleUiAnchors';
import {
  doubleRelayTimeline as timing,
  doubleRelayFrame,
  type DoubleRelaySource,
} from '@/lib/doubleRelayEntrance';
import {
  curve,
  ribbon,
  fade,
  pulse,
  clamp,
  glow,
  mix,
  spark,
  seed,
  type Point,
  type C,
} from '@/components/game/card-entrance/ren/light';
import type { composition } from './roles';
import { OrientationState } from '@game/shared/types/enums';
// Curves meet at the red velvet knot. The carriers retain their original orientation
// until the departing cards have disappeared entirely, then the light crosses.
export function doubleRibbons(
  bounds: DOMRect,
  root: HTMLDivElement,
  sources: readonly DoubleRelaySource[],
  p: ReturnType<typeof composition>
) {
  const holders = sources.map((s, index) => {
    const holder = root.querySelector<HTMLImageElement>('[data-pass="' + index + '"]')!;
    const slot = getBattleStageAnchor(s.side, s.slot.toLowerCase() as 'left' | 'center' | 'right');
    const stage = document.querySelector('[data-battle-ui-anchor="' + slot + '"]');
    const r = stage?.firstElementChild?.getBoundingClientRect();
    if (!r?.width || !r.height || !stage || stage.closest('.battle-mobile-drawer')) return null;
    const x = r.left + r.width * 0.5 - bounds.left,
      y = r.top + r.height * 0.5 - bounds.top;
    const turn = s.orientation === OrientationState.WAITING ? 90 : 0;
    Object.assign(holder.style, {
      left: x + 'px',
      top: y + 'px',
      width: r.width + 'px',
      height: r.height + 'px',
    });
    holder.hidden = false;
    return { holder, x, y, turn, w: r.width, h: r.height, index };
  });
  const a = holders[0],
    b = holders[1];
  if (!a || !b) {
    for (const one of holders) if (one) one.holder.hidden = true;
    return null;
  }
  const { width: w, height: h } = bounds;
  const end = { x: p.x + 0.05 * p.w, y: p.y + 0.023 * p.h };
  const reach = Math.min(h * 0.47, w * 0.39);
  const random = seed(499);
  const specks = Array.from({ length: 30 }, () => ({
    s: random(),
    f: random(),
    l: random(),
    r: random(),
    a: random(),
  }));
  const lanes = [a, b]
    .sort((a, b) => a.x - b.x)
    .map((v, i) => {
      const dir = i ? 1 : -1;
      const start = { x: v.x, y: v.y };
      // Palette follows the two public replacements, independent of print and camera.
      const palette =
        v.index === 0
          ? ['#014a6180', '#2ca38e', '#e3ffbf', '#69e3dd', '#b6ffef']
          : ['#570c3680', '#c4164d', '#ffc179', '#ec4377', '#fff5a5'];
      const high = i ? -0.92 : -0.78;
      // A side slot on the near rail can sit only a few pixels from the phone edge.
      // Bend the cubic's controls, never clamp a moving tip or change its speed.
      const guard = Math.min(55, w * 0.086);
      const safeX = (x: number) => Math.max(guard, Math.min(x, w - guard));
      const safeY = Math.max(
        40,
        Math.min(
          h * 0.246,
          (document.querySelector('.battle-desktop-toolbar')?.getBoundingClientRect().bottom ??
            bounds.top) -
            bounds.top +
            38
        )
      );
      const above = start.y < end.y - h * 0.05;
      const handle1 = {
        x: safeX(start.x + dir * reach * 0.794),
        y: Math.max(safeY, start.y - reach * (above ? 0.384 : 0.63)),
      };
      const handle2 = {
        x: safeX(end.x + dir * reach * 1.06),
        y: Math.max(safeY, end.y + reach * high),
      };
      const arch = (t: number, flip = 0) => {
        const mag = Math.sin(Math.PI * t);
        const q = curve(start, handle1, handle2, end, t);
        return { x: q.x + flip * mag * reach * 0.043, y: q.y + flip * mag * reach * 0.117 };
      };
      return { v, dir, arch, palette };
    });
  return (back: C, front: C, t: number) => {
    const dt = t + timing.portraitAt;
    const { charge, travel } = doubleRelayFrame(dt);
    const dissolve = fade(169, 490, dt),
      endPass = fade(895, 1135, dt);
    for (const { v, dir, arch, palette } of lanes) {
      const live = 1 - dissolve;
      v.holder.hidden = live === 0;
      if (live > 0) {
        v.holder.style.opacity = String(live);
        v.holder.style.transform =
          'translate(-50%,-50%) rotate(' +
          v.turn +
          'deg) scale(' +
          (1 + 0.084 * charge - dissolve * 0.12) +
          ')';
        v.holder.style.filter = 'brightness(' + (1 + charge * 0.52 + dissolve * 1.6) + ')';
        glow(back, v.x, v.y, v.w * 1.9, v.w * 2.3, palette[3], charge * live * 0.92);
        glow(front, v.x, v.y, v.w * 1.12, v.w * 1.51, palette[4], charge * live * dissolve * 1.88);
      }
      const sweep = fade(195, 985, dt);
      const start = clamp(sweep - 0.5 + 0.51 * endPass);
      if (sweep > start) {
        const head = arch(sweep);
        const size = Math.min(1.11, reach / 218);
        const thick = (8 + 11 * Math.sin(travel * 3.14)) * size;
        ribbon(front, arch, start, sweep, thick * 2.9, palette, 0.095);
        ribbon(front, arch, start, sweep, thick * 0.61, palette, 0.9);
        for (const sign of [-1, 1]) {
          const curve = (q: number) => arch(q, sign * 0.52 * Math.sin(6.28 * q + dir * 0.77));
          ribbon(
            front,
            curve,
            start,
            sweep,
            thick * 0.162,
            ['#fff3', '' + palette[4], '#fffce0', palette[3], '#ffeda3'],
            0.94
          );
          ribbon(
            front,
            (q) => arch(q, sign),
            start,
            sweep,
            1.25,
            ['#ffefae00', '#fde38c', '#fffffc'],
            0.98
          );
        }
        for (const d of specks) {
          const f = mix(start, sweep, d.f);
          const q = arch(f, (d.a - 0.5) * 2.9);
          const x = q.x + Math.sin(d.a * 6.28) * reach * 0.108 * (1 - d.f);
          const y = q.y + Math.cos(f * 6.28) * 17;
          const alpha = d.r * Math.sin(Math.PI * d.f) * (1 - endPass);
          glow(front, x, y, 4 + d.l * 6, 4 + d.l * 6, palette[4], alpha);
          if (d.s > 0.84) spark(front, x, y, 4 + d.l * 6, '#fffaca', alpha);
        }
        glow(front, head.x, head.y, reach * 0.354, reach * 0.334, palette[3], 0.91 * (1 - endPass));
        spark(
          front,
          head.x,
          head.y,
          17 * size * charge,
          palette[4],
          (1 - endPass) * 0.89,
          sweep * dir
        );
      }
    }
    const hit = pulse(dt, 1009, 116);
    const seal = fade(855, 1017, dt) * (1 - fade(1220, 1410, dt));
    glow(back, end.x, end.y, p.w * 0.92, p.w * 0.64, '#fc9054', hit * 0.933);
    glow(front, end.x, end.y, p.w * 0.43, p.w * 0.35, '#ffb749', 0.661 * seal);
    glow(front, end.x, end.y, p.w * 0.27, p.w * 0.27, '#ffeeba', hit);
    if (seal > 0.01) {
      const z = (0.886 + 0.146 * hit - 0.178 * fade(1190, 1409, dt)) * p.w;
      // Two loops catch in the same place as the knot of the physical gift.
      for (const d of [-1, 1]) {
        const bow = (q: number): Point => ({
          x: end.x + d * z * 0.173 * Math.sin(q * Math.PI),
          y: end.y - z * (0.105 * Math.sin(q * Math.PI) + 0.052 * Math.sin(q * 6.28)),
        });
        const top = fade(894, 1208, dt);
        const cut = fade(1187, 1409, dt);
        ribbon(
          front,
          bow,
          cut,
          top,
          z * 0.021,
          ['#991438', '#ffba77', '#ee3454', '#87163c', '#ffebb0'],
          seal
        );
        ribbon(
          front,
          (u) => {
            const b = bow(u);
            return { x: b.x, y: b.y - 0.012 * z };
          },
          cut,
          top,
          1.32,
          ['#ffed9c', '#ffee8c', '#fff6cb'],
          seal
        );
      }
      spark(front, end.x, end.y, z * (0.06 + 0.063 * hit), '#fff0c0', seal);
    }
  };
}
