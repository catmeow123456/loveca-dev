import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/common';
import { apiClient } from '@/lib/apiClient';
import { annualLetterKey, markAnnualLetterOpened } from '@/lib/annualRecapLetter';
import { useAuthStore } from '@/store/authStore';

interface Report {
  year: number;
  calculatedAt: string;
  excludedCardCodes: readonly string[];
  platform: object;
  personal: { name: string; data: object | null } | null;
}

export function AnnualRecapPage({
  target = 'me',
  onBack,
}: {
  target?: string;
  onBack: () => void;
}) {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const userId = useAuthStore((s) => s.user?.id);
  useEffect(() => {
    let alive = true;
    setReport(null);
    setError('');
    const load = async () => {
      try {
        const response = await apiClient.get<Report>('/api/annual-recap/' + target);
        if (!alive) return;
        setReport(response.data);
        setError(response.error?.message ?? '');
      } catch {
        if (alive) setError('读取年度报告失败');
      }
    };
    void load();
    const check = async () => {
      if (target !== 'me' || document.hidden) return;
      try {
        const response = await apiClient.get<{ enabled: boolean }>(
          '/api/annual-recap/availability'
        );
        if (alive && !response.data?.enabled) {
          setReport(null);
          setError('年度报告暂未开放');
        }
      } catch {
        /* A subsequent focus or refresh retries. */
      }
    };
    const timer = target === 'me' ? window.setInterval(check, 30_000) : undefined;
    window.addEventListener('focus', check);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', check);
    };
  }, [target, attempt]);
  return (
    <div className="app-shell flex h-dvh flex-col">
      <PageHeader
        title={
          target === 'me'
            ? '年度总结'
            : report?.personal
              ? report.personal.name + '的年度总结'
              : '年度总结预览'
        }
        onBack={onBack}
        backLabel={target === 'me' ? '返回大厅' : '返回年度总结管理'}
      />
      {error ? (
        <div className="p-6" role="alert">
          {error}{' '}
          <button
            className="button-secondary min-h-10 px-4 text-sm"
            onClick={() => setAttempt((n) => n + 1)}
          >
            重新读取
          </button>
        </div>
      ) : report ? (
        <>
          {report.personal && !report.personal.data && (
            <p className="px-4 py-2 text-sm" role="status">
              今年还没有可归属的对局记录，可以看看全站篇。
            </p>
          )}
          <iframe
            className="min-h-0 w-full flex-1 border-0"
            title="年度打牌日历"
            src="/annual-recap/index.html"
            onLoad={(e) => {
              const frame = e.currentTarget.contentWindow as
                | (Window & {
                    showAnnualReport?: (data: Report, onLetterOpened?: () => void) => void;
                  })
                | null;
              try {
                if (!frame?.showAnnualReport) throw new Error();
                frame.showAnnualReport(
                  report,
                  target === 'me' && userId && report.personal?.data
                    ? () => markAnnualLetterOpened(annualLetterKey(userId, report.year))
                    : undefined
                );
              } catch {
                setError('年度报告暂时无法显示');
              }
            }}
          />
        </>
      ) : (
        <p className="p-6" role="status">
          正在打开年度报告…
        </p>
      )}
    </div>
  );
}
