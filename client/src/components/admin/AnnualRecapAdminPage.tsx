import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Globe2,
  LockKeyhole,
  RefreshCw,
  Search,
  UsersRound,
} from 'lucide-react';
import './annual-recap-admin.css';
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
      <main className="recap-admin">
        {error && (
          <div className="recap-admin-alert" role="alert">
            {error}{' '}
            <button type="button" onClick={refresh}>
              刷新状态
            </button>
          </div>
        )}
        {status ? (
          <>
            <section
              className="product-workbench recap-release"
              aria-labelledby="recap-release-title"
            >
              <header className="recap-release-cover">
                <span>{status.year}</span>
                <h2 id="recap-release-title">年度打牌日历</h2>
              </header>
              <div className="recap-release-body">
                <button
                  className="recap-release-switch"
                  type="button"
                  role="switch"
                  aria-label="向玩家开放"
                  aria-checked={status.enabled}
                  disabled={busy || !status.calculatedAt}
                  onClick={() =>
                    void act(() => apiClient.put(path + 'visibility', { enabled: !status.enabled }))
                  }
                >
                  {status.enabled ? <UsersRound size={17} /> : <LockKeyhole size={17} />}
                  <span>{status.enabled ? '已向玩家开放' : '仅管理员可见'}</span>
                  <i aria-hidden="true" />
                </button>
                <div role="status" className="recap-refresh-status">
                  {status.running ? (
                    '正在生成报告…'
                  ) : status.failed ? (
                    '上次计算失败'
                  ) : status.calculatedAt ? (
                    <>
                      最近生成
                      <time dateTime={status.calculatedAt}>
                        {new Date(status.calculatedAt).toLocaleString('zh-CN', {
                          timeZone: 'Asia/Shanghai',
                          month: 'long',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: false,
                        })}
                        （北京时间）
                      </time>
                    </>
                  ) : (
                    '尚未生成报告'
                  )}
                </div>
                <button
                  type="button"
                  className={
                    'recap-admin-action ' +
                    (status.calculatedAt ? 'button-secondary' : 'button-primary')
                  }
                  disabled={busy || status.running}
                  onClick={() => act(() => apiClient.post(path + 'recalculate', {}))}
                >
                  <RefreshCw size={15} /> {status.calculatedAt ? '重新计算' : '生成当年报告'}
                </button>
              </div>
            </section>
            <section
              className="product-workbench recap-previews"
              aria-labelledby="recap-preview-title"
            >
              <header className="recap-preview-head">
                <h2 id="recap-preview-title">报告预览</h2>
                <button
                  type="button"
                  className="recap-platform-preview"
                  disabled={!status.calculatedAt}
                  onClick={() => setPreview('platform')}
                >
                  <Globe2 size={16} />
                  预览全站篇
                  <ArrowRight size={15} />
                </button>
              </header>
              {status.calculatedAt ? (
                <>
                  <label className="recap-player-search">
                    <Search size={17} aria-hidden="true" />
                    <input
                      type="search"
                      aria-label="搜索玩家"
                      placeholder="搜索玩家昵称或用户名"
                      value={query}
                      onChange={(e) => {
                        setOffset(0);
                        setQuery(e.target.value);
                      }}
                    />
                  </label>
                  {searchError ? (
                    <p className="recap-preview-note" role="alert">
                      {searchError}
                    </p>
                  ) : searching ? (
                    <p className="recap-preview-note" role="status">
                      正在查找玩家…
                    </p>
                  ) : !accounts.length ? (
                    <p className="recap-preview-note">没有找到玩家</p>
                  ) : (
                    <ul className="recap-account-list" aria-label="个人报告">
                      {accounts.map((player) => (
                        <li key={player.id}>
                          <button
                            type="button"
                            onClick={() => setPreview('players/' + player.id)}
                            aria-label={
                              '预览 ' + (player.display_name || player.username) + ' 的个人报告'
                            }
                          >
                            <span className="recap-account-initial" aria-hidden="true">
                              {Array.from(player.display_name || player.username)[0]}
                            </span>
                            <span className="recap-account-name">
                              <strong>{player.display_name || player.username}</strong>
                              {player.display_name && player.display_name !== player.username && (
                                <small>@{player.username}</small>
                              )}
                            </span>
                            <ChevronRight size={17} aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {(offset > 0 || total > 10) && (
                    <div className="recap-pagination">
                      <span>
                        {Math.floor(offset / 10) + 1} / {Math.max(1, Math.ceil(total / 10))}
                      </span>
                      <button
                        type="button"
                        aria-label="上一页"
                        disabled={!offset || searching}
                        onClick={() => setOffset(offset - 10)}
                      >
                        <ChevronLeft size={18} />
                      </button>
                      <button
                        type="button"
                        aria-label="下一页"
                        disabled={offset + 10 >= total || searching}
                        onClick={() => setOffset(offset + 10)}
                      >
                        <ChevronRight size={18} />
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <p className="recap-preview-note">生成报告后，即可预览全站和玩家的年度记录。</p>
              )}
            </section>
          </>
        ) : (
          !error && <p role="status">正在读取年度总结状态…</p>
        )}
      </main>
    </div>
  );
}
