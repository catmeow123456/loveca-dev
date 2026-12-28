import type { PlayerViewState, Seat } from '@game/online';
import type { Bp67Cue } from '@/lib/bp67Sec';

type ReturnKind = 'tide' | 'fizz';

/** Time on the light's own clock, including shortened repeat performances. */
export function contact(kind: ReturnKind, i: number, count: number) {
  return kind === 'tide' ? 0.625 + 0.076 * i : 0.55 + (i * 0.21) / Math.max(1, count - 1);
}

export function energyButtons(view: PlayerViewState, seat: Seat, ids: readonly string[]) {
  const side = seat === view.match.viewerSeat ? 'self' : 'opponent';
  const zone = document.querySelector(`[data-battle-ui-anchor="${side}-energy-zone"]`);
  return ids.map((id) =>
    zone?.querySelector<HTMLElement>(`button[data-object-id="${CSS.escape(id)}"]`)
  );
}

/** Only the painted pose belongs to this layer. Count, aria state, payment and
 * input keep using the new view. Cancel reveals the current pose immediately. */
export function holdEnergy(view: PlayerViewState, seat: Seat, ids: readonly string[]) {
  const buttons = energyButtons(view, seat, ids);
  const turns: { node: HTMLElement; animation: Animation; i: number }[] = [];
  const release = () => {
    for (const { node, animation } of turns) {
      animation.cancel();
      delete node.dataset.presentingOrientation;
    }
    turns.length = 0;
  };
  try {
    buttons.forEach((node, i) => {
      if (!node?.animate || node.getAttribute('aria-pressed') !== 'false') return;
      // A sideways card is 1.4 widths wide and is packed against the same
      // left edge. Offset its centre by half the difference until upright.
      const animation = node.animate(
        [
          { rotate: '90deg', translate: '20% 0', opacity: 0.45, filter: 'grayscale(1)' },
          { rotate: '0deg', translate: '0% 0', opacity: 1, filter: 'grayscale(0)' },
        ],
        { duration: 1, fill: 'both', easing: 'cubic-bezier(0.28,0,0.21,1)' }
      );
      turns.push({ node, animation, i });
      node.dataset.presentingOrientation = 'bp67';
      animation.pause();
      animation.currentTime = 0;
    });
  } catch {
    release();
  }
  return {
    release,
    draw(kind: ReturnKind, t: number) {
      for (const { animation, i } of turns) {
        const q = (t - contact(kind, i, ids.length)) / 0.18;
        if (q > 0 && animation.currentTime !== 1) animation.currentTime = Math.min(1, q);
      }
    },
  };
}

export function isEnergyReturn(cue: Bp67Cue): cue is Bp67Cue & { kind: ReturnKind } {
  return cue.kind === 'tide' || cue.kind === 'fizz';
}
