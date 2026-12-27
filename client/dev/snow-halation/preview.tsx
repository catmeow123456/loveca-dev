import { SubPhase } from '@game/shared/types/enums';
import { createRoot } from 'react-dom/client';
import { useLayoutEffect, useRef, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { GameBoard } from '@/components/game/GameBoard';
import { BattleViewportShell } from '@/components/game/BattleViewportShell';
import { useGameStore } from '@/store/gameStore';
import { applyTheme } from '@/lib/theme';
import { prepareSnowPreviewImages, setupSnow, type SnowScenario } from './fixture';
import './preview.css';
applyTheme('dark');
const scenarios: Record<SnowScenario, string> = {
  six: '6张授予 · 成功',
  five: '5张授予 · 不加分',
  native: '5张授予＋1张原生橙',
  double: '两张歌曲',
  failure: 'LIVE失败',
  recolor: '授予后改成紫色',
};
const query = new URLSearchParams(location.search);
const initial = query.has('manual')
  ? 'double'
  : ((Object.keys(scenarios).find((key) => key === query.get('case')) ?? 'six') as SnowScenario);
const get = useGameStore.getState;
function check(r: { success: boolean; error?: string }) {
  if (!r.success) throw Error(r.error || '指令失败');
}

// Only the local fixture driver knows its starting hand. No prepared score or private snapshot.
type PreviewStop = 'main' | 'confirm' | 'score' | 'manual';
function prepare(scene: SnowScenario, stop: PreviewStop) {
  setupSnow(scene);
  if (stop === 'main') return;
  get().endPhase();
  get().endPhase();
  check(get().setLiveCard('song'));
  if (scene === 'double') check(get().setLiveCard('song2'));
  check(get().confirmSubPhase(SubPhase.LIVE_SET_FIRST_PLAYER));
  check(get().confirmSubPhase(SubPhase.LIVE_SET_SECOND_PLAYER));
  const resolve = () => {
    const effect = get().playerViewState?.activeEffect;
    if (effect)
      check(get().confirmEffectStep(effect.id, undefined, undefined, effect.canResolveInOrder));
  };
  resolve();
  check(get().confirmSubPhase(SubPhase.PERFORMANCE_LIVE_START_EFFECTS));
  check(get().acceptAutomaticJudgment());
  if (get().getCurrentSubPhaseView() !== SubPhase.RESULT_FIRST_SUCCESS_EFFECTS) return;
  if (stop === 'manual') {
    // Choose and confirm only the first song. The board owns completion and the next prompt.
    const choice = get().playerViewState?.activeEffect;
    const source = choice?.selectableObjectIds?.[0];
    if (!choice || !source) throw Error('没有可选择的成功效果');
    check(get().confirmEffectStep(choice.id, source.replace(/^obj_/, '')));
    const first = get().playerViewState?.activeEffect;
    if (!first) throw Error('未进入第一张歌曲的确认窗口');
    check(get().confirmEffectStep(first.id));
  } else if (stop === 'score') resolve();
}

function App() {
  const view = useGameStore((s) => s.playerViewState);
  const [scenario, setScenario] = useState<SnowScenario>(initial);
  const [reduced, setReduced] = useState(query.has('reduced'));
  const bar = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!bar.current) return;
    const observer = new ResizeObserver(([entry]) =>
      document.documentElement.style.setProperty(
        '--snow-qa-height',
        `${entry.target.getBoundingClientRect().height}px`
      )
    );
    observer.observe(bar.current);
    return () => observer.disconnect();
  }, []);
  const menu = useRef<HTMLDetailsElement>(null);
  const reset = (next = scenario, point: PreviewStop = 'main') => {
    if (menu.current) menu.current.open = false;
    setScenario(next);
    prepare(next, point);
  };
  return (
    <MotionConfig reducedMotion={reduced ? 'always' : 'user'}>
      <div className="snow-test-board">
        <BattleViewportShell>
          <GameBoard key={view?.match.matchId} />
        </BattleViewportShell>
      </div>
      <aside ref={bar} className="snow-qa" aria-label="Snow halation 测试工具">
        <div className="snow-qa-row">
          <strong>Snow halation</strong>
          {scenario === 'double' ? (
            <>
              <button onClick={() => reset('double', 'manual')}>重开 · 逐张</button>
              <button onClick={() => reset('double', 'score')}>重开 · 顺序</button>
            </>
          ) : (
            <>
              <button onClick={() => reset(scenario, 'score')}>重开并结算</button>
              <button onClick={() => reset(scenario, 'confirm')}>停在确认前</button>
            </>
          )}
          <details ref={menu}>
            <summary>测试选项</summary>
            <div className="snow-options">
              <button onClick={() => reset()}>从主阶段开始</button>
              {scenario === 'double' ? (
                <button onClick={() => reset('double', 'confirm')}>手选第一张</button>
              ) : (
                <button onClick={() => reset('double', 'manual')}>双曲逐张发动</button>
              )}
              <label>
                场景
                <select
                  aria-label="测试场景"
                  value={scenario}
                  onChange={(e) => reset(e.target.value as SnowScenario, 'score')}
                >
                  {Object.entries(scenarios).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                onClick={() => {
                  const s = useGameStore.getState();
                  s.setViewingPlayer(view?.match.viewerSeat === 'FIRST' ? 'p2' : 'p1');
                }}
              >
                切换双方视角
              </button>
              <label>
                <input
                  type="checkbox"
                  checked={reduced}
                  onChange={(e) => {
                    setReduced(e.target.checked);
                  }}
                />
                减少动态
              </label>
              <p>
                「重开 ·
                逐张」会自动确认第一张歌，第一段橙海结束后点「继续处理」发动第二张。「从主阶段开始」可拖放歌曲并观看完整声援。
              </p>
            </div>
          </details>
          <output>
            {scenarios[scenario]} ·{' '}
            {view?.match.entrance?.snowHalationSuccess
              ? view.match.entrance.snowHalationSuccess.afterglow
                ? '橙海余韵'
                : '完整橙海'
              : view?.activeEffect
                ? '待确认'
                : '本地测试局'}{' '}
            {view?.match.liveResult?.scores.FIRST ?? ''}
          </output>
        </div>
      </aside>
    </MotionConfig>
  );
}
prepareSnowPreviewImages().then(
  () => {
    prepare(
      initial,
      query.has('manual')
        ? 'manual'
        : query.has('score')
          ? 'score'
          : query.has('confirm')
            ? 'confirm'
            : 'main'
    );
    createRoot(document.getElementById('root')!).render(<App />);
  },
  () => {
    document.getElementById('root')!.textContent = '歌曲卡图未能加载，请刷新后重试。';
  }
);
