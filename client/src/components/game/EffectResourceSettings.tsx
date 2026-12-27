import { useContext, useEffect, useRef, useState } from 'react';
import {
  clearEffectStorage,
  readEffectStorage,
  type EffectStorageUsage,
} from '@/lib/battleEffectStorage';
import { EffectLoadingContext } from './EffectLoadingProvider';

function sizeLabel(bytes: number) {
  if (!bytes) return '0 MiB';
  if (bytes < 1024 * 1024) return Math.ceil(bytes / 1024) + ' KiB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MiB';
}

export function EffectResourceSettings({ enabled }: { enabled: boolean }) {
  const { mode, setMode, pauseForMatch, paused, hidden } = useContext(EffectLoadingContext);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const [usage, setUsage] = useState<EffectStorageUsage | null>();
  const [step, setStep] = useState<'view' | 'confirm' | 'busy' | 'failed'>('view');
  useEffect(() => {
    if (step === 'confirm') {
      cancelRef.current?.focus({ preventScroll: true });
      submitRef.current?.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (step !== 'view' || hidden) return;
    let update: number | undefined;
    const sizes = new Map<string, number>();
    let live = true;
    async function refresh() {
      try {
        const result = await readEffectStorage(window.caches, sizes);
        if (!live) return;
        setUsage((old) =>
          old?.bytes === result.bytes && old.count === result.count ? old : result
        );
        // Only the open settings panel scans for new files. Never reread unchanged bodies.
        if (!document.hidden) update = window.setTimeout(refresh, 2500);
      } catch {
        if (live) setUsage(null);
      }
    }
    void refresh();
    return () => {
      live = false;
      window.clearTimeout(update);
    };
  }, [step, mode, paused, hidden]);
  async function clear() {
    setStep('busy');
    pauseForMatch();
    try {
      await clearEffectStorage(window.caches);
      setUsage({ count: 0, bytes: 0 });
      setStep('view');
    } catch {
      setStep('failed');
    }
  }

  return (
    <div className="mx-2 mb-1 border-b border-[var(--border-subtle)] pb-1">
      {enabled && (
        <>
          <div
            role="group"
            aria-label="特效资源加载"
            className="grid grid-cols-2 gap-1 rounded-lg border border-[var(--border-default)] p-1"
          >
            {(['smart', 'save'] as const).map((value) => (
              <button
                type="button"
                key={value}
                aria-pressed={value === mode}
                disabled={step === 'busy'}
                className={`min-h-9 rounded-md text-sm font-medium ${mode === value ? 'bg-[color-mix(in_srgb,var(--accent-primary)_20%,var(--bg-surface))] text-[var(--text-primary)] ring-1 ring-inset ring-[var(--accent-primary)]' : 'button-ghost text-[var(--text-secondary)]'}`}
                onClick={() => setMode(value)}
              >
                {value === 'smart' ? '智能加载' : '省流模式'}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs leading-5 text-[var(--text-secondary)]" aria-live="polite">
            {paused
              ? '本局已暂停预加载，点选模式可恢复。'
              : mode === 'smart'
                ? '优先准备手牌，再分批加载本局素材。'
                : '预加载一组手牌登场图，其他按需加载。'}
          </p>
        </>
      )}
      <div className="flex min-h-11 items-center gap-2">
        <span>特效缓存</span>
        <span role="status" className="flex-1 text-xs tabular-nums text-[var(--text-secondary)]">
          {usage === undefined ? '计算中…' : usage === null ? '无法读取' : sizeLabel(usage.bytes)}
        </span>
        {step !== 'confirm' && (
          <button
            type="button"
            aria-label="清理特效缓存"
            disabled={!usage?.count || step === 'busy'}
            className="button-ghost min-h-9 px-2 text-xs disabled:opacity-50"
            onClick={() => setStep('confirm')}
          >
            {step === 'busy' ? '清理中…' : '清理'}
          </button>
        )}
      </div>
      {step === 'confirm' && (
        <div className="mb-2 text-xs">
          <p className="leading-5">
            仅清理本机专属特效缓存。保留卡组和普通卡图，后续演出可能重新下载。
          </p>
          <div className="mt-2 flex justify-end gap-2">
            <button
              ref={cancelRef}
              type="button"
              className="button-ghost min-h-9 px-3"
              onClick={() => setStep('view')}
            >
              取消
            </button>
            <button
              ref={submitRef}
              type="button"
              className="button-primary min-h-9 scroll-mb-3 px-3"
              onClick={clear}
            >
              确认清理
            </button>
          </div>
        </div>
      )}
      {step === 'failed' && (
        <p role="alert" className="pb-2 text-xs">
          清理失败，请稍后重试。
        </p>
      )}
    </div>
  );
}
