import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminPageHeader } from './AdminPageHeader';
import { AnnualRecapPage } from '../pages/AnnualRecapPage';
import { listAdminUsers, type AdminUserSummary } from '@/lib/adminUserClient';
import { apiClient, type ApiResponse } from '@/lib/apiClient';

interface Status {
  year: number;
  enabled: boolean;
  running: boolean;
  failed: boolean;
  calculatedAt: string | null;
}
const path = '/api/annual-recap/admin/';
export function AnnualRecapAdminPage({ onBack }: { onBack: () => void }) {
  const [status, setStatus] = useState<Status | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(''),
    [query, setQuery] = useState(''),
    [accounts, setAccounts] = useState<readonly AdminUserSummary[]>([]);
  const [offset, setOffset] = useState(0),
    [total, setTotal] = useState(0),
    [searchError, setSearchError] = useState(''),
    [searching, setSearching] = useState(false);
  const revision = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++revision.current;
    try {
      const r = await apiClient.get<Status>(path + 'status');
      if (id !== revision.current) return;
      if (!r.data) throw Error(r.error?.message || '获取状态失败');
      setStatus(r.data);
      setError('');
    } catch (e) {
      if (id === revision.current) setError(String(e instanceof Error ? e.message : e));
    }
  }, []);
  useEffect(() => {
    void refresh();
    return () => {
      revision.current++;
    };
  }, [refresh]);
  useEffect(() => {
    if (!status?.running) return;
    const t = window.setInterval(refresh, 1800);
    return () => window.clearInterval(t);
  }, [status?.running, refresh]);
  useEffect(() => {
    if (!status?.calculatedAt) return;
    let alive = true;
    setSearching(true);
    setSearchError('');
    setAccounts([]);
    const t = window.setTimeout(() => {
      listAdminUsers({ query: query.trim(), limit: 10, offset })
        .then((r) => {
          if (alive) {
            setAccounts(r.users);
            setTotal(r.total);
          }
        })
        .catch((e) => {
          if (alive) setSearchError(e.message);
        })
        .finally(() => {
          if (alive) setSearching(false);
        });
    }, 200);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [query, offset, status?.calculatedAt]);
  async function act(request: () => Promise<ApiResponse<Status>>) {
    setBusy(true);
    setError('');
    revision.current++;
    try {
      const r = await request();
      if (!r.data) throw Error(r.error?.message || '操作失败');
      revision.current++;
      setStatus(r.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : '操作失败');
    } finally {
      setBusy(false);
    }
  }
  if (preview)
    return (
      <AnnualRecapPage key={preview} target={'admin/' + preview} onBack={() => setPreview('')} />
    );
  return (
    <div className="app-shell min-h-screen">
      <AdminPageHeader title="年度总结" category="内容与平台" onBack={onBack} />
      <main className="mx-auto grid max-w-3xl gap-5 p-4 sm:p-8">
        {error && (
          <p role="alert">
            {error} <button onClick={refresh}>刷新状态</button>
          </p>
        )}
        {status ? (
          <>
            <section className="product-workbench p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-bold">{status.year} 年度总结</h2>
                <button
                  type="button"
                  role="switch"
                  aria-checked={status.enabled}
                  disabled={busy || !status.calculatedAt}
                  className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold disabled:opacity-50"
                  onClick={() =>
                    void act(() => apiClient.put(path + 'visibility', { enabled: !status.enabled }))
                  }
                >
                  <span
                    aria-hidden="true"
                    className={
                      'inline-flex h-5 w-9 items-center rounded-full p-0.5 ' +
                      (status.enabled
                        ? 'bg-[var(--accent-primary)] justify-end'
                        : 'bg-[var(--text-muted)] justify-start')
                    }
                  >
                    <span className="h-4 w-4 rounded-full bg-white" />
                  </span>
                  向玩家开放
                </button>
              </div>
              <p className="my-4 text-sm text-[var(--text-secondary)]" role="status">
                {status.running
                  ? '正在计算，完成后会自动更新。'
                  : status.failed
                    ? '上次计算失败，可以重新计算。'
                    : status.calculatedAt
                      ? '最近计算于 ' +
                        new Date(status.calculatedAt).toLocaleString('zh-CN', {
                          timeZone: 'Asia/Shanghai',
                          hour12: false,
                        }) +
                        '（北京时间）'
                      : '尚未生成报告'}
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  className="button-secondary min-h-10 px-4 text-sm font-semibold disabled:opacity-50"
                  disabled={busy || status.running}
                  onClick={() => act(() => apiClient.post(path + 'recalculate', {}))}
                >
                  {status.calculatedAt ? '重新计算' : '生成当年报告'}
                </button>
                <button
                  className="button-secondary min-h-10 px-4 text-sm font-semibold disabled:opacity-50"
                  disabled={!status.calculatedAt}
                  onClick={() => setPreview('platform')}
                >
                  预览全站篇
                </button>
              </div>
            </section>
            {status.calculatedAt && (
              <section className="product-workbench p-5">
                <h2 className="mb-3 text-lg font-bold">预览个人篇</h2>
                <input
                  className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 py-2"
                  type="search"
                  aria-label="搜索玩家"
                  placeholder="输入用户名或昵称"
                  value={query}
                  onChange={(e) => {
                    setOffset(0);
                    setQuery(e.target.value);
                  }}
                />
                {searchError ? (
                  <p role="alert">{searchError}</p>
                ) : searching ? (
                  <p role="status">正在查找玩家…</p>
                ) : !accounts.length ? (
                  <p>没有找到玩家</p>
                ) : (
                  <ul className="mt-2 divide-y divide-[var(--border-subtle)]">
                    {accounts.map((p) => (
                      <li key={p.id}>
                        <button
                          className="flex w-full items-center justify-between gap-2 py-3 text-left"
                          onClick={() => setPreview('players/' + p.id)}
                        >
                          <span>
                            {p.display_name || p.username}{' '}
                            {p.display_name && <small>@{p.username}</small>}
                          </span>
                          <span>预览 →</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {(offset > 0 || total > 10) && (
                  <div className="mt-3 flex gap-4">
                    <button disabled={!offset || searching} onClick={() => setOffset(offset - 10)}>
                      上一页
                    </button>
                    <button
                      disabled={offset + 10 >= total || searching}
                      onClick={() => setOffset(offset + 10)}
                    >
                      下一页
                    </button>
                  </div>
                )}
              </section>
            )}
          </>
        ) : (
          !error && <p role="status">正在读取年度总结状态…</p>
        )}
      </main>
    </div>
  );
}
