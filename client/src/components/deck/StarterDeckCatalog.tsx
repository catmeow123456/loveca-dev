import { useState } from 'react';
import { ChevronRight, CopyPlus, Layers } from 'lucide-react';
import { calculateDeckConfigStats } from '@game/domain/rules/deck-construction';
import { DialogShell, PageHeader } from '@/components/common';
import { PresentationImage } from '@/components/excel/PresentationRoot';
import { DeckConfigDetails } from '@/components/pages/HomeDeckDetails';
import { useDeckPointTableRules } from '@/hooks/useDeckPointTable';
import { isDeckConfigValidForCurrentCardPool } from '@/lib/deckRecordUtils';
import { resolveCardImagePath } from '@/lib/imageService';
import { useGameStore } from '@/store/gameStore';
import { GROUP_STARTERS, MIXED_STARTERS, type StarterDeck } from './preset-decks';

export function StarterDeckCatalog({
  onBack,
  backLabel,
  chooseForEditing = false,
  onUseDeck,
}: {
  onBack: () => void;
  backLabel: string;
  chooseForEditing?: boolean;
  onUseDeck: (preset: StarterDeck) => void;
}) {
  const [selected, setSelected] = useState<StarterDeck | null>(null);
  const registry = useGameStore((state) => state.cardDataRegistry);
  const pointTable = useDeckPointTableRules();

  return (
    <div className="app-shell app-viewport-shell flex flex-col">
      <PageHeader
        title="入门卡组"
        icon={<Layers size={19} />}
        onBack={onBack}
        backLabel={backLabel}
      />
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto grid w-full max-w-4xl items-start gap-6 px-4 py-5 sm:px-6 md:grid-cols-2 md:gap-8">
          {[
            { title: '官方预组', decks: GROUP_STARTERS },
            { title: '对手团混合卡组', decks: MIXED_STARTERS },
          ].map(({ title, decks }) => (
            <section key={title}>
              <h2 className="mb-2 text-sm font-semibold text-[var(--text-secondary)]">{title}</h2>
              <ul className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)]">
                {decks.map((preset) => (
                  <li key={preset.id}>
                    <button
                      type="button"
                      aria-label={
                        chooseForEditing ? `使用 ${preset.name}` : `查看 ${preset.name} 牌表`
                      }
                      aria-haspopup={chooseForEditing ? undefined : 'dialog'}
                      onClick={() => (chooseForEditing ? onUseDeck(preset) : setSelected(preset))}
                      className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-[var(--bg-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent-primary)]"
                    >
                      <PresentationImage
                        alt=""
                        loading="lazy"
                        src={resolveCardImagePath(registry.get(preset.featuredLive), 'medium')}
                        className="aspect-[88/63] w-14 shrink-0 rounded bg-[var(--bg-overlay)] object-contain"
                      />
                      <span className="min-w-0 flex-1 text-sm font-semibold text-[var(--text-primary)]">
                        {preset.name}
                      </span>
                      <ChevronRight
                        size={16}
                        aria-hidden="true"
                        className="shrink-0 text-[var(--text-muted)]"
                      />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </main>
      {selected && (
        <DialogShell
          isOpen
          onClose={() => setSelected(null)}
          title={selected.name}
          size="wide"
          footer={
            <button
              type="button"
              className="button-primary inline-flex min-h-11 items-center gap-2 px-4"
              onClick={() => onUseDeck(selected)}
            >
              <CopyPlus size={16} aria-hidden="true" />
              复制到我的卡组
            </button>
          }
        >
          {!isDeckConfigValidForCurrentCardPool(selected.deck, registry, pointTable) && (
            <p className="mb-3 text-sm text-[var(--semantic-warning)]">
              当前卡池或 PT 规则下需要调整，可在复制后编辑。
            </p>
          )}
          <DeckConfigDetails
            config={selected.deck}
            stats={calculateDeckConfigStats(selected.deck, pointTable)}
          />
        </DialogShell>
      )}
    </div>
  );
}
