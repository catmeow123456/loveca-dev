import { appendCardFrame, getMemberFrame } from '@/lib/cardFrame';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { useGameStore } from '@/store/gameStore';
import type { BattleAnimationRect } from '@/lib/battleAnimationEvents';
import { NICO_EVIDENCE_MS, type NicoEvidencePresentation } from '@/lib/nicoEvidence';
import { bounce, cardEdges } from '../card-entrance/cardEdgeLight';
import { fade, glow, scaleCanvas } from '../card-entrance/ren/light';
import { evidenceLayout, evidenceMotion } from './evidenceMotion';
import { clasp, dossier, loupe } from './evidenceDrawing';

/** Shared by the real board and the replay/slow/hold preview. No authority or acknowledgement. */
export function NicoEvidencePlayback({
  cue,
  from,
  reduced,
  holdAt,
  timeScale = 1,
  onDone,
}: {
  cue: NicoEvidencePresentation;
  from?: BattleAnimationRect;
  reduced: boolean;
  holdAt?: number;
  timeScale?: number;
  onDone: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const finish = useRef(onDone);
  useLayoutEffect(() => {
    finish.current = onDone;
  }, [onDone]);
  const imageFor = useGameStore((s) => s.getCardImagePath);
  useEffect(() => {
    const element = canvas.current;
    const c = element?.getContext('2d');
    const board = document.querySelector<HTMLElement>('[data-battle-ui-anchor="battle-board"]');
    const member = board?.querySelector<HTMLElement>(
      `[data-battle-ui-anchor*="-stage-"] [data-object-id="${CSS.escape(cue.hostId)}"]`
    );
    if (!element || !c || !board || !member) {
      finish.current();
      return;
    }
    const photo = new Image();
    photo.decoding = 'async';
    if (!reduced) photo.src = imageFor(cue.cardCode);
    const host = member.getBoundingClientRect();
    const hostFrame = getMemberFrame(member, host);
    const w = innerWidth,
      h = innerHeight;
    const layout = evidenceLayout(host, w, h);
    const { u, edge, below, target } = layout;
    const origin =
      from && !reduced ? { x: from.left + from.width / 2, y: from.top + from.height / 2 } : edge;
    const silhouettes = cardEdges(board, new DOMRect(), cue.hostId);
    silhouettes.push({
      x: host.left,
      y: host.top,
      w: host.width,
      h: host.height,
      frame: hostFrame,
    });
    // Keep the high-DPI drawing surface around this path instead of the whole viewport.
    const pad = 232 * u;
    const x = Math.max(0, Math.floor(Math.min(target.x, origin.x) - pad));
    const y = Math.max(0, Math.floor(Math.min(target.y, origin.y) - pad));
    const width = Math.ceil(Math.min(w, Math.max(target.x, origin.x) + pad) - x);
    const height = Math.ceil(Math.min(h, Math.max(target.y, origin.y) + pad) - y);
    if (width < 1 || height < 1 || host.width < 1 || host.height < 1) {
      finish.current();
      return;
    }
    Object.assign(element.style, {
      left: x + 'px',
      top: y + 'px',
      width: width + 'px',
      height: height + 'px',
    });
    scaleCanvas(element, width, height, 2, 'card');
    c.translate(-x, -y);

    let frame = 0;
    const start = performance.now();
    const draw = (now: number) => {
      const t = holdAt ?? (now - start) * timeScale;
      const current = member.getBoundingClientRect();
      if (
        !member.isConnected ||
        w !== innerWidth ||
        h !== innerHeight ||
        Math.abs(current.left - host.left) + Math.abs(current.top - host.top) > 4 ||
        (holdAt === undefined && t >= (reduced ? 840 : NICO_EVIDENCE_MS))
      ) {
        finish.current();
        return;
      }
      c.clearRect(x, y, width, height);
      const m = evidenceMotion(layout, origin, t, cue.newCostKind);
      if (!reduced) {
        glow(c, m.point.x, m.point.y + 20 * u, 209 * u, 163 * u, '#200a19', 0.89 * m.light);
        glow(c, m.point.x, m.point.y, 164 * u, 133 * u, '#ef8241', 0.36 * m.light);
        bounce(c, silhouettes, m.point, 260 * u, m.light, '#ffbc6c');
        if (m.folder > 0) {
          c.save();
          c.globalAlpha = m.folder;
          // As the folder closes, tuck the paper behind the actual receiving card.
          if (m.file > 0) {
            c.beginPath();
            c.rect(x - 1, y - 1, width + 2, height + 2);
            appendCardFrame(
              c,
              host.left,
              host.top,
              host.width,
              host.height,
              host.width * 0.052,
              hostFrame
            );
            c.clip('evenodd');
          }
          c.translate(m.point.x, m.point.y);
          c.rotate(m.angle);
          c.scale(m.scale, m.scale);
          dossier(c, photo, cue.cardName, m.fold);
          loupe(c, m.lens, photo, cue.cardName);
          c.restore();
        }
        bounce(c, silhouettes, edge, 163 * u, m.latch, '#ffd499');
      }
      c.save();
      c.translate(edge.x, edge.y + (below ? -1 : 1) * 5 * u);
      c.scale(u, u);
      if (reduced) {
        clasp(c, fade(0, 95, t) * (1 - fade(660, 840, t)), 1, cue.newCostKind ? 0.52 : 0);
      } else if (m.receipt > 0) {
        clasp(c, m.receipt, m.bow, m.latch);
      }
      c.restore();
      if (holdAt === undefined) frame = requestAnimationFrame(draw);
    };
    if (holdAt !== undefined) photo.onload = () => draw(performance.now());
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      photo.onload = null;
      photo.removeAttribute('src');
    };
  }, [cue, from, reduced, holdAt, timeScale, imageFor]);
  return (
    <canvas
      ref={canvas}
      data-nico-evidence={cue.hostId}
      aria-hidden="true"
      style={{ position: 'fixed', pointerEvents: 'none', zIndex: 97, maxWidth: 'none' }}
    />
  );
}
