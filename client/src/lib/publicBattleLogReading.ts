import type { PublicBattleLogEventView } from './publicBattleLogFormatter';

type LogRow = Pick<PublicBattleLogEventView, 'seq' | 'endSeq' | 'eventIds'>;
type RowBox = Pick<HTMLElement, 'offsetTop' | 'offsetHeight'>;
interface LogViewport {
  readonly scrollTop: number;
  readonly clientHeight: number;
  readonly scrollHeight: number;
  readonly children: ArrayLike<Element | RowBox>;
}

export interface LogPosition {
  readonly eventId: string;
  readonly seq: number;
  readonly offset: number;
}

/** 列表的前 N 个直接子元素依次对应 N 行，末尾可能另有错误提示。 */
function rowBox(view: LogViewport, index: number) {
  return view.children[index] as RowBox;
}

/** null 表示继续跟随。以视口中部的行定位，不在每次滚动时测量整个列表。 */
export function captureLogPosition(view: LogViewport, rows: readonly LogRow[]): LogPosition | null {
  if (!rows.length || view.scrollHeight - view.clientHeight - view.scrollTop <= 12) return null;
  const middle = view.scrollTop + view.clientHeight / 2;
  let left = 0;
  let right = rows.length - 1;
  while (left < right) {
    const index = Math.floor((left + right) / 2);
    const box = rowBox(view, index);
    if (box.offsetTop + box.offsetHeight <= middle) left = index + 1;
    else right = index;
  }
  const row = rows[left]!;
  return {
    seq: row.seq,
    eventId: row.eventIds[0]!,
    offset: rowBox(view, left).offsetTop - view.scrollTop,
  };
}

export function restoreLogPosition(
  view: LogViewport,
  rows: readonly LogRow[],
  position: LogPosition | null
): number {
  const bottom = Math.max(0, view.scrollHeight - view.clientHeight);
  if (!position || !rows.length) return bottom;

  // 一行可能合并不连续的事件。先核对标识，原事件被过滤或截断时再找相邻序号。
  let nearest = 0;
  let distance = Infinity;
  for (const [index, row] of rows.entries()) {
    if (row.eventIds.includes(position.eventId)) {
      nearest = index;
      break;
    }
    const gap = Math.min(Math.abs(row.seq - position.seq), Math.abs(row.endSeq - position.seq));
    if (gap < distance) {
      nearest = index;
      distance = gap;
    }
  }
  const box = rowBox(view, nearest);
  // 从展开的长行切到短摘要时，原偏移可能让目标行完全离开视口。
  const offset =
    position.offset + box.offsetHeight <= 0 || position.offset >= view.clientHeight
      ? (view.clientHeight - box.offsetHeight) / 2
      : position.offset;
  return Math.max(0, Math.min(bottom, box.offsetTop - offset));
}
