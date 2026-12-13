import { describe, expect, it } from 'vitest';
import {
  captureLogPosition,
  restoreLogPosition,
} from '../../client/src/lib/publicBattleLogReading';

function row(...seqs: number[]) {
  return { seq: seqs[0]!, endSeq: seqs.at(-1)!, eventIds: seqs.map(String) };
}

function viewport(scrollTop: number, ...heights: number[]) {
  let scrollHeight = 0;
  const children = heights.map((offsetHeight) => {
    const offsetTop = scrollHeight;
    scrollHeight += offsetHeight;
    return { offsetTop, offsetHeight };
  });
  return { scrollTop, clientHeight: 200, scrollHeight, children };
}

describe('对局日志的阅读位置', () => {
  const items = [row(1), row(7), row(10), row(12), row(13)];
  const view = viewport(140, 100, 100, 100, 100, 100);

  it('首次打开及接近底部时继续跟随，包括最后一行变高但行数不变', () => {
    const latest = captureLogPosition({ ...view, scrollTop: 298 }, items);
    expect(latest).toBeNull();
    expect(restoreLogPosition(viewport(298, 100, 100, 100, 100, 160), items, latest)).toBe(360);
  });

  it('回看时保留中央事件距顶部的位置，不受新增事件或前面一行高度变化影响', () => {
    const position = captureLogPosition(view, items);
    expect(position).toMatchObject({ seq: 10, offset: 60 });
    expect(
      restoreLogPosition(viewport(140, 100, 140, 100, 100, 100, 100), [...items, row(14)], position)
    ).toBe(180);
  });

  it('切换筛选时优先找原事件所属行，避免非连续分组吞掉中间的独立事件', () => {
    const position = captureLogPosition(view, items);
    const grouped = [row(1), row(7, 11), row(9, 10), row(12, 13)];
    expect(restoreLogPosition(viewport(0, 120, 100, 100, 120), grouped, position)).toBe(160);
  });

  it('长列表行折叠后原位置已超出行高时，目标行仍回到可见范围', () => {
    const expanded = viewport(340, 100, 100, 560, 100, 100);
    const position = captureLogPosition(expanded, items);
    expect(position).toMatchObject({ seq: 10, offset: -140 });
    const nextTop = restoreLogPosition(view, items, position);
    expect(nextTop).toBeLessThan(view.children[2]!.offsetTop);
    expect(nextTop + view.clientHeight).toBeGreaterThan(view.children[3]!.offsetTop);
  });

  it('被过滤的事件就近定位，截断和空列表不越界', () => {
    const position = captureLogPosition(view, items);
    const filtered = [row(1), row(7), row(12), row(13)];
    expect(restoreLogPosition(viewport(0, 100, 100, 100, 100), filtered, position)).toBe(140);
    expect(restoreLogPosition(view, [row(40), row(41), row(42), row(43), row(44)], position)).toBe(
      0
    );
    expect(restoreLogPosition(viewport(0), [], position)).toBe(0);
  });
});
