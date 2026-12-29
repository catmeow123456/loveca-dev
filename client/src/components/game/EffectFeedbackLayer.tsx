import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { useShallow } from 'zustand/react/shallow';
import type { EffectFeedbackChange, EffectFeedbackTarget, PlayerViewState } from '@game/online';
import { HeartColor } from '@game/shared/types/enums';
import { useGameStore } from '@/store/gameStore';
import { useBattleEffectsEnabled } from '@/lib/battleEffects';
import { getBattleLiveZoneAnchor } from '@/lib/battleUiAnchors';
import { CardEffectText } from '@/components/card/CardEffectText';
import {
  consumeEffectFeedback,
  hasEffectFeedbackSourceGlow,
  isEffectFeedbackGain,
  EFFECT_FEEDBACK_DURATION_MS,
  type EffectFeedbackCursor,
} from '@/lib/effectFeedback';
import {
  effectFeedbackTargetKey,
  getEffectFeedbackPresentationChanges,
  isEffectFeedbackTargetCurrent,
  replaceFeedbackPresentations,
  type FeedbackPresentation,
  type FeedbackPresentationUpdate,
} from '@/lib/effectFeedbackPresentation';
import {
  HEART_ICON_SOURCE_BY_COLOR,
  HEART_REQUIREMENT_ICON_SOURCE_BY_COLOR,
  MODIFIER_ICON_SOURCE,
} from '@/lib/modifierIconAssets';
import { useBp9FieldEffects, type Bp9Badge } from './bp9-sec/Bp9FieldEffects';
import { useBibiLights, winterDelay } from './bibi/useBibiLights';
import { EffectResultArt } from './EffectResultArt';
import { Bp67FieldEffects } from './bp67-sec/Bp67FieldEffects';
import './effectFeedback.css';

export const FEEDBACK_COLORS: Record<HeartColor, string> = {
  PINK: '#f7a8d1',
  RED: '#ff8e9a',
  YELLOW: '#ffe191',
  GREEN: '#a9e4bf',
  BLUE: '#a4d7ff',
  PURPLE: '#d2b8ff',
  ORANGE: '#ffc28b',
  GRAY: '#d9d7e6',
  RAINBOW: '#e2d5ff',
};
function colorFor(change: EffectFeedbackChange) {
  return 'color' in change
    ? FEEDBACK_COLORS[change.color]
    : change.kind === 'SCORE'
      ? '#ffe0a0'
      : '#d7c8ff';
}
function findHost(target: EffectFeedbackTarget, view: PlayerViewState): HTMLElement | null {
  const member = target.zoneKey.match(/_MEMBER_(LEFT|CENTER|RIGHT)$/)?.[1];
  const suffix = member
    ? `slot-${member}`
    : target.zoneKey.endsWith('_ENERGY_ZONE')
      ? 'energy-zone'
      : 'live-zone';
  const seat = target.zoneKey.startsWith('FIRST_') ? 'FIRST' : 'SECOND';
  const key = `seat-${seat}::${suffix}`;
  const selector = target.objectId
    ? `[data-object-id="${CSS.escape(target.objectId)}"]`
    : target.zoneKey.endsWith('_LIVE_ZONE')
      ? `[data-battle-ui-anchor="${getBattleLiveZoneAnchor(seat === view.match.viewerSeat ? 'self' : 'opponent')}"]`
      : `[id="${key}"], [data-animation-zone-id="${key}"]`;
  return (
    Array.from(document.querySelectorAll<HTMLElement>(selector)).find((node) => {
      const rect = node.getBoundingClientRect();
      if (
        node.closest('[data-battle-animation-ignore="true"]') ||
        rect.width <= 0 ||
        rect.height <= 0
      )
        return false;
      // Dragging hides a wrapper; opacity is not inherited by the card itself.
      for (let ancestor: HTMLElement | null = node; ancestor; ancestor = ancestor.parentElement) {
        const style = getComputedStyle(ancestor);
        if (
          style.visibility !== 'visible' ||
          style.display === 'none' ||
          style.contentVisibility === 'hidden' ||
          Number(style.opacity) === 0
        )
          return false;
      }
      return true;
    }) ?? null
  );
}
function sourceTarget(id: string, view: PlayerViewState): EffectFeedbackTarget | null {
  // Only field objects; never follow an old source into an inspection or private hand.
  const entry = Object.entries(view.table.zones).find(
    ([key, zone]) =>
      (key.includes('_MEMBER_') || key.endsWith('_LIVE_ZONE')) &&
      [...(zone.objectIds ?? []), ...Object.values(zone.slotMap ?? {})].includes(id)
  );
  return entry
    ? { objectId: id, zoneKey: entry[0] as EffectFeedbackTarget['zoneKey'], changes: [] }
    : null;
}
type MountedFeedback = FeedbackPresentation & {
  host: HTMLElement;
  winter?: { cancelled: boolean };
};
function hasGain(item: FeedbackPresentation) {
  return item.target.changes.some(isEffectFeedbackGain);
}

function FeedbackFrame({
  item,
  badge,
  children,
}: {
  item: MountedFeedback;
  badge?: Bp9Badge;
  children: ReactNode;
}) {
  // Preserve the offset through the native label's final fade, which outlives
  // the canvas. Only a live gather can replace the regular yellow heart badge.
  const [initial] = useState(badge);
  return (
    <div
      data-effect-feedback={item.event.mode}
      data-effect-feedback-space="card"
      data-bp9-badge={initial === 'gather' ? badge : initial}
    >
      {children}
    </div>
  );
}

/** A single active-frame sampler validates identity; card-local portals inherit all transforms. */
export function EffectFeedbackLayer({ enabled: requested = true }: { readonly enabled?: boolean }) {
  const effectsEnabled = useBattleEffectsEnabled();
  const enabled = requested && effectsEnabled;
  const reduced = !!useReducedMotion();
  const { view, log, readOnly } = useGameStore(
    useShallow((s) => ({
      view: s.playerViewState,
      log: s.publicBattleLog,
      readOnly: s.getBattleSurfaceCapabilities().isReadOnly,
    }))
  );
  const bp9 = useBp9FieldEffects(enabled && !readOnly && !reduced);
  const { root: lightRoot, present: presentLight } = useBibiLights(
    enabled && !readOnly && !reduced,
    view,
    log.presentationEpoch
  );
  const cursor = useRef<EffectFeedbackCursor | null>(null);
  const active = useRef<MountedFeedback[]>([]);
  const frame = useRef(0);
  const badges = useRef(new Map<string, HTMLDivElement>());
  const [playing, setPlaying] = useState<MountedFeedback[]>([]);
  const clear = () => {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    active.current = [];
    setPlaying([]);
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  useLayoutEffect(() => {
    if (!view || log.matchId !== view.match.matchId) {
      cursor.current = null;
      clear();
      return;
    }
    const result = consumeEffectFeedback(cursor.current, {
      context: `${view.match.matchId}:${view.match.viewerSeat}:${log.presentationEpoch}:${enabled}:${readOnly}:${reduced}`,
      // Remote match revisions and public event sequences are independent clocks.
      currentPublicSeq: log.currentPublicSeq,
      events: log.events.filter((e) => e.matchId === view.match.matchId),
    });
    cursor.current = result.cursor;
    if (result.reset || !enabled || readOnly || view.match.entrance) clear();
    if (!enabled || readOnly || view.match.entrance) return;
    const now = performance.now();
    const updates: FeedbackPresentationUpdate<MountedFeedback>[] = [];
    for (const event of result.events) {
      const returning = presentLight(event);
      const targets: MountedFeedback[] = [];
      for (const target of event.targets) {
        if (!isEffectFeedbackTargetCurrent(target, view)) continue;
        const key = effectFeedbackTargetKey(target);
        // Even a quiet loss supersedes the previous gain on this public target.
        updates.push({ key, remove: true });
        const host = findHost(target, view);
        const changes = getEffectFeedbackPresentationChanges(event.mode, target.changes);
        if (!host || !changes.length) continue;
        const winter =
          returning && target.objectId === event.sourceObjectId ? returning : undefined;
        targets.push({
          winter,
          id: `${event.eventId}:${key}`,
          key,
          event,
          target: { ...target, changes },
          source: false,
          host,
          startedAt: now,
          endsAt: now + (reduced ? 240 : EFFECT_FEEDBACK_DURATION_MS) + (winter ? winterDelay : 0),
        });
      }
      updates.push(...targets);
      const source = event.sourceObjectId && sourceTarget(event.sourceObjectId, view);
      if (
        !source ||
        reduced ||
        !isEffectFeedbackTargetCurrent(source, view) ||
        targets.some((p) => p.target.objectId === source.objectId) ||
        !targets.some((p) => hasEffectFeedbackSourceGlow(event.mode, p.target.changes))
      )
        continue;
      const host = findHost(source, view);
      if (host)
        updates.push({
          id: `${event.eventId}:source`,
          key: `source:${source.objectId}`,
          event,
          target: source,
          source: true,
          host,
          startedAt: now,
          endsAt: now + 420,
        });
    }
    // Target replacement is synchronous, with no queue or cross-event arithmetic.
    if (updates.length) {
      const retained = replaceFeedbackPresentations(active.current, updates);
      const targetIds = new Set(retained.filter((p) => !p.source).map((p) => p.target.objectId));
      active.current = retained.filter((p) => !p.source || !targetIds.has(p.target.objectId));
      setPlaying(active.current);
    }
    const tick = () => {
      frame.current = 0;
      const latest = useGameStore.getState().playerViewState;
      const next = active.current.filter(
        (p) =>
          latest &&
          !p.winter?.cancelled &&
          performance.now() < p.endsAt &&
          p.host.isConnected &&
          isEffectFeedbackTargetCurrent(p.target, latest) &&
          findHost(p.target, latest) === p.host
      );
      if (next.length !== active.current.length) {
        active.current = next;
        setPlaying(next);
      }
      // Text stays screen-aligned while the light is attached to the rotating card itself.
      for (const p of next) {
        const badge = badges.current.get(p.id);
        if (!badge) continue;
        const rect = p.host.getBoundingClientRect();
        badge.style.setProperty('--feedback-target-width', `${rect.width}px`);
        const halfWidth = badge.offsetWidth / 2 + 8;
        badge.style.left = `${Math.max(halfWidth, Math.min(window.innerWidth - halfWidth, rect.left + rect.width / 2))}px`;
        badge.style.top = `${Math.max(8, Math.min(window.innerHeight - badge.offsetHeight - 8, rect.top + rect.height * (hasGain(p) ? 0.3 : 0.68)))}px`;
      }
      if (next.length) frame.current = requestAnimationFrame(tick);
    };
    cancelAnimationFrame(frame.current);
    tick();
  }, [view, log, enabled, readOnly, reduced, presentLight]);
  const feedback = (
    <div
      aria-hidden="true"
      data-effect-feedback-layer
      className="pointer-events-none fixed inset-0 z-[48] overflow-hidden"
    >
      <div ref={lightRoot} className="absolute inset-0" />
      {playing.map((item) => (
        <FeedbackFrame key={item.id} item={item} badge={bp9.badge(item)}>
          {!reduced &&
            !item.winter &&
            createPortal(<EffectResultArt item={item} colorFor={colorFor} />, item.host, item.id)}
          {!item.source && (
            <div
              ref={(node) => {
                if (node) badges.current.set(item.id, node);
                else badges.current.delete(item.id);
              }}
              className="effect-result-label-anchor"
            >
              <motion.div
                className={
                  'effect-result-label' + (hasGain(item) ? ' effect-result-label--gain' : '')
                }
                data-effect-feedback-badge
                initial={{ opacity: 0, scale: reduced ? 1 : 0.9 }}
                animate={{
                  opacity: [0, 1, 1, 0],
                  scale: reduced ? 1 : hasGain(item) ? [0.72, 1.08, 1, 0.95] : [0.9, 1, 1, 1],
                  y: !reduced && hasGain(item) ? [9, 0, -2, -10] : 0,
                }}
                transition={{
                  duration: reduced ? 0.22 : hasGain(item) ? 0.95 : 1.2,
                  delay:
                    !reduced && hasGain(item) ? 0.25 + (item.winter ? winterDelay / 1000 : 0) : 0,
                  times: [0, hasGain(item) ? 0.23 : 0.2, hasGain(item) ? 0.7 : 0.88, 1],
                }}
              >
                {item.target.changes.map((change, i) => (
                  <EffectFeedbackValue key={i} change={change} />
                ))}
              </motion.div>
            </div>
          )}
        </FeedbackFrame>
      ))}
    </div>
  );
  return (
    <>
      <Bp67FieldEffects enabled={enabled && !readOnly && !reduced} view={view} log={log} />
      {bp9.overlay}
      {feedback}
    </>
  );
}
/** Shared standard number/icon treatment, also timed by dedicated successful-effect scenes. */
export function EffectFeedbackValue({ change }: { change: EffectFeedbackChange }) {
  const icon =
    change.kind === 'HEART'
      ? HEART_ICON_SOURCE_BY_COLOR[change.color]
      : change.kind === 'REQUIREMENT'
        ? HEART_REQUIREMENT_ICON_SOURCE_BY_COLOR[change.color]
        : change.kind === 'BLADE'
          ? MODIFIER_ICON_SOURCE.blade
          : change.kind === 'COST'
            ? MODIFIER_ICON_SOURCE.cost
            : undefined;
  return (
    <span
      className="effect-result-value"
      style={{ '--feedback-color': colorFor(change) } as CSSProperties}
    >
      {change.kind === 'REQUIREMENT' && <small>需求</small>}
      {change.kind === 'SCORE' && <CardEffectText as="span" text="[スコア]" />}
      {icon && <img src={icon} alt="" />}
      <b>
        {change.delta > 0 ? '+' : '−'}
        {Math.abs(change.delta)}
      </b>
    </span>
  );
}
