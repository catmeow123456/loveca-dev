import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Clipboard, FolderOpen, LockKeyhole, X } from 'lucide-react';
import { GROUP_STARTERS, MIXED_STARTERS } from '@/components/deck/preset-decks';
import {
  checkDeck,
  fileLimit,
  loadCatalogue,
  startDeckGame,
  type Catalogue,
  type CheckedDeck,
  type Choice,
} from './deck';

const starters = [...GROUP_STARTERS, ...MIXED_STARTERS];
export type Pair = [Choice, Choice];

function Picker({
  side,
  source,
  result,
  change,
}: {
  side: '我方' | '对方';
  source: Choice;
  result: CheckedDeck | null;
  change: (value: Choice) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const reading = useRef(0);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const select = (value: Choice) => {
    reading.current++;
    setBusy(false);
    change(value);
  };
  async function readFile(item: File) {
    const id = ++reading.current;
    setBusy(true);
    change({ kind: 'empty' });
    let text = '';
    let error: string | undefined;
    if (item.size > fileLimit) error = '文件过大，请选择卡组导出的 YAML 文件。';
    else {
      try {
        text = await item.text();
      } catch {
        error = '未能读取文件，请重新选择。';
      }
    }
    if (id === reading.current) select({ kind: 'file', text, error });
  }
  const mirror = source.kind === 'mirror';
  const title =
    result && 'deck' in result
      ? result.deck.playerName
      : busy
        ? '正在读取…'
        : mirror
          ? '与我方相同'
          : source.kind === 'paste'
            ? '粘贴卡组文本'
            : '选择或拖入 YAML 文件';
  return (
    <section
      className="deck-seat"
      data-drag={drag}
      aria-label={side + '卡组'}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={(e) => {
        if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget))
          setDrag(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        const item = e.dataTransfer.files[0];
        if (item) void readFile(item);
      }}
    >
      <div className="deck-seat-title">
        <span>{side}</span>
        <strong title={title}>{title}</strong>
        {result && 'deck' in result && <Check size={17} aria-label="通过校验" />}
      </div>
      <div className="deck-actions">
        <input
          type="file"
          ref={file}
          hidden
          aria-label={side + '卡组文件'}
          accept=".yaml,.yml,.json,.txt"
          onChange={(e) => {
            const item = e.target.files?.[0];
            e.target.value = '';
            if (item) void readFile(item);
          }}
        />
        <button type="button" aria-label={side + '选择文件'} onClick={() => file.current?.click()}>
          <FolderOpen size={16} />
          选文件
        </button>
        <button
          type="button"
          aria-label={side + '粘贴文本'}
          aria-pressed={source.kind === 'paste'}
          onClick={() => select({ kind: 'paste', text: 'text' in source ? source.text : '' })}
        >
          <Clipboard size={15} />
          粘贴
        </button>
        <select
          aria-label={side + '预组'}
          value={source.kind === 'starter' ? source.id : mirror ? 'mirror' : ''}
          onChange={(e) => {
            if (e.target.value === 'mirror') {
              select({ kind: 'mirror' });
              return;
            }
            const starter = starters.find((s) => s.id === e.target.value);
            if (starter) select({ kind: 'starter', id: starter.id, deck: starter.deck });
          }}
        >
          <option value="" disabled>
            试试预组
          </option>
          {side === '对方' && <option value="mirror">与我方相同</option>}
          {starters.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      {source.kind === 'paste' && (
        <textarea
          autoFocus
          spellCheck={false}
          autoComplete="off"
          aria-label={side + '卡组文本'}
          value={source.text}
          onChange={(e) => select({ kind: 'paste', text: e.target.value })}
          placeholder="在此粘贴完整的 YAML 卡组文本"
          rows={4}
        />
      )}
      <div aria-live="polite">
        {result && 'error' in result && <p className="deck-error">{result.error}</p>}
        {result && 'deck' in result && (
          <p className="deck-tally">
            {result.deck.memberCards.length} 成员 · {result.deck.liveCards.length} LIVE ·{' '}
            {result.deck.energyDeck.length} 能量
            {result.drafts > 0 && <span>含 {result.drafts} 张草稿卡，仅供本地测试</span>}
            {result.missing > 0 && <span>其中 {result.missing} 张缺图，使用文字卡</span>}
          </p>
        )}
      </div>
    </section>
  );
}

export function DeckDialog({
  previous,
  close,
  started,
}: {
  previous: Pair | null;
  close: () => void;
  started: (pair: Pair) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [first, setFirst] = useState<Choice>(previous?.[0] ?? { kind: 'empty' });
  const [second, setSecond] = useState<Choice>(previous?.[1] ?? { kind: 'mirror' });
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    const loading = new AbortController();
    void loadCatalogue(loading.signal)
      .then(setCatalogue)
      .catch(() => {
        if (!loading.signal.aborted) setError('未能读取本地卡牌资料。请检查工作区的卡牌导出文件。');
      });
    return () => {
      loading.abort();
      modal.close();
    };
  }, []);
  const one = useMemo(() => checkDeck(first, catalogue), [first, catalogue]);
  const two = useMemo(() => checkDeck(second, catalogue), [second, catalogue]);
  const mirror = second.kind === 'mirror';
  const left = one && 'deck' in one ? one.deck : null;
  const right = mirror ? left : two && 'deck' in two ? two.deck : null;
  function start() {
    if (!catalogue || !left || !right) return;
    startDeckGame(catalogue, left, right);
    started([first, second]);
  }
  return (
    <dialog
      ref={dialog}
      className="stage-decks"
      aria-labelledby="deck-title"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        // Keep the native dialog cancel without clearing the board's selection.
        if (e.key === 'Escape') e.stopPropagation();
      }}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="deck-body">
        <button className="deck-close" type="button" aria-label="关闭卡组选择" onClick={close}>
          <X size={19} />
        </button>
        <header>
          <div className="deck-emblem" aria-hidden="true">
            <i />
            <i />
          </div>
          <div>
            <h1 id="deck-title">试用卡组</h1>
            <p>从「管理卡组」导出 YAML，或选预组。</p>
          </div>
        </header>
        <Picker side="我方" source={first} result={one} change={setFirst} />
        <Picker side="对方" source={second} result={two} change={setSecond} />
        {error && (
          <p role="alert" className="deck-error">
            {error}
          </p>
        )}
        <div className="deck-hint">
          <LockKeyhole size={13} />
          <span>
            牌表仅本页使用，刷新后清除。
            {catalogue?.publicImages ? '卡图按需从公共图源读取。' : '使用本机卡图。'}
          </span>
        </div>
        <footer>
          <div>
            <b>本机操作双方 · 从起手开始</b>
            <p>
              {catalogue
                ? '卡牌资料 ' + catalogue.date
                : error
                  ? '请关闭后重试'
                  : '读取本地卡牌资料…'}
            </p>
          </div>
          <button type="button" className="deck-go" disabled={!left || !right} onClick={start}>
            洗牌开局
          </button>
        </footer>
      </div>
    </dialog>
  );
}
