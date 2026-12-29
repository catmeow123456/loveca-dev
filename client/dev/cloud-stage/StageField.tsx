import { useEffect, useRef } from 'react';
import { GamePhase } from '@game/shared/types/enums';
import { useGameStore } from '@/store/gameStore';
import { followMemberLandings } from './memberLanding';
import { createPetalField } from './petals';

export function StageField() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const phase = useGameStore((s) => s.playerViewState?.match.phase);
  const field = useRef<ReturnType<typeof createPetalField> | null>(null);

  useEffect(() => {
    const layer = canvas.current;
    const root = layer?.closest<HTMLElement>('.cloud-stage');
    if (!layer || !root) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const stopLandings = followMemberLandings(root, reduce);
    let clean = () => {};
    function mount() {
      clean();
      if (reduce.matches || !layer || !root) return;
      const petals = createPetalField(layer);
      field.current = petals;

      // A committed change of the member's orientation or of a slot's contents
      // can kick up petals. Merely pressing the pointer is not a successful play.
      let previous = new Map<Element, string>();
      let view: Element | null = null;
      let scheduled = 0;
      const reconcile = () => {
        scheduled = 0;
        const seat = root.querySelector('[data-battle-ui-anchor="self-area"]');
        const slots = seat?.querySelectorAll('.battle-card-slot');
        if (!slots || !seat) return;
        const next = new Map<Element, string>();
        for (const slot of slots) {
          const surface = slot.querySelector('[data-card-surface]');
          if (!surface) continue;
          const pose =
            (surface.getAttribute('data-object-id') ?? '') +
            (surface.classList.contains('rotate-90') ? 'rest' : 'up');
          next.set(slot, pose);
          if (view !== seat || previous.get(slot) === pose) continue;
          const r = slot.getBoundingClientRect();
          petals.scatter(r.x + r.width / 2, r.y + r.height / 2, Math.max(r.width, r.height) * 0.55);
        }
        previous = next;
        view = seat;
      };
      reconcile();
      const unsubscribe = useGameStore.subscribe((s, old) => {
        if (s.playerViewState !== old.playerViewState && !scheduled)
          scheduled = requestAnimationFrame(reconcile);
      });
      clean = () => {
        unsubscribe();
        cancelAnimationFrame(scheduled);
        petals.destroy();
        field.current = null;
      };
      petals.breeze();
    }
    mount();
    reduce.addEventListener('change', mount);
    return () => {
      clean();
      stopLandings();
      reduce.removeEventListener('change', mount);
    };
  }, []);
  useEffect(() => {
    if (phase === GamePhase.PERFORMANCE_PHASE || phase === GamePhase.LIVE_RESULT_PHASE)
      field.current?.breeze();
  }, [phase]);
  return (
    <div className="stage-field" aria-hidden="true">
      <div className="sky-spotlights">
        <i />
        <i />
        <i />
        <i />
      </div>
      <canvas ref={canvas} />
    </div>
  );
}
