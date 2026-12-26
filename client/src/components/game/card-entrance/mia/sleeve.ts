import { entranceTimeline as clock } from '@/lib/cardEntranceTimeline';
import type { LandingSite } from '../landingSite';
import { makeFilm } from './film';
import { cap, poseTransform, type Pose, type Bounds } from './motion';

const px = (n: number) => n + 'px';

export function makeSleeve(
  node: HTMLElement,
  print: HTMLImageElement,
  bounds: Bounds,
  cardCode: string
) {
  const edge = document.createElement('div');
  edge.className = 'mia-lip';
  let coating = makeFilm(print, cardCode);
  const base = { x: 0, y: 0, height: Math.min(758, Math.max(530, bounds.height * 0.89)) };
  node.classList.add('mia-physical');
  if (coating) node.append(coating.node);
  node.append(edge);
  Object.assign(node.style, {
    left: '0px',
    top: '0px',
    height: px(base.height),
    opacity: '0',
  });
  let shown = false;
  let aspect = 0;
  return {
    paint(p: Pose, end: LandingSite['end']) {
      if (!p.film && !p.front) return;
      if (aspect !== end.width / end.height) {
        aspect = end.width / end.height;
        node.style.width = px(base.height * aspect);
      }
      if (p.front !== shown) {
        shown = p.front;
        node.classList.toggle('mia-print-visible', shown);
      }
      node.style.opacity = '1';
      node.style.transform = poseTransform(p, base);
      const grazing = Math.abs(Math.sin((p.yaw * Math.PI) / 180));
      const z = 1.18 + grazing * 1.1;
      edge.style.opacity = String(p.film);
      edge.style.setProperty('--side', px(Math.sign(-p.yaw) * z));
      edge.style.setProperty('--hot', Math.min(1, 0.4 + 0.75 * grazing).toFixed(3));
      if (coating) {
        try {
          coating.node.style.opacity = String(p.front ? 0.89 : 0.77);
          coating.draw(p);
        } catch {
          coating.dispose();
          coating = null;
        }
      }
    },
    dispose() {
      edge.remove();
      coating?.dispose();
      node.classList.remove('mia-physical', 'mia-print-visible');
    },
  };
}

export function paintFlightShadow(
  shadow: HTMLElement,
  end: LandingSite['end'],
  elapsed: number,
  p: Pose
) {
  const press = cap((elapsed - clock.travel) / clock.press);
  const z = 1 - press ** 2.85;
  const gap = cap((p.height / end.height - 1) * 0.84);
  const strength = cap(elapsed / 110);
  const widen = 1 + gap * 0.27;
  Object.assign(shadow.style, {
    left: px(end.x),
    top: px(end.y),
    width: px(end.width),
    height: px(end.height),
    opacity: String((0.18 + 0.62 * (1 - z)) * strength),
    filter: `blur(${1.4 + gap * 12 + z * 2.5}px)`,
    transform: `translate(-50%,-50%) translate(${px(p.x - end.x + gap * end.width * 0.11)},${px(p.y - end.y + gap * end.height * 0.11)}) rotate(${p.roll}deg) scale(${widen})`,
  });
}
