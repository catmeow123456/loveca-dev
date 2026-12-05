import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Clock3, LockKeyhole, Minus, Plus, SlidersHorizontal, X } from 'lucide-react';
import type { PlayerViewState, ViewFrontCardInfo } from '@game/online/types';
import { HeartColor } from '@game/shared/types/enums';
import {
  MAX_SOLITAIRE_BONUS,
  type SolitaireBonusMember,
  type SolitaireBonusView,
} from '@game/shared/types/solitaire-member-bonus';
import { useGameStore } from '@/store/gameStore';
import { useBattleCommandSubmission } from '@/lib/battleCommandSubmission';
import { HEART_ICON_SOURCE_BY_COLOR, MODIFIER_ICON_SOURCE } from '@/lib/modifierIconAssets';
import './solitaire-bonus.css';

const colorNames: Record<HeartColor, string> = {
  PINK: '桃',
  RED: '红',
  YELLOW: '黄',
  GREEN: '绿',
  BLUE: '蓝',
  PURPLE: '紫',
  ORANGE: '橙',
  GRAY: '无色',
  RAINBOW: '全色',
};
const colors = Object.values(HeartColor);
const slotNames = { LEFT: '左侧', CENTER: '中央', RIGHT: '右侧' };

function Stepper({
  label,
  value,
  disabled,
  change,
}: {
  label: string;
  value: number;
  disabled: boolean;
  change: (value: number) => void;
}) {
  return (
    <div className="solo-stepper">
      <button
        type="button"
        aria-label={`减少${label}`}
        disabled={disabled || value <= 0}
        onClick={() => change(value - 1)}
      >
        <Minus size={15} />
      </button>
      <output aria-label={label}>+{value}</output>
      <button
        type="button"
        aria-label={`增加${label}`}
        disabled={disabled || value >= MAX_SOLITAIRE_BONUS}
        onClick={() => change(value + 1)}
      >
        <Plus size={15} />
      </button>
    </div>
  );
}

function BonusEditor({
  member,
  info,
  view,
  color,
  setColor,
}: {
  color: HeartColor;
  setColor: (color: HeartColor) => void;
  member: SolitaireBonusMember;
  info?: ViewFrontCardInfo;
  view: SolitaireBonusView;
}) {
  const baseline = member.pending ?? member.applied;
  const [blade, setBlade] = useState(baseline.blade);
  const [hearts, setHearts] = useState(baseline.hearts);
  const [error, setError] = useState('');
  const save = useGameStore((s) => s.setSolitaireMemberBonus);
  const dirty =
    blade !== baseline.blade ||
    colors.some((c) => count(c) !== (baseline.hearts.find((h) => h.color === c)?.count ?? 0));
  function count(c: HeartColor) {
    return hearts.find((h) => h.color === c)?.count ?? 0;
  }
  const currentColorCount =
    info?.hearts?.filter((h) => h.color === color).reduce((sum, h) => sum + h.count, 0) ?? 0;
  const submitting = useBattleCommandSubmission((s) => s.pendingCount > 0);
  const disabled = !!view.blockedReason || submitting;
  const clearedBlade = view.bladeLocked ? member.applied.blade : 0;
  const hasSavedBonus = baseline.blade !== clearedBlade || baseline.hearts.length > 0;
  const canClear = hasSavedBonus || blade !== clearedBlade || hearts.length > 0;

  function submit(nextBlade: number, nextHearts: typeof hearts) {
    const result = save({
      cardId: member.cardId,
      lifecycleId: member.lifecycleId,
      windowId: view.windowId,
      blade: nextBlade,
      hearts: nextHearts,
    });
    setError(result.error ?? '');
  }

  function clearMember() {
    if (hasSavedBonus) {
      submit(clearedBlade, []);
    } else {
      setBlade(clearedBlade);
      setHearts([]);
      setError('');
    }
  }
  const status =
    error ||
    view.blockedReason ||
    (member.pending
      ? '已保存，当前效果结算完毕后生效'
      : view.bladeLocked
        ? '已进入应援判定，棒数已锁定'
        : view.deferred
          ? '当前效果结算完毕后生效'
          : '立即生效，保留至本回合结束');
  const StatusIcon = disabled || view.bladeLocked ? LockKeyhole : view.deferred ? Clock3 : Check;
  return (
    <>
      <div className="solo-stat">
        <div>
          <span>
            <img src={MODIFIER_ICON_SOURCE.blade} alt="" />
            额外棒数
          </span>
          <small>成员当前 {info?.blade ?? 0} 棒</small>
        </div>
        <Stepper
          label="额外棒数"
          value={blade}
          disabled={disabled || view.bladeLocked}
          change={setBlade}
        />
      </div>
      <div className="solo-stat">
        <div>
          <span>
            <img src={HEART_ICON_SOURCE_BY_COLOR[color]} alt="" />
            {colorNames[color]}心加成
          </span>
          <small>
            成员当前 {currentColorCount} 颗{colorNames[color]}心
          </small>
        </div>
        <Stepper
          label={colorNames[color] + '心'}
          value={count(color)}
          disabled={disabled}
          change={(n) => {
            const rest = hearts.filter((h) => h.color !== color);
            setHearts(n ? [...rest, { color, count: n }] : rest);
          }}
        />
      </div>
      <div className="solo-colors" role="group" aria-label="心的颜色">
        {colors.map((c) => (
          <button
            type="button"
            key={c}
            aria-label={`选择${colorNames[c]}心`}
            aria-pressed={color === c}
            title={colorNames[c] + '心'}
            onClick={() => setColor(c)}
          >
            <img src={HEART_ICON_SOURCE_BY_COLOR[c]} alt="" />
            {count(c) > 0 && <b>{count(c)}</b>}
          </button>
        ))}
      </div>
      <footer>
        <p role="status">
          <StatusIcon size={14} />
          {status}
        </p>
        <div className="solo-actions">
          <button
            type="button"
            className="solo-clear"
            disabled={disabled || !canClear}
            onClick={clearMember}
          >
            {view.bladeLocked ? '清空额外心' : '清空本成员'}
          </button>
          <button
            type="button"
            className="solo-apply"
            disabled={disabled || !dirty}
            onClick={() => submit(blade, hearts)}
          >
            {!dirty && member.pending
              ? '等待生效'
              : !dirty && (blade || hearts.length)
                ? '已保存'
                : '应用加成'}
          </button>
        </div>
      </footer>
    </>
  );
}

export function SolitaireBonusAssistant({
  state,
  view,
  localDebug,
}: {
  state: PlayerViewState;
  localDebug: boolean;
  view: SolitaireBonusView;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState('');
  const [color, setColor] = useState(HeartColor.RED);
  const trigger = useRef<HTMLButtonElement>(null);
  const closer = useRef<HTMLButtonElement>(null);
  const imagePath = useGameStore((s) => s.getCardImagePath);
  useEffect(() => {
    if (!open) return;
    closer.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open]);
  const member = view.members.find((m) => m.cardId === selected) ?? view.members[0];
  const getInfo = (m: SolitaireBonusMember) => state.objects['obj_' + m.cardId]?.frontInfo;
  return createPortal(
    <aside className="solo-assistant" aria-label="成员模拟加成助手">
      <button
        type="button"
        className="solo-trigger"
        ref={trigger}
        aria-expanded={open}
        aria-controls="solo-bonus-panel"
        onClick={() => setOpen(!open)}
      >
        <SlidersHorizontal size={16} />
        模拟加成
      </button>
      {open && (
        <section id="solo-bonus-panel" role="dialog" aria-label="模拟加成" className="solo-panel">
          <header>
            <div>
              <small>
                {localDebug
                  ? `本地调试 · ${state.match.viewerSeat === 'FIRST' ? 'P1' : 'P2'}`
                  : '对墙练习'}
              </small>
              <h2>模拟加成</h2>
            </div>
            <button
              type="button"
              aria-label="关闭模拟加成"
              ref={closer}
              onClick={() => {
                setOpen(false);
                trigger.current?.focus();
              }}
            >
              <X size={18} />
            </button>
          </header>
          {member ? (
            <>
              <h3>场上成员</h3>
              <div className="solo-members">
                {view.members.map((m) => {
                  const info = getInfo(m);
                  const name = info?.nameCn ?? info?.nameJp ?? info?.cardCode;
                  return (
                    <button
                      type="button"
                      key={m.lifecycleId}
                      aria-label={`${slotNames[m.slot]} · ${name}`}
                      aria-pressed={m.cardId === member.cardId}
                      onClick={() => setSelected(m.cardId)}
                    >
                      {info && <img src={imagePath(info.cardCode)} alt="" />}
                      <small>{slotNames[m.slot]}</small>
                      <strong>{name}</strong>
                    </button>
                  );
                })}
              </div>
              <BonusEditor
                key={JSON.stringify([
                  member.lifecycleId,
                  view.windowId,
                  member.pending,
                  member.applied,
                ])}
                color={color}
                setColor={setColor}
                member={member}
                info={getInfo(member)}
                view={view}
              />
            </>
          ) : (
            <p className="solo-empty">己方成员登场后，就能为她调整棒数和心。</p>
          )}
        </section>
      )}
    </aside>,
    document.body
  );
}
