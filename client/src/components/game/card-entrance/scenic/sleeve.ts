import type { LandingSite } from '../landingSite';
import {
  cap,
  flightHeight,
  printEdge,
  px,
  smooth,
  transform,
  type Pose,
  type Layout,
} from './motion';

export function dressPrint(card: HTMLDivElement, v: Layout) {
  const { frameHeight: base, view } = v;
  const sleeve = document.createElement('div');
  sleeve.className = 'scenic-sleeve';
  const reflection = document.createElement('div');
  reflection.className = 'scenic-reflection';
  const glint = document.createElement('div');
  glint.className = 'scenic-streak';
  const cover = document.createElement('div');
  cover.className = 'scenic-cover';
  sleeve.append(reflection, glint, cover);
  card.append(sleeve);
  card.classList.add('scenic-physical');
  Object.assign(card.style, { top: '0px', left: '0px', height: px(base), opacity: '0' });
  card.style.setProperty('--spark', view.glint);
  let handed = false;
  return {
    paint(
      p: Pose,
      site: LandingSite,
      cut: number,
      elapsed: number,
      shadow?: HTMLElement | null,
      coverOpacity = 0
    ) {
      if (cut <= 0) return;
      const { end } = site;
      card.style.width = px((base * end.width) / end.height);
      card.style.transform = transform(p, base);
      card.style.opacity = '1';
      sleeve.style.setProperty('--reflection', String(coverOpacity));
      // The reveal is a fully opaque geometric boundary. Each pixel belongs to one side.
      if (cut < 1) {
        const { left, right, center, angle } = printEdge(cut, view.direction);
        card.style.clipPath = `polygon(0 0, 100% 0, 100% ${right}%, 0 ${left}%)`;
        glint.style.top = center + '%';
        glint.style.transform = `translateY(-50%) rotate(${angle}deg)`;
      } else if (!handed) {
        glint.style.display = 'none';
        card.style.clipPath = '';
        handed = true;
      }
      const floating = flightHeight(elapsed);
      const reflectionX =
        -16 +
        (p.yaw * view.direction + 8.6) * 8 +
        (p.pitch - 6.25) * 3 +
        33 * smooth(-144, 20, elapsed);
      const bloom = 0.34 + 0.64 * Math.sin(Math.PI * smooth(-100, 416, elapsed));
      sleeve.style.opacity = String(floating);
      reflection.style.backgroundPosition = 104 - reflectionX * 0.55 + '% 50%';
      reflection.style.opacity = String(bloom);
      sleeve.style.setProperty('--lip', px(-p.yaw * 0.26));
      if (shadow) {
        const gap = cap((p.h / end.height - 1) * 0.891);
        const alpha = smooth(0, 95, elapsed) * (0.196 + 0.49 * (1 - floating));
        Object.assign(shadow.style, {
          left: px(end.x),
          top: px(end.y),
          height: px(end.height),
          width: px(end.width),
          filter: `blur(${1.6 + gap * 14 + 2.7 * floating}px)`,
          opacity: String(alpha),
          transform: `translate(-50%,-50%) translate(${px(p.x - end.x - end.width * 0.11 * gap)},${px(p.y - end.y + end.height * 0.16 * gap)}) rotate(${p.roll}deg) scale(${1 + gap * 0.26})`,
        });
      }
    },
    dispose() {
      card.classList.remove('scenic-physical');
      card.style.removeProperty('--spark');
      sleeve.remove();
    },
  };
}
