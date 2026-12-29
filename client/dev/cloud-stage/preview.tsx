import { config as configureSchema } from 'zod/v4';
import { MotionConfig } from 'framer-motion';
import { createRoot } from 'react-dom/client';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Flower2, RotateCcw, Music2, Layers, Ellipsis, X, GalleryVerticalEnd } from 'lucide-react';
import { BattleViewportShell } from '@/components/game/BattleViewportShell';
import { GameBoard } from '@/components/game/GameBoard';
import { applyTheme } from '@/lib/theme';
import { useGameStore } from '@/store/gameStore';
import { useDeckPointTableStore } from '@/store/deckPointTableStore';
import { GamePhase } from '@game/shared/types/enums';
import { deal, type Scene } from './fixture';
import { StageField } from './StageField';
import type { Pair } from './DeckDialog';
import './preview.css';

// This preview deliberately disallows runtime code generation in its CSP.
configureSchema({ jitless: true });
const DeckDialog = lazy(() => import('./DeckDialog').then((m) => ({ default: m.DeckDialog })));

const params = new URLSearchParams(location.search);
const scene: Scene = params.get('scene') === 'live' ? 'live' : 'stage';

function App() {
  const [flat, setFlat] = useState(params.has('flat'));
  const [expanded, setExpanded] = useState(false);
  const [selecting, setSelecting] = useState(params.has('deck'));
  const [pair, setPair] = useState<Pair | null>(null);
  const [round, setRound] = useState(0);
  const showcase = !pair && scene === 'stage';
  const phase = useGameStore((s) => s.playerViewState?.match.phase);
  const live =
    phase === GamePhase.LIVE_SET_PHASE ||
    phase === GamePhase.PERFORMANCE_PHASE ||
    phase === GamePhase.LIVE_RESULT_PHASE;
  useEffect(() => {
    if (!expanded) return;
    const dismiss = (event: PointerEvent) => {
      if (
        event.target instanceof Element &&
        !event.target.closest('.battle-desktop-toolbar, .solo-assistant')
      )
        setExpanded(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExpanded(false);
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [expanded]);

  function closePicker() {
    const url = new URL(location.href);
    url.searchParams.delete('deck');
    history.replaceState(null, '', url);
    setSelecting(false);
  }
  function switchScene() {
    const url = new URL(location.href);
    if (showcase) url.searchParams.set('scene', 'live');
    else url.searchParams.delete('scene');
    location.assign(url);
  }
  function toggleStyle() {
    const url = new URL(location.href);
    if (flat) url.searchParams.delete('flat');
    else url.searchParams.set('flat', '1');
    history.replaceState(null, '', url);
    setExpanded(false);
    setFlat(!flat);
  }
  const tools = (
    <div className="cloud-tools">
      <button
        type="button"
        onClick={switchScene}
        aria-label={showcase ? 'LIVE 排练' : '自由排练'}
        title={showcase ? '切换到 LIVE 排练局面' : '回到自由排练'}
      >
        {showcase ? <Music2 size={15} /> : <Flower2 size={15} />}
        <span>{showcase ? 'LIVE 排练' : '自由排练'}</span>
      </button>
      <button
        type="button"
        className="deck-opener"
        title="试用卡组"
        aria-label="试用卡组"
        aria-haspopup="dialog"
        onClick={() => {
          setExpanded(false);
          setSelecting(true);
        }}
      >
        <GalleryVerticalEnd size={16} />
        <span>试用卡组</span>
      </button>
      <button
        type="button"
        aria-label="重置牌桌"
        title={pair ? '用当前卡组重新洗牌' : '重置牌桌'}
        onClick={() => {
          if (!pair) location.reload();
          else void useGameStore.getState().restartCurrentGame();
        }}
      >
        <RotateCcw size={15} />
      </button>
      <button
        type="button"
        aria-pressed={!flat}
        aria-label={flat ? '切换云上花舞台' : '切换原版牌桌'}
        title={flat ? '云上花舞台' : '对比原版牌桌'}
        onClick={toggleStyle}
      >
        <Layers size={16} />
      </button>
      {!flat && (
        <button
          type="button"
          className="cloud-more"
          aria-expanded={expanded}
          aria-label="更多对战工具"
          title="更多对战工具"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <X size={16} /> : <Ellipsis size={17} />}
        </button>
      )}
    </div>
  );
  const appearance = flat
    ? 'plain-stage'
    : ['cloud-stage', expanded && 'tools-open', live && 'live-lights'].filter(Boolean).join(' ');
  return (
    <>
      <BattleViewportShell className={appearance} key={round}>
        {!flat && <StageField />}
        <MotionConfig reducedMotion="user">
          <GameBoard desktopHeaderActions={tools} mobileHeaderActions={tools} />
        </MotionConfig>
      </BattleViewportShell>
      {selecting && (
        <Suspense fallback={null}>
          <DeckDialog
            previous={pair}
            close={closePicker}
            started={(decks) => {
              setPair(decks);
              setRound((r) => r + 1);
              closePicker();
            }}
          />
        </Suspense>
      )}
    </>
  );
}
// The preview uses built-in point values. No online refresh on detail hover or window focus.
useDeckPointTableStore.setState({ initialized: true, refresh: async () => {} });
applyTheme('dark');
deal(scene);
createRoot(document.getElementById('root')!).render(<App />);
