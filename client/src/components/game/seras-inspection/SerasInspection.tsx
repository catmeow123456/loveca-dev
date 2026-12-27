import { useGameStore, type VisibleCardPresentation } from '@/store/gameStore';
import { isLiveCardData } from '@game/domain/entities/card';
import { Card } from '@/components/card/Card';
import { CardDetailPressTarget } from '../CardDetailPressTarget';
import type { SerasInspectionPhase } from '@/lib/serasInspection';
import './seras-inspection.css';

export { SerasTheatreDecor } from './SerasTheatreDecor';

export interface SerasInspectionCard {
  id: string;
  presentation: VisibleCardPresentation | null;
  eligible: boolean;
  selected: boolean;
}

/** Reads projected fronts only. Unknown/private cards stay backs, even in a themed panel. */
export function SerasInspectionCards({
  cards,
  phase,
  canSelect,
  onSelect,
}: {
  cards: readonly SerasInspectionCard[];
  phase: SerasInspectionPhase;
  canSelect: boolean;
  onSelect: (id: string) => void;
}) {
  const setHoveredCard = useGameStore((s) => s.setHoveredCard);
  return (
    <div
      className="seras-score-gallery"
      role="group"
      aria-label={phase === 'reveal' ? '本次公开的卡牌' : '塞拉丝检视的卡牌'}
    >
      {cards.map(({ id, presentation, eligible, selected }) => {
        const live = presentation && isLiveCardData(presentation.cardData);
        const label = presentation?.cardData.name ?? '未公开的检视牌';
        const selectable = canSelect && eligible && !!presentation;
        return (
          <div
            className="seras-score"
            key={id}
            data-eligible={eligible}
            data-selected={selected}
            data-battle-ui-object-id={id}
          >
            {phase === 'reveal' && (
              <div className="seras-score-position" aria-hidden="true">
                LIVE
              </div>
            )}
            <CardDetailPressTarget
              cardId={presentation?.instanceId}
              title={label}
              className="seras-score-art"
            >
              <button
                type="button"
                aria-label={label}
                aria-pressed={phase === 'inspection' && eligible ? selected : undefined}
                aria-disabled={!selectable}
                tabIndex={selectable ? 0 : -1}
                className={`seras-score-card ${live ? 'seras-score-card--live' : ''}`}
                onClick={() => {
                  if (selectable) onSelect(id);
                }}
              >
                {presentation ? (
                  <div className="seras-card-orientation">
                    <Card
                      cardData={presentation.cardData}
                      instanceId={presentation.instanceId}
                      imagePath={presentation.imagePath}
                      size="sm"
                      faceUp
                      interactive={false}
                      showHover={false}
                      animateInitialFlip={false}
                      className="seras-card-face"
                    />
                  </div>
                ) : (
                  <img src="/back.jpg" alt="未公开的检视牌" className="seras-card-back" />
                )}
              </button>
            </CardDetailPressTarget>
            {presentation ? (
              <button
                type="button"
                className="seras-score-label"
                aria-label={`查看${label}详情`}
                onClick={() => setHoveredCard(presentation.instanceId)}
              >
                {label}
              </button>
            ) : (
              <div className="seras-score-label">{label}</div>
            )}
            {phase === 'inspection' && (
              <div className="seras-score-status">
                {presentation
                  ? eligible
                    ? selected
                      ? '已选择'
                      : '可选择'
                    : '将放置入休息室'
                  : '仅对方可见'}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
