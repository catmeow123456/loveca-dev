import { ease, MIRAI_DURATION } from '@/lib/miraiReturn';
import { appendCardFrame, type MemberFrame } from '@/lib/cardFrame';
import { drawMiraiStage, gleam } from './miraiStage';

export type Rect = { x: number; y: number; width: number; height: number; frame?: MemberFrame };
type Point = { x: number; y: number };
type Context = CanvasRenderingContext2D;
export interface MiraiLayout {
  board: Rect;
  song?: Rect;
  waiting: Rect;
  deck: Rect;
  targets: Rect[];
}
const center = (r: Rect): Point => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const curve = (a: Point, b: Point, c: Point, d: Point, t: number): Point => ({
  x: (1 - t) ** 3 * a.x + 3 * (1 - t) ** 2 * t * b.x + 3 * (1 - t) * t * t * c.x + t ** 3 * d.x,
  y: (1 - t) ** 3 * a.y + 3 * (1 - t) ** 2 * t * b.y + 3 * (1 - t) * t * t * c.y + t ** 3 * d.y,
});

export function miraiComposition(board: Rect) {
  const mid = center(board);
  return {
    x: mid.x,
    y: mid.y - board.height * 0.026,
    unit: Math.min(1.13, (board.width * 0.9) / 600, board.height / 740),
  };
}

// The nine faces stop being identifiable before any path leads to the deck.
// Both collections travel as a phrase; the return makes no assertion about order.
export function miraiTiming(t: number, index: number) {
  return {
    arrive: ease((t - 72 - index * 17) / 335),
    turn: ease((t - 646 - index * 19) / 182),
    mix: ease((t - 1097) / 199),
    release: ease((t - 1296 - index * 15) / 337),
  };
}
function note(g: Context, x: number, y: number, size: number, alpha: number, tilt: number) {
  if (alpha <= 0) return;
  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y);
  g.rotate(tilt);
  g.scale(size, size);
  gleam(g, 0, -0.35, 1.04, 1.18, '#ffd186', 0.64);
  g.fillStyle = '#fff8de';
  g.beginPath();
  g.ellipse(0, 0, 0.36, 0.247, -0.37, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(0.25, -0.12);
  g.lineTo(0.25, -1.24);
  g.lineTo(0.346, -1.24);
  g.bezierCurveTo(0.46, -0.9, 1, -0.83, 0.615, -0.34);
  g.bezierCurveTo(0.71, -0.68, 0.46, -0.72, 0.346, -0.81);
  g.lineTo(0.346, -0.05);
  g.fill();
  g.restore();
}
const staveY = (p: number, t: number) =>
  109 + 20 * Math.cos(p * Math.PI * 1.74 + 0.6 - t / 620) + Math.pow(p - 0.5, 2) * 38;
function stave(g: Context, t: number) {
  const pulse = ease((t - 120) / 320) * (1 - ease((t - 1120) / 245));
  if (!pulse) return;
  g.save();
  const color = g.createLinearGradient(-410, 0, 410, 0);
  color.addColorStop(0, '#ffdaff00');
  color.addColorStop(0.18, '#ffd293');
  color.addColorStop(0.55, '#fff7f3');
  color.addColorStop(0.83, '#b7edff');
  color.addColorStop(1, '#aeccff00');
  g.strokeStyle = color;
  for (let i = -2; i <= 2; i++) {
    g.beginPath();
    for (let j = 0; j <= 44; j++) {
      const u = j / 44;
      const x = (u - 0.5) * 820,
        y = staveY((x + 292) / 584, t) + i * 10;
      if (j === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.globalAlpha = pulse * 0.11;
    g.lineWidth = 6;
    g.stroke();
    g.globalAlpha = pulse * 0.61;
    g.lineWidth = 1.35;
    g.stroke();
  }
  g.restore();
}
/** Traverse the wings first when a narrow board puts the pile above the stage.
 * The reverse trip uses the same corridor, with the shared pool as its start. */
export function miraiPath(pile: Point, end: Point, progress: number) {
  const dir = pile.x < 0 ? -1 : 1;
  if (pile.y < 36) {
    const wing = { x: dir * Math.max(294, Math.abs(pile.x) * 0.78), y: 44 };
    const bend = 0.35;
    if (progress < bend) {
      return curve(pile, { x: wing.x, y: pile.y }, { x: wing.x, y: 6 }, wing, progress / bend);
    }
    return curve(
      wing,
      { x: wing.x, y: 113 },
      { x: mix(wing.x, end.x, 0.72), y: end.y + 16 },
      end,
      (progress - bend) / (1 - bend)
    );
  }
  return curve(
    pile,
    { x: mix(pile.x, end.x, 0.19), y: Math.max(18, pile.y - 124) },
    {
      x: end.x + Math.sign(pile.x - end.x) * Math.min(64, Math.abs(pile.x - end.x) * 0.41),
      y: end.y - 46,
    },
    end,
    progress
  );
}

function drawCards(g: Context, t: number, origin: Point, cards: readonly HTMLImageElement[]) {
  for (let i = 0; i < cards.length; i++) {
    const { arrive, turn, mix: mixing } = miraiTiming(t, i);
    if (!arrive || mixing === 1) continue;
    const u = origin.x >= 0 ? i / 8 : 1 - i / 8;
    const x = (u - 0.5) * 584;
    const end = { x, y: staveY(u, t) };
    const pos = miraiPath(origin, end, arrive);
    const unfold = ease((pos.y + 18) / 72);
    g.save();
    g.globalAlpha = ease(arrive * 5) * (1 - ease((mixing - 0.64) / 0.36));
    if (turn < 1) {
      if (unfold < 1) gleam(g, pos.x, pos.y, 19, 36, '#ffe0a9', 1 - unfold);
      g.save();
      g.globalAlpha *= unfold;
      g.translate(pos.x, pos.y);
      const size = (0.55 + 0.45 * ease(arrive * 1.65)) * (0.44 + 0.56 * unfold);
      g.scale(size, size);
      g.rotate((1 - arrive) * (origin.x > 0 ? 0.3 : -0.3) + (u - 0.5) * 0.29);
      // The corner catches the footlights, then the face turns edge-on. No image
      // is stretched into a note and no face remains visible in the return stream.
      const height = 85.4 * (1 - 0.72 * turn * turn);
      const width = (height / 1.4) * Math.cos((turn * Math.PI) / 2);
      g.beginPath();
      g.roundRect(-width / 2, -height / 2 + 4, width, height, 5);
      g.fillStyle = '#0a07198c';
      g.fill();
      g.beginPath();
      g.roundRect(-width / 2, -height / 2, width, height, 5);
      g.clip();
      g.drawImage(cards[i], -width / 2, -height / 2, width, height);
      const edge = width * (0.76 - 1.4 * turn);
      const glint = g.createLinearGradient(edge - 22, -8, edge + 22, 8);
      glint.addColorStop(0, '#ffd08200');
      glint.addColorStop(0.5, '#fffaec');
      glint.addColorStop(1, '#ffd08200');
      g.globalAlpha *= ease(turn * 2);
      g.fillStyle = glint;
      g.fill();
      g.restore();
      gleam(g, pos.x, pos.y, 44, 60, '#ffce7b', Math.sin(turn * Math.PI) * 0.74);
    }
    if (turn > 0) {
      const angle = i * 2.4 + t / 133;
      note(
        g,
        mix(pos.x, Math.cos(angle) * 42, mixing),
        mix(pos.y, 96 + Math.sin(angle) * 17, mixing),
        34 - 7 * mixing,
        ease((turn - 0.5) * 2),
        (u - 0.5) * 0.25
      );
    }
    g.restore();
  }
}

function returnToDeck(g: Context, t: number, deck: Point) {
  if (t < 1110 || t > 1830) return;
  const strength = ease((t - 1150) / 160) * (1 - ease((t - 1650) / 180));
  const pool = { x: 0, y: 96 };
  g.save();
  g.globalCompositeOperation = 'screen';
  gleam(g, 0, 96, 137, 71, '#ffe5ac', strength * (1 - ease((t - 1250) / 220)));
  for (let i = -2; i <= 2; i++) {
    g.globalAlpha = strength * (i === 0 ? 0.82 : 0.48);
    g.strokeStyle = ['#acdeff', '#f7bdea', '#fff4dc', '#ffc1a1', '#9edcff'][i + 2];
    g.lineWidth = i === 0 ? 2.4 : 1.1;
    g.beginPath();
    for (let j = 0; j <= 40; j++) {
      const u = j / 40;
      const point = miraiPath(deck, pool, 1 - u);
      const offset = i * Math.sin(u * Math.PI) * 12 * Math.cos(u * 6 + t / 205);
      const y = point.y + offset;
      if (j === 0) g.moveTo(point.x, y);
      else g.lineTo(point.x, y);
    }
    g.stroke();
  }
  g.globalAlpha = strength;
  for (let i = 0; i < 9; i++) {
    const u = miraiTiming(t, i).release;
    if (!u) continue;
    const p = miraiPath(deck, pool, 1 - u);
    note(
      g,
      p.x,
      p.y + ((i % 3) - 1) * Math.sin(u * Math.PI) * 17,
      29 - u * 14,
      1 - ease((u - 0.91) / 0.09),
      0.14 * Math.sin(i + u * 6)
    );
  }
  g.restore();
}
function reward(g: Context, t: number, layout: MiraiLayout, blade: HTMLImageElement) {
  if (t < 1520) return;
  const { deck, targets, board } = layout;
  const glow = ease((t - 1520) / 125) * (1 - ease((t - 1750) / 255));
  const from = center(deck);
  g.save();
  g.globalCompositeOperation = 'screen';
  gleam(
    g,
    from.x,
    deck.y + deck.height * 0.86,
    deck.width * 1.34,
    deck.height * 0.88,
    '#ffbe80',
    glow * 0.95
  );
  gleam(g, from.x, deck.y + deck.height * 0.91, deck.width * 0.89, 4, '#fffadc', glow);
  g.restore();
  for (const r of targets) {
    const x = center(r).x;
    const distance = Math.abs(x - from.x) / Math.max(board.width, 1);
    const wave = 172 * distance;
    const power = ease((t - 1585 - wave) / 121) * (1 - ease((t - 1940) / (MIRAI_DURATION - 1940)));
    if (!power) continue;
    const size = Math.max(0.69, Math.min(r.width / 95, 1.16, board.height / 600));
    const y = Math.max(board.y + 16 * size, r.y - 5 * size);
    const halfHeight = r.height / 2;
    const side = from.x > x ? 1 : -1;
    g.save();
    gleam(
      g,
      x + side * r.width * 0.52,
      r.y + halfHeight,
      r.width * 0.42,
      r.height * 0.81,
      '#ffb15d',
      power * 0.44
    );
    g.beginPath();
    appendCardFrame(g, r.x, r.y, r.width, r.height, 5, r.frame);
    g.save();
    g.clip();
    gleam(
      g,
      x + side * r.width * 0.5,
      r.y + halfHeight,
      r.width * 0.63,
      r.height,
      '#ffcd79',
      power * 0.43
    );
    g.restore();
    g.lineWidth = 2.1 * size;
    g.strokeStyle = '#ffeac1';
    g.globalAlpha = power;
    g.stroke();
    gleam(g, x, r.y, r.width * 0.79, 15 * size, '#ffdb8b', 0.85);
    g.translate(x, y);
    g.scale(size, size);
    g.beginPath();
    g.roundRect(-32, -14, 64, 28, 9);
    g.fillStyle = '#241832f5';
    g.fill();
    g.lineWidth = 1;
    g.strokeStyle = '#ffe7b4';
    g.stroke();
    g.drawImage(blade, -25, -10, 20, 20);
    g.fillStyle = '#fffaea';
    g.textAlign = 'center';
    g.font = 'bold 17px sans-serif';
    g.fillText('+1', 11, 6);
    g.restore();
  }
}

export function drawMirai(
  g: Context,
  t: number,
  layout: MiraiLayout,
  sheet: HTMLCanvasElement | null,
  cards: HTMLImageElement[],
  blade: HTMLImageElement | undefined,
  reduced: boolean
) {
  const { board, waiting, deck, targets, song } = layout;
  const c = miraiComposition(board);
  if (!c.unit) return;
  g.save();
  g.beginPath();
  g.rect(board.x, board.y, board.width, board.height);
  g.clip();
  if (reduced || !sheet || !blade) {
    for (const r of targets) {
      g.strokeStyle = '#ddc5ff';
      g.lineWidth = 2;
      if (r.frame) {
        g.beginPath();
        appendCardFrame(g, r.x - 2, r.y - 2, r.width + 4, r.height + 4, 5, r.frame);
        g.stroke();
      } else {
        g.strokeRect(r.x - 2, r.y - 2, r.width + 4, r.height + 4);
      }
    }
    g.fillStyle = '#201b3de8';
    g.beginPath();
    g.roundRect(c.x - 120, c.y - 24, 240, 48, 12);
    g.fill();
    g.fillStyle = '#fff3d4';
    g.font = '16px sans-serif';
    g.textAlign = 'center';
    g.fillText('9 张回到卡组底 · BLADE +1', c.x, c.y + 5);
    g.restore();
    return;
  }
  const exposure = ease(t / 190) * (1 - ease((t - 1340) / 680));
  g.save();
  g.globalAlpha = 0.62 * exposure;
  g.fillStyle = '#080923';
  g.fillRect(board.x, board.y, board.width, board.height);
  g.restore();
  if (song) {
    const p = center(song);
    gleam(
      g,
      p.x,
      p.y,
      song.width * 1.25,
      song.height * 1.46,
      '#ffc995',
      ease(t / 125) * (1 - ease((t - 240) / 330))
    );
  }
  g.save();
  g.translate(c.x, c.y);
  g.scale(c.unit, c.unit);
  const local = (p: Point) => ({ x: (p.x - c.x) / c.unit, y: (p.y - c.y) / c.unit });
  drawMiraiStage(g, sheet, t);
  stave(g, t);
  drawCards(g, t, local(center(waiting)), cards);
  returnToDeck(g, t, local({ x: center(deck).x, y: deck.y + deck.height * 0.9 }));
  g.restore();
  reward(g, t, layout, blade);
  g.restore();
}
