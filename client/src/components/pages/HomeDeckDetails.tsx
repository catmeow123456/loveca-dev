import type { CasualRuleMode } from '@game/online/casual-table-types';
import { casualPointSummary } from '@/lib/casualRules';
import { useMemo } from 'react';
import { PresentationImage } from '@/components/excel/PresentationRoot';
import { useGameStore } from '@/store/gameStore';
import { useDeckPointTableRules, useDeckPointTableDisplayReady } from '@/hooks/useDeckPointTable';
import { createDeckRecordCardTypeResolver, deckRecordToConfig } from '@/lib/deckRecordUtils';
import type { DeckConfig } from '@game/domain/card-data/deck-loader';
import type { DeckConfigStats } from '@game/domain/rules/deck-construction';
import type { DeckDisplayItem } from '@/lib/deckDisplay';

/** 使用同一卡组投影展示只读构筑；不进入编辑、导入或保存流程。 */
export function HomeDeckDetails({
  deck,
  ruleMode = 'NORMAL',
}: {
  deck: DeckDisplayItem;
  ruleMode?: CasualRuleMode;
}) {
  const registry = useGameStore((s) => s.cardDataRegistry);
  const config = useMemo(
    () =>
      deck.cloudDeck
        ? deckRecordToConfig(deck.cloudDeck, {
            resolveCardType: createDeckRecordCardTypeResolver(registry),
          })
        : deck.localDeck?.config,
    [deck, registry]
  );
  return (
    <DeckConfigDetails
      config={config}
      stats={deck}
      description={deck.description}
      ruleMode={ruleMode}
    />
  );
}

export function DeckConfigDetails({
  config,
  stats,
  description,
  ruleMode = 'NORMAL',
}: {
  config?: DeckConfig;
  stats: DeckConfigStats;
  description?: string;
  ruleMode?: CasualRuleMode;
}) {
  const registry = useGameStore((s) => s.cardDataRegistry);
  const getCardImagePath = useGameStore((s) => s.getCardImagePath);
  const pointTable = useDeckPointTableRules();
  const pointTableDisplayReady = useDeckPointTableDisplayReady();
  const groups = config
    ? [
        { label: '成员', entries: config.main_deck.members },
        { label: 'LIVE', entries: config.main_deck.lives },
        { label: '能量', entries: config.energy_deck },
      ]
    : [];
  return (
    <div className="home-deck-details">
      <dl className="home-deck-stats">
        {[
          ['成员', `${stats.memberCount} / 48`],
          ['LIVE', `${stats.liveCount} / 12`],
          ['能量', `${stats.energyCount} / 12`],
          [
            'PT',
            pointTableDisplayReady
              ? casualPointSummary(stats.pointTotal, pointTable.pointLimit, ruleMode)
              : 'PT 暂无法读取',
          ],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {description && <p className="home-dialog-intro">{description}</p>}
      {groups.map(({ label, entries }) => (
        <section key={label} className="home-deck-group">
          <h3>
            {label}
            <span>{entries.reduce((total, entry) => total + entry.count, 0)} 张</span>
          </h3>
          <div
            className="home-deck-card-grid"
            data-card-type={label === 'LIVE' ? 'live' : undefined}
          >
            {entries.map((entry) => {
              const card = registry.get(entry.card_code);
              const name = card?.nameCn || card?.name || entry.card_code;
              return (
                <figure key={entry.card_code}>
                  <PresentationImage
                    src={getCardImagePath(entry.card_code)}
                    alt={name}
                    loading="lazy"
                  />
                  <figcaption>
                    <span>{name}</span>
                    <strong>×{entry.count}</strong>
                  </figcaption>
                </figure>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
