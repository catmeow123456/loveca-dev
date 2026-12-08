// Shared album reader. Only the offline design preview supplies sample profiles.
window.openAnnualAlbum = function openAnnualAlbum(input) {
  const {
    profiles,
    builds,
    deckSlots,
    personalPrints,
    rankedLiveGroups = [],
    nonRankedLiveGroups,
    activity,
    annualArchetypes,
    cardUsage,
    cardPartners,
    recapCards,
    art,
    coverBlossom,
    cardBackArt,
    personalCardSheet,
    soundTracks,
    reportEnd,
    name,
  } = input;
  const year = reportEnd.slice(0, 4);
  const excludedCardCodes = new Set(input.excludedCardCodes);
  const cardUsageExclusionNote = '2 费自爆回收件（回收成员或 LIVE）不计入榜单。';
  const demo = !!input.demo;
  const prefix = demo ? '示例数据 · ' : '';
  const defaultFan = [art.ayumu, art.kanon, art.honoka];
  const seasonTones = { S1: 'amber', S2: 'violet', S3: 'jade' };
  document.documentElement.style.setProperty('--cover-blossom', `url("${coverBlossom}")`);
  const modeFamilies = {
    对墙打: '对墙打',
    双人调试: '双人调试',
    房间约战: '联机对局',
    公共桌匹配: '联机对局',
    娱乐模式: '联机对局',
    排位: '联机对局',
  };
  const monthCount = Number(reportEnd.slice(5, 7));
  const groupMonths = new Map();
  for (const { group, byMonth } of [...rankedLiveGroups, ...(nonRankedLiveGroups ?? [])]) {
    const counts = groupMonths.get(group) ?? Array(monthCount).fill(0);
    counts.forEach((_, i) => {
      counts[i] += byMonth[i] ?? 0;
    });
    groupMonths.set(group, counts);
  }
  const months = Array.from({ length: monthCount }, (_, i) => {
    const counts = [...groupMonths.values()].map((row) => row[i]);
    return { total: counts.reduce((sum, count) => sum + count, 0), counts };
  });
  const main = document.querySelector('#main');
  const demoPlayers = document.querySelector('#demo-players');
  const switchPlayer = document.querySelector('#switch-player');
  const preview = new URLSearchParams(location.search);
  let profile = Object.hasOwn(profiles, preview.get('player')) ? preview.get('player') : 'regular',
    pageIndex = 0,
    community =
      input.platformOnly ||
      ['#year', '#card-partners', '#deck-ranking', '#card-ranking'].includes(location.hash);
  let selected = new Set(),
    showName = true;
  let showScores = true,
    showRanks = true;
  let ticketFormat = 'long';
  const ticketPortraits = {
    'μ’s': [
      ['高坂穗乃果', 'assets/portraits/PL!-bp3-001-R.webp'],
      ['绚濑绘里', 'assets/portraits/PL!-bp3-002-R.webp'],
      ['南琴梨', 'assets/portraits/PL!-bp3-003-R.webp'],
      ['园田海未', 'assets/portraits/PL!-bp3-004-R+.webp'],
      ['星空凛', 'assets/portraits/PL!-bp3-005-R.webp'],
      ['西木野真姬', 'assets/portraits/PL!-bp3-006-R.webp'],
      ['东条希', 'assets/portraits/PL!-bp3-007-R.webp'],
      ['小泉花阳', 'assets/portraits/PL!-bp3-008-R+.webp'],
      ['矢泽日香', 'assets/portraits/PL!-bp3-009-R+.webp'],
    ],
    Aqours: [
      ['高海千歌', 'assets/portraits/PL!S-bp2-001-R.webp'],
      ['樱内梨子', 'assets/portraits/PL!S-bp2-002-R.webp'],
      ['松浦果南', 'assets/portraits/PL!S-bp2-003-R.webp'],
      ['黑泽黛雅', 'assets/portraits/PL!S-bp2-004-R.webp'],
      ['渡边曜', 'assets/portraits/PL!S-bp2-005-R+.webp'],
      ['津岛善子', 'assets/portraits/PL!S-bp2-006-R.webp'],
      ['国木田花丸', 'assets/portraits/PL!S-bp2-007-R+.webp'],
      ['小原鞠莉', 'assets/portraits/PL!S-bp2-008-R+.webp'],
      ['黑泽露比', 'assets/portraits/PL!S-bp2-009-R.webp'],
    ],
    虹咲: [
      ['上原步梦', 'assets/ticket-stage.webp'],
      ['中须霞', 'assets/portraits/PL!N-bp1-002-P.webp'],
      ['樱坂雫', 'assets/portraits/PL!N-bp1-003-P.webp'],
      ['朝香果林', 'assets/portraits/PL!N-bp1-004-P.webp'],
      ['宫下爱', 'assets/portraits/PL!N-bp1-005-P.webp'],
      ['近江彼方', 'assets/portraits/PL!N-bp1-006-P.webp'],
      ['优木雪菜', 'assets/portraits/PL!N-bp1-007-P.webp'],
      ['艾玛·维尔德', 'assets/portraits/PL!N-bp1-008-P.webp'],
      ['天王寺璃奈', 'assets/portraits/PL!N-bp1-009-P.webp'],
      ['三船栞子', 'assets/portraits/PL!N-bp1-010-P.webp'],
      ['米娅·泰勒', 'assets/portraits/PL!N-bp1-011-P.webp'],
      ['钟岚珠', 'assets/portraits/PL!N-bp1-012-P.webp'],
    ],
    'Liella!': [
      ['涩谷香音', 'assets/portraits/PL!SP-bp1-001-P.webp'],
      ['唐可可', 'assets/portraits/PL!SP-bp1-002-P.webp'],
      ['岚千砂都', 'assets/portraits/PL!SP-bp1-003-P.webp'],
      ['平安名堇', 'assets/portraits/PL!SP-bp1-004-P.webp'],
      ['叶月恋', 'assets/portraits/PL!SP-bp1-005-P.webp'],
      ['樱小路希奈子', 'assets/portraits/PL!SP-bp1-006-P.webp'],
      ['米女芽衣', 'assets/portraits/PL!SP-bp1-007-P.webp'],
      ['若菜四季', 'assets/portraits/PL!SP-bp1-008-P.webp'],
      ['鬼冢夏美', 'assets/portraits/PL!SP-bp1-009-P.webp'],
      ['薇恩·玛格丽特', 'assets/portraits/PL!SP-bp1-010-P.webp'],
      ['鬼冢冬毬', 'assets/portraits/PL!SP-bp1-011-P.webp'],
    ],
    莲之空: [
      ['日野下花帆', 'assets/portraits/PL!HS-bp1-001-P.webp'],
      ['村野沙耶香', 'assets/portraits/PL!HS-bp1-002-P.webp'],
      ['乙宗梢', 'assets/portraits/PL!HS-bp1-003-P+.webp'],
      ['夕雾缀理', 'assets/portraits/PL!HS-bp1-004-P+.webp'],
      ['大泽瑠璃乃', 'assets/portraits/PL!HS-bp1-005-P.webp'],
      ['藤岛慈', 'assets/portraits/PL!HS-bp1-006-P+.webp'],
      ['百生吟子', 'assets/portraits/PL!HS-bp1-007-P.webp'],
      ['徒町小铃', 'assets/portraits/PL!HS-bp1-008-P.webp'],
      ['安养寺姬芽', 'assets/portraits/PL!HS-bp1-009-P.webp'],
      ['赛拉丝·柳田·利林费尔德', 'assets/portraits/PL!HS-sd1-007-SD.webp'],
      ['桂城泉', 'assets/portraits/PL!HS-bp5-008-P.webp'],
    ],
    'A-RISE': [
      ['绮罗翼', 'assets/portraits/PL!-bp5-111-R.webp'],
      ['优木杏树', 'assets/portraits/PL!-bp5-222-R.webp'],
      ['统堂英玲奈', 'assets/portraits/PL!-bp5-333-R.webp'],
    ],
    'Saint Snow': [
      ['鹿角圣良', 'assets/portraits/PL!S-bp5-111-R.webp'],
      ['鹿角理亚', 'assets/portraits/PL!S-bp5-222-R.webp'],
    ],
    'Sunny Passion': [
      ['柊摩央', 'assets/portraits/PL!SP-bp5-111-R.webp'],
      ['圣泽悠奈', 'assets/portraits/PL!SP-bp5-222-R.webp'],
    ],
  };
  let portraitGroup, portraitIndex;
  const endingLabels = {
    farewell: '下次开局见',
    first: '首局纪念票',
    postmark: year === '2026' ? '首年邮戳' : '年度邮戳',
  };
  let endingStyle = 'farewell';
  let selectedChapters = new Set();
  const privacyKey = 'loveca.annual-recap.hide-opponent-names';
  let hideOpponentNames = false;
  try {
    hideOpponentNames = localStorage.getItem(privacyKey) === 'true';
  } catch {
    // The offline preview can still change the setting for this visit.
  }

  function frequencies(keys) {
    const counts = new Map();
    for (const key of keys) counts.set(key, (counts.get(key) || 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'));
  }
  function leaders(rows) {
    return rows.filter((row) => row[1] === rows[0]?.[1]).map((row) => row[0]);
  }
  function dateText(date) {
    const [, m, d] = date.split('-');
    return Number(m) + ' 月 ' + Number(d) + ' 日';
  }
  function datePeriod(start, end) {
    const first = dateText(start).replaceAll(' ', '');
    if (start === end) return first;
    const last =
      start.slice(0, 7) === end.slice(0, 7)
        ? Number(end.slice(8)) + '日'
        : dateText(end).replaceAll(' ', '');
    return first + '到' + last;
  }
  function weekStart(day) {
    const d = new Date(day + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
  }
  function hourCounts(rows) {
    const counts = Array(24).fill(0);
    for (const { time } of rows) if (time) counts[Number(time.slice(0, 2))]++;
    return counts;
  }
  function busiestPeriod(byDay) {
    // The dated starts are already in Beijing calendar order. Compare seven calendar days, including both endpoints.
    const days = Array.from(byDay, ([date, starts]) => ({
      date,
      dayNumber: Date.parse(date) / 86400000,
      count: starts.length,
    }));
    let left = 0,
      count = 0,
      best = null;
    for (const day of days) {
      count += day.count;
      while (day.dayNumber - days[left].dayNumber >= 7) count -= days[left++].count;
      if (!best || count > best.count) best = { start: days[left].date, end: day.date, count };
    }
    return best;
  }

  function baseCardCode(code) {
    return code.split('-').slice(0, 3).join('-');
  }
  function mainDeckCopies(slots) {
    const copies = new Map();
    for (const { code, count } of slots ?? []) {
      if (!code || !Number.isInteger(count) || count <= 0) return [];
      const base = baseCardCode(code);
      copies.set(base, (copies.get(base) ?? 0) + count);
    }
    return [...copies].sort(([a], [b]) => a.localeCompare(b));
  }
  const deckLabels = new Map(
    Object.entries(deckSlots).map(([id, slots]) => [
      JSON.stringify(mainDeckCopies(slots)),
      builds[id].label,
    ])
  );
  function personalLineupRanks(rows) {
    const cards = new Map(),
      decks = new Map();
    const memberAppearances = [];
    let memberDecks = 0;
    for (const row of rows) {
      const copies = mainDeckCopies(row.mainDeck ?? deckSlots[row.deck]);
      const key = copies.length
        ? JSON.stringify(copies)
        : builds[row.deck]
          ? JSON.stringify(mainDeckCopies(deckSlots[row.deck]))
          : null;
      if (key) {
        const representative = copies
          .filter(([code]) => !excludedCardCodes.has(code))
          .map(([code]) => personalPrints.get(code))
          .find((c) => c?.cardType === 'MEMBER');
        const deck = decks.get(key) ?? {
          name:
            deckLabels.get(key) ?? (representative ? representative.name + '构筑' : '未命名构筑'),
          games: 0,
        };
        deck.games++;
        decks.set(key, deck);
      }
      const members = new Set();
      for (const [code, count] of copies) {
        if (excludedCardCodes.has(code)) continue;
        const print = personalPrints.get(code);
        if (!print) continue;
        if (print.cardType === 'MEMBER') members.add(print.name);
        const tally = cards.get(code) ?? { ...print, games: 0, copies: 0 };
        tally.games++;
        tally.copies += count;
        cards.set(code, tally);
      }
      if (members.size) memberDecks++;
      memberAppearances.push(...members);
    }
    return {
      members: frequencies(memberAppearances),
      memberDecks,
      playedDecks: [...decks.values()].sort(
        (a, b) => b.games - a.games || a.name.localeCompare(b.name, 'zh-CN')
      ),
      cards: [...cards.values()].sort(
        (a, b) => b.games - a.games || b.copies - a.copies || a.code.localeCompare(b.code)
      ),
    };
  }
  function topThree(rows, unit) {
    const shown = rows.slice(0, 3);
    const cutoff = shown.at(-1)?.games;
    const extra = rows.slice(3).filter((row) => row.games === cutoff).length;
    return { shown, note: extra ? '另有 ' + extra + ' ' + unit + '同为 ' + cutoff + ' 场' : '' };
  }
  function personalUsage(rows, saved) {
    const snapshots = rows.filter((row) => Object.hasOwn(builds, row.deck));
    const identified = rows.filter((row) => row.sourceDeckId);
    const sources = new Map(frequencies(identified.map((row) => row.sourceDeckId)));
    const deckRanks = saved
      .filter((deck) => sources.has(deck.id))
      .map((deck) => ({
        ...deck,
        count: sources.get(deck.id),
      }))
      .sort(
        (left, right) =>
          right.count - left.count ||
          left.name.localeCompare(right.name, 'zh-CN') ||
          left.id.localeCompare(right.id)
      );
    const buildRanks = frequencies(snapshots.map((row) => row.deck));
    const sourceBuilds = new Map();
    for (const row of snapshots) {
      if (!row.sourceDeckId) continue;
      if (!sourceBuilds.has(row.sourceDeckId)) sourceBuilds.set(row.sourceDeckId, []);
      sourceBuilds.get(row.sourceDeckId).push(row.deck);
    }
    // Choose a distinct observed face from each frequently played saved deck, then from other played builds.
    const faces = new Set();
    for (const deck of deckRanks) {
      const representative = frequencies(sourceBuilds.get(deck.id) ?? [])
        .map(([id]) => builds[id].image)
        .find((image) => image && !faces.has(image));
      if (representative) faces.add(representative);
      if (faces.size === 3) break;
    }
    const coverArt = [
      ...new Set([...faces, ...buildRanks.map(([id]) => builds[id].image), ...defaultFan]),
    ].slice(0, 3);
    return {
      labeled: rows.filter((row) => row.sourceDeckId || Object.hasOwn(builds, row.deck)).length,
      deckTotal: identified.length,
      deckRanks,
      builds: buildRanks,
      classificationMix: deckClassificationMix(buildRanks),
      ...personalLineupRanks(rows),
      coverArt,
    };
  }
  // Input is the viewer's online starts, in Beijing date/time order.
  function opponentHistory(online, viewerId) {
    const seen = new Set();
    const players = new Map();
    const days = new Map();
    for (const row of online) {
      if (row.opponentKind && row.opponentKind !== 'USER') continue;
      const id = row.opponentUserId;
      if ((id && id === viewerId) || (row.matchId && seen.has(row.matchId))) continue;
      if (row.matchId) seen.add(row.matchId);
      if (!days.has(row.date)) days.set(row.date, []);
      days.get(row.date).push(row);
      if (!id) continue;
      const player = players.get(id) ?? {
        id,
        name: '未留昵称的玩家',
        count: 0,
        wins: 0,
        losses: 0,
        draws: 0,
      };
      if (row.opponentDisplayName) player.name = row.opponentDisplayName;
      player.count++;
      if (row.mode === '排位' ? row.settled : row.finished) {
        if (row.winnerSeat == null && ['DRAW', 'INFINITE_LOOP'].includes(row.endReason)) {
          player.draws++;
        } else if (
          ['FIRST', 'SECOND'].includes(row.viewerSeat) &&
          ['FIRST', 'SECOND'].includes(row.winnerSeat)
        ) {
          if (row.viewerSeat === row.winnerSeat) player.wins++;
          else player.losses++;
        }
      }
      players.set(id, player);
    }
    let run = null;
    let longest = null;
    for (const [date, starts] of days) {
      // Only claim a run when every possible order of equally precise starts agrees.
      const dateOnly = starts.some((row) => !row.time);
      for (let i = 0; i < starts.length;) {
        const first = starts[i];
        let end = i + 1;
        while (end < starts.length && (dateOnly || starts[end].time === first.time)) end++;
        const id = first.opponentUserId;
        if (id && starts.slice(i, end).every((r) => r.opponentUserId === id)) {
          if (run?.id !== id) run = { id, count: 0, start: date };
          run.count += end - i;
          if (run.count >= 3 && (!longest || run.count > longest.count))
            longest = { ...run, end: date };
        } else {
          run = null;
        }
        i = end;
      }
    }
    const ranked = [...players.values()].sort(
      (a, b) =>
        b.count - a.count || a.name.localeCompare(b.name, 'zh-CN') || a.id.localeCompare(b.id)
    );
    return { ranked, streak: longest && { ...longest, name: players.get(longest.id).name } };
  }
  function tableMemories(sample, eligible) {
    const result = [];
    const inReport = (day) => day >= year + '-01-01' && day <= reportEnd;
    const wallpaper = (sample.wallpaperPublishDays ?? []).filter(inReport).sort()[0];
    if (wallpaper)
      result.push({
        date: wallpaper,
        kind: 'wallpaper',
        title: '换了牌桌壁纸',
      });
    const badge = (sample.badges ?? [])
      .filter((b) => inReport(b.awardedDay))
      .sort((a, b) => a.awardedDay.localeCompare(b.awardedDay))[0];
    if (badge)
      result.push({
        date: badge.awardedDay,
        kind: 'badge',
        title: '收下 ' + badge.season + ' 徽章',
      });
    const practiceDecks = new Map();
    const savedNames = new Map(sample.saved.map((d) => [d.id, d.name]));
    for (const row of eligible) {
      if (!row.sourceDeckId) continue;
      if (modeFamilies[row.mode] !== '联机对局') {
        if (!practiceDecks.has(row.sourceDeckId)) practiceDecks.set(row.sourceDeckId, row.date);
      } else if (practiceDecks.get(row.sourceDeckId) < row.date) {
        const name = savedNames.get(row.sourceDeckId);
        result.push({
          date: row.date,
          kind: 'deck',
          deck: name ? '「' + name + '」' : '这副卡组',
          title: '从练习到联机',
        });
        break;
      }
    }
    return result.sort((a, b) => a.date.localeCompare(b.date));
  }
  function memoryList() {
    return (
      '<ol class="memory-notes" role="list">' +
      stats.memories
        .map(
          (m) =>
            `<li class="memory-${m.kind}">
              <span class="memory-print" aria-hidden="true"></span>
              <div><time datetime="${htmlText(m.date)}">${m.date.slice(5).replace('-', ' / ')}</time>
              <p>${m.deck ? htmlText(m.deck) + '<wbr>' : ''}<span>${htmlText(m.title)}</span></p></div></li>`
        )
        .join('') +
      '</ol>'
    );
  }
  // Starts are already in Beijing calendar order. Equal clock times keep the more recent date.
  function clockMemory(logs, period) {
    const morning = period === 'morning';
    const starts = logs.filter(
      ({ time }) =>
        /^\d{2}:[0-5]\d$/.test(time) &&
        (morning ? time >= '05:00' && time < '08:00' : time < '05:00')
    );
    if (!starts.length) return null;
    const row = starts.reduce((chosen, r) =>
      (morning ? r.time <= chosen.time : r.time >= chosen.time) ? r : chosen
    );
    const practice = modeFamilies[row.mode] !== '联机对局';
    const when = morning ? '清晨' : '凌晨';
    const label = (morning ? '清晨' : '深夜') + (practice ? '练牌' : '的牌桌');
    return {
      id: period,
      row,
      practice,
      when,
      label,
      dayCount: new Set(starts.map((r) => r.date)).size,
    };
  }
  function summarize(sample) {
    const seenMatches = new Set();
    const logs = sample.logs
      .filter((row) => {
        if (
          row.date < year + '-01-01' ||
          row.date > reportEnd ||
          !Object.hasOwn(modeFamilies, row.mode)
        )
          return false;
        if (row.matchId && seenMatches.has(row.matchId)) return false;
        if (row.matchId) seenMatches.add(row.matchId);
        return true;
      })
      .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? ''));
    const dates = [...new Set(logs.map((row) => row.date))];
    const byDay = new Map();
    for (const row of logs) {
      if (!byDay.has(row.date)) byDay.set(row.date, []);
      byDay.get(row.date).push(row);
    }
    const drills = [...new Set(logs.filter((r) => r.mode === '对墙打').map((r) => r.date))];
    const online = logs.filter((row) => modeFamilies[row.mode] === '联机对局');
    const ranked = online.filter((row) => row.mode === '排位');
    const settled = ranked.filter((row) => row.settled);
    const eligible = logs.filter((row) => {
      if (row.mode === '排位') return row.settled;
      if (modeFamilies[row.mode] === '联机对局') return row.finished;
      return row.mode === '对墙打' || (row.mode === '双人调试' && row.ownSeat === true);
    });
    const usage = {
      all: personalUsage(eligible, sample.saved),
      ranked: personalUsage(settled, sample.saved),
    };
    const bySeason = new Map();
    for (const row of settled) {
      if (!row.season) continue;
      if (!bySeason.has(row.season)) bySeason.set(row.season, []);
      bySeason.get(row.season).push(row);
    }
    const seasons = [...bySeason].map(([id, rows]) => {
      rows.sort((a, b) => a.ratedOrder - b.ratedOrder);
      return {
        id,
        cover: sample.seasonCovers?.[id],
        standing: sample.standings?.[id],
        rows,
        decks: frequencies(rows.map((row) => (builds[row.deck] ? row.deck : 'unknown'))),
      };
    });
    const shortNames = seasons.map((season) => seasonNumber(season.id));
    const uniqueNumbers = shortNames.every(Boolean) && new Set(shortNames).size === seasons.length;
    seasons.forEach((season, index) => {
      season.label = uniqueNumbers ? shortNames[index] : '#' + (index + 1);
    });
    const bestScoreSeason = seasons.reduce((best, season) => {
      const score = finalSeasonScore(season);
      return score !== null && (!best || score > finalSeasonScore(best)) ? season : best;
    }, null);
    const richRanked = settled.length >= 8 && seasons.length > 0;
    return {
      logs,
      dates,
      drills,
      online,
      memories: tableMemories(sample, eligible),
      opponents: opponentHistory(online, sample.viewerUserId),
      ranked,
      usage,
      seasons,
      seasonDeckKeys: seasonDeckKeys(seasons),
      bestScoreSeason,
      byDay,
      activityPeak: busiestPeriod(byDay),
      hourMax: Math.max(0, ...[...byDay.values()].map((rows) => Math.max(...hourCounts(rows)))),
      families: frequencies(logs.map((row) => modeFamilies[row.mode])),
      onlineModes: frequencies(online.map((row) => row.mode)),
      richRanked,
      annualRankPercent:
        Number.isInteger(sample.annualRankPercent) &&
        sample.annualRankPercent > 0 &&
        sample.annualRankPercent <= 100
          ? sample.annualRankPercent
          : null,
      hasRankDetail:
        richRanked ||
        Boolean(bestScoreSeason) ||
        seasons.length > 1 ||
        seasons.some((s) => s.standing),
      seasonDecks:
        seasons.filter((season) => season.decks.some(([id]) => id !== 'unknown')).length >= 2,
      earned: sample.badges ?? [],
      clockMemories: [clockMemory(logs, 'night'), clockMemory(logs, 'morning')].filter(Boolean),
      saved: sample.saved.filter((d) => d.createdThisYear !== false),
    };
  }
  let stats = summarize(profiles[profile]);
  community ||= !stats.logs.length;
  let seasonIndex = 0;
  let usageScope =
    preview.get('scope') === 'ranked' && hasDeckUsage(stats.usage.ranked) ? 'ranked' : 'all';
  let usageFromRanked = false;
  function hasDeckUsage(usage) {
    return Boolean(usage.builds.length || usage.deckRanks.length);
  }
  function hasUsage() {
    const all = stats.usage.all;
    return Boolean(all.playedDecks.length || all.cards.length || all.deckRanks.length);
  }
  function chapters() {
    if (!stats.logs.length) return [];
    const pages = ['cover'];
    if (hasUsage()) pages.push('favorites');
    pages.push('first', 'practice');
    if (stats.opponents.ranked[0]?.count > 1) pages.push('opponents');
    if (stats.ranked.length) pages.push('ranked');
    if (stats.richRanked && stats.seasonDecks) pages.push('season-decks');
    if (hasDeckUsage(stats.usage.all)) pages.push('reveal');
    else if (!hasUsage() && !stats.usage.all.labeled && stats.saved.length) pages.push('binder');
    if (stats.clockMemories.length) pages.push('clock');
    if (stats.memories.length) pages.push('memories');
    return [...pages, 'ticket'];
  }
  const requestedChapter = preview.get('chapter');
  let letterSealed = !requestedChapter && !community;
  const soundButton = document.querySelector('#recap-sound');
  const recapAudio = new Audio();
  recapAudio.preload = 'none';
  const soundKey = 'loveca.annual-recap.sound';
  let preferSound = true;
  try {
    preferSound = localStorage.getItem(soundKey) !== 'off';
  } catch {
    // Offline previews can keep the choice in memory.
  }
  let soundOn = letterSealed && preferSound;
  let track = null;
  let playAttempt = 0;
  function displaySound() {
    soundButton.setAttribute('aria-pressed', String(soundOn));
    soundButton.title = soundOn ? '关闭声音' : '开启声音';
    const hint = document.querySelector('#letter-sound-hint');
    if (hint) hint.textContent = soundOn ? '拆信时播放音乐' : '静音拆信';
  }
  function pauseSound() {
    playAttempt++;
    recapAudio.pause();
  }
  function soundFailed() {
    if (!soundOn) return;
    if (track === 'cue') return playTrack('theme');
    soundOn = false;
    displaySound();
  }
  function playTrack(next) {
    if (!soundOn || document.hidden) return;
    const attempt = ++playAttempt;
    if (track !== next || recapAudio.error) {
      track = next;
      recapAudio.loop = next === 'theme';
      recapAudio.volume = next === 'cue' ? 0.5 : 0.18;
      recapAudio.src = soundTracks[next];
    }
    recapAudio.play().catch((error) => {
      if (playAttempt !== attempt || error.name === 'AbortError') return;
      soundFailed();
    });
  }
  recapAudio.addEventListener('error', () => {
    if (recapAudio.error) soundFailed();
  });
  recapAudio.addEventListener('ended', () => {
    if (track === 'cue') playTrack('theme');
  });
  soundButton.onclick = () => {
    soundOn = !soundOn;
    preferSound = soundOn;
    try {
      localStorage.setItem(soundKey, soundOn ? 'on' : 'off');
    } catch {
      // The control also works when storage is unavailable.
    }
    if (!soundOn) pauseSound();
    else if (!letterSealed || community) playTrack('theme');
    displaySound();
  };
  function resumeSound() {
    if (track && soundOn && (!letterSealed || community)) {
      playTrack(recapAudio.ended ? 'theme' : track);
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseSound();
    else resumeSound();
  });
  window.addEventListener('pagehide', pauseSound);
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) resumeSound();
  });
  pageIndex = Math.max(
    0,
    chapters().indexOf(['night', 'morning'].includes(requestedChapter) ? 'clock' : requestedChapter)
  );
  function metrics() {
    const result = [];
    const all = stats.usage.all;
    if (all.members.length && all.memberDecks >= 3)
      result.push(['年度成员', leaders(all.members).slice(0, 2).join('、')]);
    if (stats.dates.length) result.push(['打牌天数', stats.dates.length + ' 天']);
    if (stats.online.length) result.push(['联机对局', stats.online.length + ' 场']);
    if (stats.drills.length) result.push(['对墙打天数', stats.drills.length + ' 天']);
    const debugCount = stats.families.find(([family]) => family === '双人调试')?.[1];
    if (debugCount) result.push(['双人调试', debugCount + ' 场']);
    if (all.deckRanks.length) result.push(['用过的自存卡组', all.deckRanks.length + ' 副']);
    if (stats.saved.length) result.push(['今年留下的卡组', stats.saved.length + ' 副']);
    return result;
  }
  function resetTicket() {
    ticketFormat = 'long';
    portraitGroup = '虹咲';
    portraitIndex = 0;
    endingStyle = 'farewell';
    selectedChapters = new Set([...chapters(), ...stats.clockMemories.map((m) => m.id)]);
    if (hasUsage()) selectedChapters.add('reveal');
    selected = new Set(
      metrics()
        .slice(0, 3)
        .map((m) => m[0])
    );
    showName = true;
    showScores = true;
    showRanks = true;
  }
  resetTicket();
  function fan() {
    const [center, left, right] = stats.usage.all.coverArt;
    return (
      '<div class="artstage fan" aria-hidden="true">' +
      [
        [left, 'l'],
        [right, 'r'],
        [center, 'c'],
      ]
        .map(
          ([src, position]) => '<img class="playcard ' + position + '" alt="" src="' + src + '">'
        )
        .join('') +
      '</div>'
    );
  }
  function htmlText(value) {
    return String(value).replace(
      /[&<>"']/g,
      (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]
    );
  }
  function dateTicket(row) {
    return `<div class="ticket-paper"><header>排位入场券<span>${year}</span></header>
    <div class="dateprint">${row.date.slice(5).replace('-', ' / ')}</div>
    <div class="stub"><strong>${htmlText(row.season || '排位赛')}</strong><i class="barcode" aria-hidden="true"></i></div></div>`;
  }
  function defaultActivityDay(month) {
    const candidates = stats.dates.filter((day) =>
      month
        ? day.startsWith(month)
        : day >= stats.activityPeak.start && day <= stats.activityPeak.end
    );
    return (
      candidates.reduce(
        (best, day) =>
          !best || stats.byDay.get(day).length > stats.byDay.get(best).length ? day : best,
        null
      ) ?? (month ? month + '-01' : null)
    );
  }
  let activityDay = defaultActivityDay();

  function activityCounts(rows) {
    const online = rows.filter((r) => modeFamilies[r.mode] === '联机对局').length;
    return { practice: rows.length - online, online, total: rows.length };
  }
  function activityBreakdown(counts) {
    return '练牌 ' + counts.practice + ' 场，联机 ' + counts.online + ' 场';
  }
  function activityStack(counts, max) {
    return (
      '<span class="activity-stack" style="height:' +
      (max ? (100 * counts.total) / max : 0) +
      '%"><i class="practice-part" style="flex-grow:' +
      counts.practice +
      '"></i><i class="online-part" style="flex-grow:' +
      counts.online +
      '"></i></span>'
    );
  }
  function monthSummary(day) {
    const month = day.slice(0, 7);
    return (
      Number(month.slice(5)) +
      ' 月共 ' +
      stats.logs.filter((r) => r.date.startsWith(month)).length +
      ' 场'
    );
  }
  function activityTrend() {
    const months = Array.from(
      { length: 12 },
      (_, i) => reportEnd.slice(0, 5) + String(i + 1).padStart(2, '0')
    );
    const counts = months.map((m) =>
      activityCounts(stats.logs.filter((r) => r.date.startsWith(m)))
    );
    const max = Math.max(...counts.map((c) => c.total));
    return (
      '<section class="practice-trend" aria-label="每月打牌场数"><header><h2>每月开局</h2><div class="activity-legend"><span>练牌</span><span>联机</span></div></header><div class="month-trend">' +
      months
        .map((month, i) => {
          const c = counts[i],
            future = month > reportEnd.slice(0, 7);
          return (
            '<button type="button" data-activity-month="' +
            month +
            '" aria-pressed="' +
            (month === activityDay.slice(0, 7)) +
            '" aria-label="' +
            (i + 1) +
            ' 月，' +
            (future ? '统计期外' : '共 ' + c.total + ' 场，' + activityBreakdown(c)) +
            '" ' +
            (future ? 'disabled' : '') +
            '><span class="month-plot">' +
            activityStack(c, max) +
            '</span><span>' +
            (i + 1) +
            '</span></button>'
          );
        })
        .join('') +
      '</div><div class="month-foot"><span id="month-total">' +
      monthSummary(activityDay) +
      '</span>' +
      usageTip(
        'mode-key',
        '统计范围',
        '练牌包含对墙打和双人调试。联机包含房间约战、公共桌匹配、娱乐模式和排位，每场只计一次。'
      ) +
      '</div></section>'
    );
  }
  function dayLevel(n) {
    return n === 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 6 ? 3 : 4;
  }
  function activityAtlas() {
    const year = Number(reportEnd.slice(0, 4));
    function half(startMonth) {
      const start = Date.UTC(year, startMonth, 1),
        end = Date.UTC(year, startMonth + 6, 1);
      const offset = (new Date(start).getUTCDay() + 6) % 7,
        monthLabels = [],
        cells = [];
      for (let stamp = start, i = offset; stamp < end; stamp += 86400000, i++) {
        const day = new Date(stamp).toISOString().slice(0, 10),
          col = Math.floor(i / 7) + 1,
          row = (i % 7) + 1;
        if (day.endsWith('-01'))
          monthLabels.push(
            '<span style="grid-column:' + col + '">' + Number(day.slice(5, 7)) + '月</span>'
          );
        const position = 'style="grid-column:' + col + ';grid-row:' + row + '"';
        if (day > reportEnd) {
          cells.push('<i aria-hidden="true" class="future-day" ' + position + '></i>');
          continue;
        }
        const c = activityCounts(stats.byDay.get(day) ?? []);
        cells.push(
          '<button type="button" ' +
            position +
            ' data-activity-day="' +
            day +
            '" tabindex="' +
            (day === activityDay ? 0 : -1) +
            '" aria-pressed="' +
            (day === activityDay) +
            '" aria-label="' +
            dateText(day) +
            '，共 ' +
            c.total +
            ' 场，' +
            activityBreakdown(c) +
            '" class="day-level-' +
            dayLevel(c.total) +
            '"></button>'
        );
      }
      return (
        '<div class="year-half" style="--weeks:' +
        Math.ceil(((end - start) / 86400000 + offset) / 7) +
        '"><div class="half-months" aria-hidden="true">' +
        monthLabels.join('') +
        '</div><div class="weekday-axis" aria-hidden="true"><span>一</span><span>四</span><span>日</span></div><div class="half-days">' +
        cells.join('') +
        '</div></div>'
      );
    }
    return (
      '<header class="atlas-head"><h2>全年足迹</h2><span>' +
      stats.dates.length +
      ' 天 · ' +
      stats.logs.length +
      ' 场</span></header><div class="year-atlas" aria-label="逐日打牌场数">' +
      half(0) +
      half(6) +
      '</div><div class="atlas-key" aria-label="空白为零场，颜色由浅至深为一场、两至三场、四至六场、七场以上"><span>少</span>' +
      [0, 1, 2, 3, 4].map((n) => '<i class="day-level-' + n + '"></i>').join('') +
      '<span>多</span>' +
      (reportEnd.endsWith('12-31') ? '' : '<i class="future-day"></i><span>统计期外</span>') +
      '</div>'
    );
  }
  function activityTimeline() {
    const rows = stats.byDay.get(activityDay) ?? [],
      counts = activityCounts(rows);
    const month = activityDay.slice(0, 7);
    const last = Math.min(
      new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate(),
      month === reportEnd.slice(0, 7) ? Number(reportEnd.slice(8)) : 31
    );
    const options = Array.from({ length: last }, (_, i) => {
      const day = month + '-' + String(i + 1).padStart(2, '0');
      return (
        '<option value="' +
        day +
        '" ' +
        (day === activityDay ? 'selected' : '') +
        '>' +
        Number(month.slice(5)) +
        '月' +
        (i + 1) +
        '日</option>'
      );
    }).join('');
    const heading =
      '<header class="day-head"><select id="activity-date" aria-label="选择当天日期">' +
      options +
      '</select><span><b>共 ' +
      counts.total +
      ' 场</b><small>' +
      activityBreakdown(counts) +
      '</small>' +
      '</span></header>';
    if (!rows.length) return heading + '<p class="time-note">这天没有开局记录。</p>';
    const timed = rows.filter((r) => r.time),
      missing = rows.length - timed.length;
    if (!timed.length) return heading + '<p class="time-note">这天只留下了日期。</p>';
    const hours = Array.from({ length: 24 }, (_, h) =>
      activityCounts(timed.filter((r) => Number(r.time.slice(0, 2)) === h))
    );
    const summary = hours
      .flatMap((c, h) => (c.total ? [h + ' 时，' + activityBreakdown(c)] : []))
      .join('。');
    const groups = ['练牌', '联机']
      .map((label, i) => {
        const times = timed
          .filter((r) => (modeFamilies[r.mode] === '联机对局') === Boolean(i))
          .map((r) => '<time>' + r.time + '</time>');
        return times.length
          ? '<span class="time-group"><b>' +
              label +
              '</b><span>' +
              times.join(' ') +
              '</span></span>'
          : '';
      })
      .join('');
    return (
      heading +
      '<div class="practice-hours" role="img" aria-label="' +
      summary +
      '">' +
      hours.map((c) => activityStack(c, stats.hourMax)).join('') +
      '</div><div class="practice-clock" aria-hidden="true"><span>0 时</span><span>6</span><span>12</span><span>18</span><span>24 时</span></div>' +
      usageTip(
        'opening-times',
        '开局时刻',
        groups + (missing ? '<span>' + missing + ' 场只留下了日期。</span>' : '')
      )
    );
  }
  function bindActivityCalendar() {
    const page = main.querySelector('.practice-story');
    const selectDay = (day) => {
      closeUsageTip();
      activityDay = day;
      page.querySelector('#month-total').textContent = monthSummary(day);
      for (const el of page.querySelectorAll('[data-activity-month]'))
        el.setAttribute('aria-pressed', String(el.dataset.activityMonth === day.slice(0, 7)));
      for (const el of page.querySelectorAll('[data-activity-day]')) {
        const current = el.dataset.activityDay === day;
        el.setAttribute('aria-pressed', String(current));
        el.tabIndex = current ? 0 : -1;
      }
      page.querySelector('#practice-detail').innerHTML = activityTimeline();
      bindUsageTips();
    };
    page.addEventListener('click', (e) => {
      const b = e.target.closest('[data-activity-month],[data-activity-day]');
      if (b) selectDay(b.dataset.activityDay ?? defaultActivityDay(b.dataset.activityMonth));
    });
    page.addEventListener('change', (e) => {
      if (e.target.id !== 'activity-date') return;
      selectDay(e.target.value);
      page.querySelector('#activity-date').focus({ preventScroll: true });
    });
    page.querySelector('.year-atlas').addEventListener('keydown', (e) => {
      const offset = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }[e.key];
      if (!offset || !e.target.dataset.activityDay) return;
      e.preventDefault();
      e.stopPropagation();
      const stamp = Date.parse(e.target.dataset.activityDay) + offset * 86400000;
      const day = new Date(
        Math.min(
          Date.parse(reportEnd),
          Math.max(Date.parse(reportEnd.slice(0, 4) + '-01-01'), stamp)
        )
      )
        .toISOString()
        .slice(0, 10);
      selectDay(day);
      page.querySelector('[data-activity-day="' + day + '"]').focus({ preventScroll: true });
    });
    bindUsageTips();
  }

  function savedDeckList() {
    return `<div class="ranking"><header>我的卡组<span>今年创建且仍保存</span></header><ol>${stats.saved
      .map((deck) => `<li><span>${htmlText(deck.name)}</span></li>`)
      .join('')}</ol></div>`;
  }
  const familyStyles = { 对墙打: 'practice', 双人调试: 'debug', 联机对局: 'online' };
  function modeOverview() {
    const max = stats.families[0][1];
    const bars = stats.families
      .map(
        ([mode, count]) => `<li>
    <div><strong>${mode}</strong><span><b>${count}</b> 场</span></div>
    <div class="mode-track" aria-hidden="true"><i class="family-${familyStyles[mode]}" style="width:${(count / max) * 100}%"></i></div>
  </li>`
      )
      .join('');
    const breakdown = stats.onlineModes
      .map(([mode, count]) => `<li><span>${mode}</span><b>${count}</b></li>`)
      .join('');
    let days = '';
    if (stats.families.length === 1 && stats.families[0][0] === '双人调试') {
      const week = frequencies(stats.dates.map(weekStart))[0][0];
      const daysToShow =
        stats.dates.length <= 7
          ? stats.dates
          : stats.dates.filter((day) => weekStart(day) === week);
      days = `<div class="mode-detail"><h3>${stats.dates.length <= 7 ? '调试日历' : '调试最勤的一周'}</h3><div class="debug-dates">${daysToShow
        .map((day) => `<time datetime="${day}">${day.slice(5).replace('-', '.')}</time>`)
        .join('')}</div></div>`;
    }
    return `<section class="personal-figure mode-overview" aria-label="各模式开局场数">
    <header class="figure-heading"><h2>今年玩过的模式</h2><span>开局场数</span></header>
    <ul class="mode-rows">${bars}</ul>${
      breakdown ? `<div class="mode-detail"><h3>联机玩法</h3><ul>${breakdown}</ul></div>` : ''
    }${days}</section>`;
  }
  function usageSwitcher() {
    const { all, ranked } = stats.usage;
    if (!hasDeckUsage(ranked)) return '';
    if (all.labeled === ranked.labeled) return '<p class="single-scope">排位对局</p>';
    return `<div class="usage-switch" role="group" aria-label="用牌统计范围">${[
      ['all', '全部对局'],
      ['ranked', '只看排位'],
    ]
      .map(
        ([id, label]) =>
          `<button type="button" data-usage-scope="${id}" aria-pressed="${usageScope === id}" aria-controls="usage-decks">${label}</button>`
      )
      .join('')}</div><span class="sr-only" id="usage-status" role="status"></span>`;
  }
  function usageTip(id, label, description) {
    return `<div class="usage-method"><button type="button" aria-describedby="${id}" aria-controls="${id}" aria-expanded="false">
    <span class="info-symbol" aria-hidden="true">i</span>${label}</button>
    <span class="usage-tip" id="${id}" role="tooltip" hidden>${description}</span></div>`;
  }
  function annualLineup(sharing = false) {
    const { playedDecks, cards, deckRanks } = stats.usage.all;
    const decks = playedDecks.length
      ? playedDecks
      : deckRanks.map((deck) => ({
          name: sharing
            ? '自存卡组 ' + (stats.usage.all.deckRanks.findIndex((item) => item.id === deck.id) + 1)
            : deck.name,
          games: deck.count,
        }));
    return {
      decks: topThree(decks, '副'),
      collections: [
        {
          title: '常带成员卡',
          ...topThree(
            cards.filter((card) => card.cardType === 'MEMBER'),
            '张'
          ),
        },
        {
          title: '常带 LIVE 卡',
          ...topThree(
            cards.filter((card) => card.cardType === 'LIVE'),
            '张'
          ),
        },
      ].filter((group) => group.shown.length),
    };
  }
  function lineupDeckList(decks) {
    return (
      '<ol class="lineup-decks">' +
      decks.shown
        .map(({ name, games }) => {
          const rank = decks.shown.findIndex((row) => row.games === games) + 1;
          return `<li><span aria-label="第 ${rank} 名" class="lineup-rank">${rank}</span><b>${htmlText(name)}</b><span>${games} 场</span><i aria-hidden="true" style="--used:${games / decks.shown[0].games};"></i></li>`;
        })
        .join('') +
      '</ol>' +
      (decks.note ? '<small>' + decks.note + '</small>' : '')
    );
  }
  function lineupGallery(collections) {
    const sheetRows = Math.ceil(personalPrints.size / 10);
    return collections
      .map(
        (group) =>
          `<section class="lineup-gallery"><h2>${group.title}</h2><ul>${group.shown
            .map((card) => {
              const x = card.tile % 10,
                y = Math.floor(card.tile / 10);
              const style = card.image
                ? `background-image:url('${card.image}');background-size:cover;background-position:center`
                : `background-image:url('${personalCardSheet}');background-size:1000% ${sheetRows * 100}%;background-position:${(x * 100) / 9}% ${(y * 100) / (sheetRows - 1)}%`;
              return `<li><span aria-hidden="true" class="lineup-print" style="${style}"></span><b>${htmlText(card.name)}</b><small>${cardValue(card)} · ${card.games} 场</small></li>`;
            })
            .join('')}</ul>${group.note ? '<p>' + group.note + '</p>' : ''}</section>`
      )
      .join('');
  }
  function usagePercent(n, total) {
    const value = (n * 100) / total;
    return value > 0 && value < 0.1 ? '＜0.1%' : Number(value.toFixed(1)) + '%';
  }
  function deckClassificationMix(buildRanks) {
    const categories = new Map();
    let unknown = 0;
    let ambiguous = 0;
    for (const [id, count] of buildRanks) {
      const classification = builds[id]?.classification;
      if (classification?.status === 'CLASSIFIED') {
        const bucket = categories.get(classification.id) ?? {
          id: classification.id,
          name: classification.name,
          count: 0,
        };
        bucket.count += count;
        categories.set(classification.id, bucket);
      } else if (classification?.status === 'UNKNOWN') {
        unknown += count;
      } else if (classification?.status === 'AMBIGUOUS') {
        ambiguous += count;
      }
    }
    const sorted = [...categories.values()].sort(
      (a, b) =>
        b.count - a.count || a.name.localeCompare(b.name, 'zh-CN') || a.id.localeCompare(b.id)
    );
    const other = sorted.slice(5).reduce((sum, category) => sum + category.count, 0);
    return [
      ...sorted.slice(0, 5),
      { name: '其他已识别卡组', count: other, color: '#627663' },
      { name: '未识别', count: unknown, color: '#847983' },
      { name: '分类待复核', count: ambiguous, color: '#81634d' },
    ].filter((category) => category.count > 0);
  }
  function deckMixChart() {
    const segments = stats.usage[usageScope].classificationMix;
    if (!segments.length) return '';
    const total = segments.reduce((sum, category) => sum + category.count, 0);
    const ids = [
      ...new Set(
        [...stats.usage.all.classificationMix, ...stats.usage.ranked.classificationMix].flatMap(
          (category) => (category.id ? [category.id] : [])
        )
      ),
    ];
    const colors = [...deckInks, '#bc5978', '#34613e', '#725029', '#4e498e', '#467e91'];
    let previous = 0;
    const stops = [];
    const rows = segments
      .map(({ id, name, count, color }) => {
        const ink = color ?? colors[ids.indexOf(id)];
        const end = previous + count;
        stops.push(`${ink} ${(100 * previous) / total}% ${(100 * end) / total}%`);
        previous = end;
        return `<li style="--mix-ink:${ink}"><i aria-hidden="true"></i><span>${htmlText(name)}</span>
        <span class="deck-mix-value"><b>${usagePercent(count, total)}</b><small>${count} 场</small></span></li>`;
      })
      .join('');
    return `<section class="deck-mix" aria-labelledby="deck-mix-title">
      <header><h2 id="deck-mix-title">卡组分类分布</h2>${usageTip('deck-mix-scope', '统计范围', '按实战使用的主卡组分类，每场只记自己的卡组。占比包含已有牌表但未识别或待复核的对局。')}</header>
      <div class="deck-mix-body">
        <div class="deck-mix-ring" aria-hidden="true" style="--mix-segments:conic-gradient(${stops.join(', ')})"><span><b>${total}</b> 场</span></div>
        <ul aria-label="各类卡组的场数与占比">${rows}</ul>
      </div></section>`;
  }
  function deckUsageChart() {
    const facts = stats.usage[usageScope];
    if (!facts.deckRanks.length) {
      const buildsUsed = facts.builds
        .slice(0, 10)
        .map(([id, count]) => `<li><span>${htmlText(deckLabel(id))}</span><b>${count} 场</b></li>`)
        .join('');
      return `<section class="deck-bars old-builds"><header><h2>打过的构筑</h2></header><ol>${buildsUsed}</ol>
      <p class="chart-empty">这些历史牌表可以认出构筑，暂时无法对应到你列表里的卡组。</p></section>`;
    }
    const highest = Math.max(
      ...Object.values(stats.usage).map((s) =>
        s.deckRanks.length ? (100 * s.deckRanks[0].count) / s.deckTotal : 0
      )
    );
    const limit = Math.ceil(highest / 10) * 10;
    const rows = facts.deckRanks.slice(0, 10);
    const bars = rows
      .map(({ name, count }) => {
        const label = htmlText(name);
        const rate = usagePercent(count, facts.deckTotal);
        return `<li class="${count === rows[0].count ? 'most-used' : ''}" aria-label="${label}，${count} 场，使用率 ${rate}" title="${label} · ${count} 场">
      <span class="deck-bar-label">${label}</span><span class="use-track" aria-hidden="true"><i style="width:${(10000 * count) / (limit * facts.deckTotal)}%"></i></span>
      <span class="use-number">${rate}</span></li>`;
      })
      .join('');
    return `<section class="deck-bars" aria-label="卡组使用率排名"><header><h2>卡组使用率</h2><span>${facts.deckRanks.length > 10 ? '前 10 副' : rows.length + ' 副'}</span></header>
    <ol>${bars}</ol><div class="use-axis" aria-hidden="true"><span>0%</span><span>${limit}%</span></div>
    ${usageTip('deck-tip', `统计自 ${facts.deckTotal} 场对局`, '只统计能确认所用卡组的对局。已删除的卡组也计入总场数，榜单展示仍在列表里的卡组。')}</section>`;
  }
  let openUsageTip = null;
  let tipPinned = false;
  function closeUsageTip() {
    if (!openUsageTip) return;
    highlightDeckTrace(openUsageTip, false);
    openUsageTip.querySelector('[role="tooltip"]').hidden = true;
    openUsageTip.querySelector('button').setAttribute('aria-expanded', 'false');
    openUsageTip = null;
    tipPinned = false;
  }
  function bindUsageTips() {
    for (const wrapper of main.querySelectorAll('.usage-method')) {
      const button = wrapper.querySelector('button');
      const tip = wrapper.querySelector('[role="tooltip"]');
      function show(pin = false) {
        if (openUsageTip !== wrapper) closeUsageTip();
        openUsageTip = wrapper;
        highlightDeckTrace(wrapper, true);
        tipPinned ||= pin;
        tip.hidden = false;
        const bounds = button.closest('.folio-scroll')?.getBoundingClientRect();
        const anchor = button.getBoundingClientRect();
        const above = anchor.top - (bounds?.top ?? 0);
        const below = (bounds?.bottom ?? window.innerHeight) - anchor.bottom;
        tip.classList.toggle('below', above < tip.offsetHeight + 8 && below > above);
        button.setAttribute('aria-expanded', 'true');
      }
      button.onpointerenter = (event) => {
        if (event.pointerType === 'mouse') show();
      };
      wrapper.onpointerleave = () => {
        if (openUsageTip === wrapper && !tipPinned && !button.matches(':focus-visible'))
          closeUsageTip();
      };
      button.onfocus = () => {
        if (button.matches(':focus-visible')) show();
      };
      button.onblur = () => {
        if (openUsageTip === wrapper) closeUsageTip();
      };
      button.onclick = () => {
        if (openUsageTip === wrapper && tipPinned) closeUsageTip();
        else show(true);
      };
    }
  }
  document.addEventListener('pointerdown', (event) => {
    if (openUsageTip && !openUsageTip.contains(event.target)) closeUsageTip();
  });
  function bindUsage() {
    bindUsageTips();
    const group = main.querySelector('.usage-switch');
    if (!group) return;
    const buttons = [...group.querySelectorAll('button')];
    function choose(button) {
      closeUsageTip();
      usageScope = button.dataset.usageScope;
      for (const item of buttons) item.setAttribute('aria-pressed', String(item === button));
      main.querySelector('#usage-decks').innerHTML = deckMixChart() + deckUsageChart();
      bindUsageTips();
      main.querySelector('#usage-status').textContent = button.textContent + '，已更新统计。';
    }
    group.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (button) choose(button);
    });
    group.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      const other = buttons.find((b) => b !== event.target);
      choose(other);
      other.focus();
    });
  }

  function seasonNumber(name) {
    const number = name.match(/^s\s*(\d+)(?=$|[\s:：·\-–—])/i)?.[1];
    return number ? 'S' + number : null;
  }
  function awardStrip() {
    if (!stats.earned.length) return '';
    return `<ul class="earned-badges" aria-label="已获得的赛季徽章">${stats.earned
      .map(
        (badge) =>
          `<li title="${htmlText(badge.season)}" aria-label="${htmlText(badge.season)} 赛季徽章"><span class="badge-frame" aria-hidden="true">
        ${badge.image ? `<img src="${htmlText(badge.image)}" alt="">` : '✦'}</span><span>${htmlText(seasonNumber(badge.season) ?? badge.season)}</span></li>`
      )
      .join('')}</ul>`;
  }
  function seasonResult(season) {
    const standing = season.standing;
    if (!standing) return '<span class="season-result-note">暂无名次</span>';
    const { closedDay, rank } = standing;
    const day = dateText(closedDay ?? reportEnd).replaceAll(' ', '');
    return `<span class="season-rank">第 <strong>${rank}</strong> 名</span>
      <span class="season-result-note">${closedDay ? day + '结算' : '截至' + day}</span>`;
  }
  function annualRankNote() {
    if (!stats.annualRankPercent) return '';
    return `<div class="rank-comparison">${usageTip(
      'annual-rank-tip',
      `<span>全年排位表现超过了 <b>${stats.annualRankPercent}%</b> 的上榜玩家</span>`,
      '只看上过榜的赛季，比较每个人在榜上的平均位置。'
    )}</div>`;
  }
  function scoreTrend(season) {
    const rows = season.rows;
    const values = rows.flatMap((row) => [row.before, row.after]).filter(Number.isFinite);
    const floor = Math.floor(Math.min(...values) / 10) * 10;
    const ceiling = Math.max(floor + 10, Math.ceil(Math.max(...values) / 10) * 10);
    const x = (i) => 34 + (260 * i) / rows.length;
    const y = (value) => 78 - ((value - floor) * 66) / (ceiling - floor);
    const first = rows[0].before;
    const last = rows.at(-1).after;
    let trace = '',
      marks = '';
    function mark(i, value) {
      marks += `<circle cx="${x(i)}" cy="${y(value)}" r="2"/>`;
    }
    rows.forEach(({ before, after }, i) => {
      const hasBefore = Number.isFinite(before),
        hasAfter = Number.isFinite(after);
      if (hasBefore && hasAfter) {
        if (i === 0 || rows[i - 1].after !== before || !Number.isFinite(rows[i - 1].before))
          trace += `M${x(i)} ${y(before)} `;
        trace += `L${x(i + 1)} ${y(after)} `;
      } else if (hasBefore) mark(i, before);
      if (hasAfter && (!hasBefore || i === rows.length - 1)) mark(i + 1, after);
    });
    if (Number.isFinite(first) && Number.isFinite(rows[0].after)) mark(0, first);
    const initial = Number.isFinite(first) ? seasonScore.format(first) : '—';
    const list = rows.map((row, i) => `第 ${i + 1} 场 ${row.after ?? '缺记录'}`).join('，');
    const graph = `<svg class="score-line" viewBox="0 0 300 87" role="img" aria-label="${htmlText(season.id)}，首场前 ${initial}，${list}">
    <text x="0" y="15">${ceiling}</text><text x="0" y="81">${floor}</text>
    <path class="score-grid" d="M34 12H296 M34 45H296 M34 78H296"/><path class="score-trace" d="${trace}" vector-effect="non-scaling-stroke"/>${marks}</svg>`;
    return `<section class="season-breakdown" aria-label="${htmlText(season.id)} 逐场积分">
    <div class="score-head"><h3>${htmlText(season.label)} · 积分走势</h3><span>${initial} → <b>${seasonScore.format(last)}</b></span></div>${graph}
    <div class="score-axis"><span>第一场前</span><span>第 ${rows.length} 场后</span></div></section>`;
  }
  function opponentName(player) {
    if (!hideOpponentNames) return player.name;
    const index = stats.opponents.ranked.findIndex((other) => other.id === player.id);
    return '对手 ' + (index + 1);
  }
  function opponentPrivacyToggle() {
    return `<label class="privacy-toggle"><input type="checkbox" role="switch" id="hide-opponents" ${hideOpponentNames ? 'checked' : ''}><span>隐藏对手昵称</span></label>`;
  }
  function scoreNotes(player) {
    const unknown = player.count - player.wins - player.losses - player.draws;
    if (unknown === player.count) return '暂无明确赛果';
    return [player.draws && player.draws + ' 场平局', unknown && unknown + ' 场无明确赛果']
      .filter(Boolean)
      .join(' · ');
  }
  function opponentScore(player, other = '对方') {
    if (!player.wins && !player.losses && !player.draws) return '与' + other + '的交手暂无明确赛果';
    return ['你 ' + player.wins + ' : ' + player.losses + ' ' + other, scoreNotes(player)]
      .filter(Boolean)
      .join(' · ');
  }
  function opponentPanel() {
    const { ranked, streak } = stats.opponents;
    const first = ranked[0];
    const tiedFirst = ranked[1]?.count === first.count;
    const known = first.wins + first.losses + first.draws > 0;
    const peer = htmlText(opponentName(first));
    const notes = scoreNotes(first);
    const sameRun = streak?.id === first.id;
    const date = streak && datePeriod(streak.start, streak.end);
    const run =
      streak &&
      `${date}，${sameRun ? '你们' : '你和' + htmlText(opponentName(streak))}连打了 ${streak.count} 场`;
    const captions = [
      tiedFirst && '并列第一',
      !(sameRun && streak.count === first.count) && `全年交手 ${first.count} 场`,
      notes,
    ].filter(Boolean);
    const top = ranked.slice(0, 3);
    const rows = top
      .slice(1)
      .map((player) => {
        const place = ranked.findIndex((other) => other.count === player.count) + 1;
        const tied = ranked[place]?.count === player.count;
        return `<li><span class="opponent-place">${tied ? '并列 ' : ''}${place}</span>
          <strong>${htmlText(opponentName(player))}</strong><span>${player.count} 场</span>
          ${place === 1 ? '<small>' + htmlText(opponentScore(player)) + '</small>' : ''}</li>`;
      })
      .join('');
    const cutoff = top.at(-1).count;
    const others = ranked.slice(3).filter((p) => p.count === cutoff).length;
    return `<section class="opponent-panel">
      <figure class="duel"><div class="duel-hand" role="img" aria-label="交手最多的对手，${peer}。${htmlText(opponentScore(first))}">
        <div class="duel-card"><span>你</span><b>${known ? first.wins + '<small>胜</small>' : '—'}</b></div>
        <div class="duel-card"><span>${peer}</span><b>${known ? first.losses + '<small>胜</small>' : '—'}</b></div>
      </div><figcaption>${captions.length ? '<span>' + captions.join(' · ') + '</span>' : ''}
        ${run ? '<p>' + run + '</p>' : ''}</figcaption></figure>
      ${
        rows
          ? `<div class="opponent-field"><ol role="list" aria-label="其他常遇的对手">${rows}</ol>
        ${others ? `<small>另有 ${others} 位同为 ${cutoff} 场</small>` : ''}</div>`
          : ''
      }</section>`;
  }
  function opponentStory() {
    return {
      theme: 'paper opponents-story',
      title: '常遇的对手',
      controls: opponentPrivacyToggle(),
      visual: opponentPanel(),
    };
  }
  const compactCover = window.matchMedia('(max-width: 719px)');
  function showSeasonCover() {
    const frame = main.querySelector('.season-art');
    if (!frame) return;
    const { cover } = stats.seasons[seasonIndex];
    const asset = compactCover.matches ? cover?.compact : cover?.wide;
    frame.replaceChildren();
    if (cover?.mode !== 'CUSTOM' || !asset) return;
    const img = new Image();
    img.alt = '';
    img.style.objectPosition = `${asset.focus.x * 100}% ${asset.focus.y * 100}%`;
    frame.dataset.mask = cover.maskLevel;
    img.onload = () => img.classList.add('ready');
    img.src = asset.url;
    frame.append(img);
  }
  compactCover.addEventListener('change', showSeasonCover);
  const seasonScore = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 });
  function finalSeasonScore(season) {
    const score = season.rows.at(-1).after;
    return Number.isFinite(score) ? score : null;
  }
  function seasonAxis(floor, ceiling, metric) {
    const labels = [ceiling, (floor + ceiling) / 2, floor]
      .map((value) => `<span>${seasonScore.format(value)}</span>`)
      .join('');
    return `<div class="season-y-axis season-${metric}-axis" aria-hidden="true">${labels}</div>`;
  }
  function rankedSeasons() {
    const scores = stats.seasons.map(finalSeasonScore);
    const known = scores.filter(Number.isFinite);
    const floor = known.length ? Math.floor(Math.min(...known) / 10) * 10 : null;
    const ceiling =
      floor === null ? 0 : floor + 20 * Math.max(1, Math.ceil((Math.max(...known) - floor) / 20));
    const largest = Math.max(...stats.seasons.map((season) => season.rows.length));
    const step = [1, 5, 10, 25, 50, 100].find((n) => 10 * n >= largest) ?? 100;
    const countMax = Math.ceil(largest / (2 * step)) * 2 * step;
    const choices = stats.seasons
      .map((season, index) => {
        const count = season.rows.length,
          score = scores[index];
        const summary = `${season.id}，${count} 场，${score === null ? '暂无积分' : seasonScore.format(score) + ' 分'}`;
        const dot =
          score === null
            ? ''
            : `<span class="season-dot" style="bottom:${(100 * (score - floor)) / (ceiling - floor)}%"></span>`;
        return `<button type="button" data-season="${index}" aria-pressed="${index === seasonIndex}" aria-label="${htmlText(summary)}">
          <span class="season-column" aria-hidden="true">
            <span class="season-bar" style="height:${(100 * count) / countMax}%"></span>${dot}
          </span><span class="season-id">${htmlText(season.label)}</span>
        </button>`;
      })
      .join('');
    return `<section class="personal-figure season-figure${stats.bestScoreSeason ? ' has-breakdown' : ''}" aria-label="排位赛季">
    <div class="season-overview">
    <header class="season-banner ranked-banner"><div class="season-art" aria-hidden="true"></div>
      <div class="season-banner-copy"><h2><span class="ranked-season-label"></span> 赛季表现</h2><p class="banner-season"></p></div>
      <div id="season-result" aria-live="polite"></div>
    </header>
    <div class="season-chart-key"><span class="season-key-count">打了 <b data-season-value="count"></b></span>
      ${known.length ? '<span class="season-key-score">积分 <b data-season-value="score"></b></span>' : ''}
    </div>
    <div class="season-trends-scroll"><div class="season-trends${known.length ? ' has-score' : ''}" style="--season-count:${scores.length}">
      ${seasonAxis(0, countMax, 'count')}
      <div class="season-choices season-chart-axis" role="group" aria-label="切换赛季">${choices}</div>
      ${known.length ? seasonAxis(floor, ceiling, 'score') : ''}
    </div></div></div>
    ${stats.bestScoreSeason ? scoreTrend(stats.bestScoreSeason) : ''}</section>`;
  }
  function updateRankedSummary(season) {
    main.querySelector('[data-season-value="count"]').textContent = season.rows.length + ' 场';
    const score = finalSeasonScore(season);
    const scoreValue = main.querySelector('[data-season-value="score"]');
    if (scoreValue)
      scoreValue.textContent = score === null ? '暂无' : seasonScore.format(score) + ' 分';
    main.querySelector('#season-result').innerHTML = seasonResult(season);
  }
  function deckLabel(id) {
    return builds[id]?.label ?? '缺牌表';
  }
  function seasonDeckKeys(seasons) {
    const palette = ['#146b68', '#993a60', '#504d9d', '#aa651d', '#3665a4', '#7a7330', '#87517a'];
    const ids = new Set(seasons.flatMap((season) => season.decks.map(([id]) => id)));
    ids.delete('unknown');
    const keys = new Map([['unknown', { label: '缺牌表', ink: 'var(--missing-deck-ink)' }]]);
    const byName = new Map();
    let index = 0;
    for (const id of ids) {
      const label = deckLabel(id);
      const ink = palette[index] ?? `hsl(${(index * 137.5) % 360} 45% 38%)`;
      index++;
      keys.set(id, { label, ink });
      if (!byName.has(label)) byName.set(label, []);
      byName.get(label).push(id);
    }
    for (const variants of byName.values()) {
      if (variants.length > 1)
        variants.forEach((id, i) => {
          keys.get(id).variant = '牌表 ' + (i + 1);
        });
    }
    return keys;
  }
  function deckLegend(season) {
    return `<ul class="deck-legend" aria-label="${htmlText(season.label)} 各卡组场数">${season.decks
      .map(([id, count]) => {
        const { label, variant, ink } = stats.seasonDeckKeys.get(id);
        return `<li><i aria-hidden="true" style="--deck-ink:${ink}"></i>
          <span>${htmlText(label)}${variant ? ' <small>' + variant + '</small>' : ''}</span><b>${count} 场</b></li>`;
      })
      .join('')}</ul>`;
  }
  function seasonalDecks() {
    const rows = stats.seasons
      .map((season, index) => {
        const segments = season.decks
          .map(
            ([id, count]) =>
              `<i style="--deck-ink:${stats.seasonDeckKeys.get(id).ink};flex-grow:${count}"></i>`
          )
          .join('');
        return `<button type="button" data-season="${index}" aria-label="${htmlText(season.id)}，${season.rows.length} 场" aria-pressed="${index === seasonIndex}" aria-controls="season-detail">
          <span class="season-id">${htmlText(season.label)}</span><span class="deck-stack" aria-hidden="true">${segments}</span>
          <span class="deck-season-count">${season.rows.length} 场</span></button>`;
      })
      .join('');
    return `<section class="personal-figure deck-seasons" aria-label="各赛季的实战主卡组分布">
      <div><h2>各赛季用牌占比</h2><div class="deck-season-scroll"><div class="season-choices" role="group" aria-label="切换赛季">${rows}</div></div></div>
      <section id="season-detail" aria-live="polite"><header class="season-banner"><div class="season-art" aria-hidden="true"></div>
        <div class="season-banner-copy"><p>本季用牌</p><h2 class="banner-season"></h2></div></header>
        <div class="deck-season-list">${deckLegend(stats.seasons[seasonIndex])}</div></section></section>`;
  }
  function bindSeasons(id) {
    const buttons = [...main.querySelectorAll('[data-season]')];
    function applySeasonTheme() {
      const season = stats.seasons[seasonIndex];
      main.querySelector('.page').dataset.seasonTone =
        seasonTones[season.label] ?? ['amber', 'violet', 'jade'][seasonIndex % 3];
      const banner = main.querySelector('.banner-season');
      banner.textContent = season.id;
      banner.title = season.id;
      showSeasonCover();
      if (id === 'ranked') {
        main.querySelector('.ranked-season-label').textContent = season.label;
        if (season.id.trim().toUpperCase() === season.label) banner.textContent = '';
        updateRankedSummary(season);
      }
    }
    applySeasonTheme();
    function select(index) {
      if (index === seasonIndex) return;
      closeUsageTip();
      seasonIndex = index;
      applySeasonTheme();
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
      if (id === 'season-decks')
        main.querySelector('.deck-season-list').innerHTML = deckLegend(stats.seasons[index]);
    }
    buttons.forEach((button, index) => {
      button.onclick = () => select(index);
      button.onkeydown = (event) => {
        const delta = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
        if (!delta) return;
        event.preventDefault();
        const next = (index + delta + buttons.length) % buttons.length;
        select(next);
        buttons[next].focus();
      };
    });
  }

  function portraitDialog() {
    return `<dialog id="portrait-dialog" aria-labelledby="portrait-title">
      <header><h2 id="portrait-title">换人物</h2>
      <form method="dialog"><button type="submit" aria-label="关闭人物选择" autofocus>✕</button></form></header>
      <input class="portrait-search" type="search" aria-label="搜索人物" placeholder="搜索人物名字" />
      <div class="portrait-groups" role="group" aria-label="按团体浏览">
      ${['', ...Object.keys(ticketPortraits)].map((group) => `<button type="button" data-group="${htmlText(group)}">${htmlText(group || '全部')}</button>`).join('')}</div>
      <div class="portrait-gallery" role="group" aria-label="票面人物"></div></dialog>`;
  }

  function bindPortraitDialog() {
    const dialog = main.querySelector('#portrait-dialog');
    const trigger = main.querySelector('#choose-portrait');
    const search = dialog.querySelector('.portrait-search');
    const groups = dialog.querySelector('.portrait-groups');
    const gallery = dialog.querySelector('.portrait-gallery');
    let filter;
    function showChoices() {
      const term = search.value.trim().toLocaleLowerCase();
      for (const chip of groups.children)
        chip.setAttribute('aria-pressed', String(chip.dataset.group === filter));
      const cards = [];
      for (const [group, members] of Object.entries(ticketPortraits)) {
        if (filter && filter !== group) continue;
        members.forEach(([name, source], index) => {
          if (term && !name.toLocaleLowerCase().includes(term)) return;
          const selected = group === portraitGroup && index === portraitIndex;
          cards.push(`<button type="button" data-group="${htmlText(group)}" data-index="${index}"
            aria-label="${htmlText(name)}" aria-pressed="${selected}">
            <span><img alt="" src="${source}" loading="lazy"></span>${htmlText(name)}</button>`);
        });
      }
      gallery.innerHTML = cards.join('') || '<p role="status">没有找到这个人物</p>';
      gallery.scrollTop = 0;
    }
    trigger.onclick = () => {
      filter = portraitGroup;
      search.value = '';
      showChoices();
      dialog.showModal();
    };
    groups.onclick = (event) => {
      const chip = event.target.closest('[data-group]');
      if (!chip) return;
      filter = chip.dataset.group;
      search.value = '';
      showChoices();
    };
    search.oninput = () => {
      filter = '';
      showChoices();
    };
    gallery.onclick = (event) => {
      const card = event.target.closest('button[data-index]');
      if (!card) return;
      portraitGroup = card.dataset.group;
      portraitIndex = Number(card.dataset.index);
      const [, source] = ticketPortraits[portraitGroup][portraitIndex];
      const previous = posterImages.get(source);
      if (previous?.complete && !previous.naturalWidth) posterImages.delete(source);
      updateTicket();
      dialog.close();
      trigger.focus({ preventScroll: true });
    };
  }

  function ticketPage() {
    const long = ticketFormat === 'long';
    const items = long
      ? [
          ...new Map(
            posterSections()
              .slice(1)
              .map((s) => [
                s.setting ?? s.id,
                s.setting === 'reveal' || s.id === 'reveal' ? '年度用牌' : s.label,
              ])
          ),
        ]
      : metrics().map(([label]) => [label, label]);
    const choices = long ? selectedChapters : selected;
    return `<article class="page ticket ticket-${ticketFormat}">
    <header class="ticket-heading"><h1 tabindex="-1">终场留念</h1>
    <fieldset class="ticket-formats"><legend class="sr-only">图片样式</legend>
    ${[
      ['long', '年度长图'],
      ['short', '简版票根'],
    ]
      .map(
        ([value, label]) =>
          `<label><input type="radio" name="ticket-format" value="${value}" ${value === ticketFormat ? 'checked' : ''}>${label}</label>`
      )
      .join('')}</fieldset></header>
    <div class="ticket-preview" role="region" tabindex="0" aria-label="${long ? '年度长图预览，可上下滚动' : '简版票根预览'}">
      <div class="canvas-wrap">${
        long
          ? ''
          : `<div class="portrait-tools"><span role="status" id="portrait-error" hidden>人物图暂未载入</span>
        <button type="button" id="choose-portrait" aria-haspopup="dialog" aria-controls="portrait-dialog">
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="10" cy="8" r="3.4"/><path d="M3 20v-2a7 7 0 0 1 11-5.7m2-5.3h5m-2-2 2 2-2 2m2 7h-5m2-2-2 2 2 2"/></svg>换人物</button></div>`
      }<canvas id="ticket" width="840" height="860" role="img" aria-label="分享图预览"></canvas></div>
    </div>
    <footer class="page-foot ticket-actions"><button type="button" class="edit-ticket" aria-haspopup="dialog" aria-controls="ticket-settings">调整内容</button>
      <div class="step-nav"><button type="button" class="back" id="back">上一页</button><button type="button" class="next" id="next" aria-label="保存${long ? '长图' : '票根'} PNG">保存${long ? '长图' : '票根'} <span aria-hidden="true">↓</span></button></div>
    </footer>
    ${long ? '' : portraitDialog()}
    <dialog id="ticket-settings" aria-labelledby="ticket-settings-title">
    <header><h2 id="ticket-settings-title">调整内容</h2><form method="dialog"><button class="settings-done">完成</button></form></header>
    ${
      items.length
        ? `<fieldset class="choices"><legend>${long ? '印在长图上' : '票面内容 · 最多选三项'}</legend><div class="chips">
      ${items.map(([id, label]) => `<label><input type="checkbox" value="${id}" ${choices.has(id) ? 'checked' : ''}>${label}</label>`).join('')}</div></fieldset>`
        : ''
    }
    ${
      long
        ? `<fieldset class="ending-options"><legend>纪念落款</legend>
      ${Object.entries(endingLabels)
        .map(
          ([value, label]) =>
            `<label><input type="radio" name="ending" value="${value}" ${endingStyle === value ? 'checked' : ''}>${label}</label>`
        )
        .join('')}
    </fieldset>`
        : ''
    }
    <fieldset class="share-options"><legend>分享时显示</legend>
      <label class="name-opt"><input id="name" type="checkbox"> 我的昵称「${htmlText(name)}」</label>
      ${long && stats.seasons.some((s) => s.rows.some((r) => Number.isFinite(r.before) || Number.isFinite(r.after))) ? '<label class="name-opt ranked-option"><input type="checkbox" id="share-scores"> 排位积分与曲线</label>' : ''}
      ${long && (stats.annualRankPercent || stats.seasons.some((s) => s.standing)) ? '<label class="name-opt ranked-option"><input type="checkbox" id="share-ranks"> 年度排位表现与名次</label>' : ''}
    </fieldset>
    ${long && items.some(([id]) => id === 'opponents') ? opponentPrivacyToggle() : ''}
    </dialog></article>`;
  }
  function clockAction(row) {
    return row.mode === '双人调试'
      ? '打开了<b>双人调试</b>'
      : '开了一局<b>' + htmlText(row.variant || row.mode) + '</b>';
  }
  function clockFace({ id, row }) {
    const [hour, minute] = row.time.split(':');
    const sky =
      id === 'morning'
        ? `<g fill="none" stroke="#dcab6f" stroke-width="2" stroke-linecap="round">
         <path d="M120 8V3m15 9 3-5m7 17 6-3m-48-8-3-5m-6 18-5-2"/>
       </g><circle cx="120" cy="35" r="18" fill="#e6aa65"/>`
        : `<path d="M131 13a19 19 0 1 0 11 28 19 19 0 0 1-11-28Z" fill="#f1d5a3"/>
       <g fill="#cfbfd4"><circle cx="51" cy="24" r="1.6"/><circle cx="77" cy="12" r="2"/><circle cx="154" cy="13" r="1.5"/></g>`;
    return `<svg class="clock-landscape clock-landscape-${id}" viewBox="0 0 176 76" aria-hidden="true" focusable="false">
      ${sky}
      <path class="far-hill" d="M5 63C39 59 66 32 90 38S136 61 171 52Q138 74 91 62Q54 52 5 63Z"/>
      <path class="near-hill" d="M2 66C43 70 77 50 110 51S151 61 174 59C143 72 131 67 110 65S42 77 2 66Z"/>
      <path class="grass" d="M38 65Q35 53 29 49m10 16q0-13 8-22m-5 21q6-9 12-10" fill="none" stroke-width="1.7" stroke-linecap="round"/>
    </svg>
    <time datetime="${row.date}T${row.time}:00+08:00">${hour}<span>:</span>${minute}</time>`;
  }
  function story(id) {
    switch (id) {
      case 'envelope':
        return {
          page: `<article class="page paper envelope-page">
        <div class="folio-scroll letter-stage">
          <h1 class="sr-only" tabindex="-1">给${htmlText(name)}的 ${year} 年度来信</h1>
          <label class="envelope" for="next" aria-hidden="true">
            <span class="letter-insert">我的打牌日历</span><span class="letter-pocket"></span>
            <span class="letter-flap"></span><span class="letter-seal">✿</span>
            <span class="letter-address">${htmlText(name)} <small>亲启</small></span><span class="letter-sender">Loveca · ${year}</span>
          </label>
        </div>
        <footer class="page-foot"><span class="step-count" id="letter-sound-hint"></span>
          <button id="next" class="next" type="button" aria-label="拆开来信">拆开来信 <span aria-hidden="true">→</span></button>
        </footer></article>`,
        };
      case 'cover':
        return {
          theme: 'cover',
          eyebrow: year + (year === '2026' ? ' · Loveca 上线第一年' : ' · Loveca'),
          title: '我的打牌日历',
          visual: fan(),
        };
      case 'first': {
        const days = stats.dates.length;
        return {
          theme: 'paper overview',
          eyebrow: '你的打牌日历',
          title: '这一年，<br>有 ' + days + ' 天在打牌。',
          lead:
            dateText(stats.logs[0].date) + '，你今年的第一场是<b>' + stats.logs[0].mode + '</b>。',
          visual: modeOverview(),
        };
      }
      case 'practice': {
        const { start, end, count } = stats.activityPeak;
        return {
          theme: 'practice practice-story',
          eyebrow: '你的打牌足迹',
          title:
            '<span class="practice-date">' +
            datePeriod(start, end) +
            '，</span>' +
            (count === 1 ? '你坐上了牌桌。' : '你打了 ' + count + ' 场。'),
          lead: stats.dates.length > 1 ? '这是你今年打牌最密集的一段时间。' : '',
          controls: activityTrend(),
          visual:
            '<section class="practice-calendar" aria-label="打牌日历">' +
            activityAtlas() +
            '<section id="practice-detail" class="practice-detail">' +
            activityTimeline() +
            '</section></section>',
        };
      }
      case 'ranked': {
        const first = stats.ranked[0];
        const date = dateText(first.date).replaceAll(' ', '');
        const usageLink = hasDeckUsage(stats.usage.ranked)
          ? '<button type="button" class="rank-usage-link" id="rank-usage-link">排位卡组 <span aria-hidden="true">→</span></button>'
          : '';
        if (stats.hasRankDetail)
          return {
            theme: 'paper ranked-story ranked-overview',
            title: '我的排位赛',
            controls: annualRankNote(),
            visual:
              rankedSeasons() +
              `<footer class="rank-context">
              ${awardStrip()}
              <div class="rank-context-info"><span>首次排位 <time datetime="${first.date}">${date}</time></span>${usageLink}</div>
            </footer>`,
          };
        return {
          theme: 'paper ranked-story',
          eyebrow: '你的排位赛',
          title: date + '，<br>你打了第一场排位。',
          lead: '今年打了 <b>' + stats.ranked.length + ' 场排位</b>。',
          controls: annualRankNote() + awardStrip() + usageLink,
          visual: dateTicket(first),
        };
      }
      case 'opponents':
        return opponentStory();
      case 'season-decks': {
        const first = stats.seasons.find((s) => s.decks.some(([id]) => id !== 'unknown'));
        const last = stats.seasons.findLast((s) => s.decks.some(([id]) => id !== 'unknown'));
        const favorites = (s) => leaders(s.decks.filter(([id]) => id !== 'unknown'));
        const from = favorites(first),
          to = favorites(last);
        const complete = [first, last].every((s) => s.decks.every(([id]) => id !== 'unknown'));
        const changed =
          complete &&
          from.length === 1 &&
          to.length === 1 &&
          deckLabel(from[0]) !== deckLabel(to[0]);
        return {
          theme: 'binder deck-story',
          title: '我的排位卡组',
          lead: changed
            ? htmlText(first.label) +
              ' 最常用<b>' +
              htmlText(deckLabel(from[0])) +
              '</b>，到了 ' +
              htmlText(last.label) +
              '，换成了<b>' +
              htmlText(deckLabel(to[0])) +
              '</b>。'
            : '',
          visual: seasonalDecks(),
        };
      }
      case 'clock': {
        const moments = stats.clockMemories;
        if (moments.length > 1) {
          return {
            theme: 'paper clock-pair',
            title: '凌晨和清晨，你都打过牌。',
            visual:
              '<div class="clock-panels">' +
              moments
                .map(
                  (m) =>
                    `<figure class="night-print clock-${m.id}"><figcaption>
               ${htmlText(dateText(m.row.date).replaceAll(' ', ''))} · ${m.when}</figcaption>
               ${clockFace(m)}<p>${clockAction(m.row)}</p>
               ${m.dayCount > 1 ? '<small>全年有 ' + m.dayCount + ' 天在' + m.when + '开局</small>' : ''}</figure>`
                )
                .join('') +
              '</div>',
          };
        }
        const [moment] = moments;
        const { row, practice, when, label, dayCount } = moment;
        const morning = moment.id === 'morning';
        return {
          theme: morning ? 'paper morning' : 'night',
          eyebrow: label,
          title:
            '那天' +
            when +
            '，<br>' +
            (morning ? '你来' : '你还在') +
            (practice ? '练牌' : '打牌') +
            (morning ? '了。' : '。'),
          lead: dateText(row.date) + '，你' + clockAction(row) + '。',
          visual: `<figure class="night-print">${clockFace(moment)}
          ${dayCount > 1 ? '<figcaption>今年有 ' + dayCount + ' 天，你在' + when + '开过局。</figcaption>' : ''}</figure>`,
        };
      }
      case 'favorites': {
        const { decks, collections } = annualLineup();
        return {
          theme: 'paper lineup-story',
          eyebrow: '我的年度用牌',
          title: decks.shown.length ? '最常用的卡组' : '最常带的牌',
          controls:
            (decks.shown.length ? lineupDeckList(decks) : '') +
            usageTip(
              'lineup-tip',
              '统计范围',
              stats.usage.all.playedDecks.length
                ? '合计全年能确认本人牌表的练牌和联机对局。相同主卡组归为一副，同一张牌每场计一次。' +
                    cardUsageExclusionNote
                : '这些对局保留了自存卡组来源。按卡组在列表里的身份累计，分享时用列表序号代替自定义名称。'
            ),
          visual: lineupGallery(collections),
        };
      }
      case 'reveal':
        return {
          theme: 'reveal usage-story',
          eyebrow: '你的年度用牌',
          title: '我的常用卡组',
          controls: usageSwitcher(),
          visual: '<div id="usage-decks">' + deckMixChart() + deckUsageChart() + '</div>',
        };
      case 'binder':
        return {
          theme: 'binder',
          eyebrow: '今年留下的卡组',
          title: '留下了 ' + stats.saved.length + ' 副牌。',
          lead: '这些是你今年创建、至今仍在账号里保存的卡组。',
          visual: savedDeckList(),
        };
      case 'memories':
        return {
          theme: 'paper memory-story',
          title: '年度手记',
          visual: memoryList(),
        };
      case 'ticket':
        return { page: ticketPage() };
      case 'community':
        return {
          theme: 'community',
          eyebrow: year + ' 全站回顾' + (demo ? ' · 示例数据' : ''),
          title: '大家都在几点开局？',
          lead: '双人对局含房间约战、公共桌匹配、娱乐模式和排位。',
          visual:
            communityHours() +
            communityDeckRanking() +
            communityCardUsage() +
            communityCardPartners() +
            communityChart() +
            communityActivity(),
        };
    }
  }
  // Keep every group's row in the same place as the reader moves between months.
  const annualLiveCount = months.reduce((total, month) => total + month.total, 0);
  const annualGroups = [...groupMonths.keys()]
    .map((group, index) => ({
      group,
      name: group ?? '其他',
      index,
      count: months.reduce((total, { counts }) => total + counts[index], 0),
    }))
    .sort((a, b) => Number(a.group === null) - Number(b.group === null) || b.count - a.count);

  function annualRateLabel(count) {
    if (!count) return '未出现';
    return heatLevels.filter((level) => (count * 100) / annualLiveCount >= level.min).at(-1).label;
  }

  function annualRate(count) {
    const percent = (100 * count) / annualLiveCount;
    if (percent > 0 && percent < 1) return '＜1%';
    return Math.round(percent) + '%';
  }

  const heatLevels = [
    { min: 0, label: '较少见' },
    { min: 10, label: '有时可见' },
    { min: 25, label: '常见' },
    { min: 40, label: '很常见' },
    { min: 50, label: '十分常见' },
  ];

  function monthCell(index, group) {
    const record = months[index];
    if (!record || !record.total) {
      const status = record ? '无样本' : '未纳入统计';
      return `<td data-period="${index}" class="heat-cell ${record ? 'missing' : 'pending'}" title="${index + 1} 月 · ${status}"><span aria-hidden="true">${record ? '—' : '·'}</span><span class="sr-only">${status}</span></td>`;
    }
    const count = record.counts[group.index];
    const percent = (100 * count) / record.total;
    const band = count ? heatLevels.filter((level) => percent >= level.min).length : 0;
    const label = band ? heatLevels[band - 1].label : '未出现';
    return `<td data-period="${index}" class="heat-cell tone-${band}" title="${index + 1} 月 · ${htmlText(group.name)} · ${label}"><span class="sr-only">${label}</span></td>`;
  }

  function peakLabel(counts) {
    const peak = Math.max(...counts);
    if (!peak) return '暂无记录';
    if (counts.every((count) => count === peak)) return '各时段相同';
    const peaks = counts.flatMap((count, hour) => (count === peak ? [hour] : []));
    return peaks.length === 1 ? peaks[0] + ' 时最多' : '多个时段并列';
  }

  function hourText(hour) {
    const clock = (h) => String(h).padStart(2, '0') + ':00';
    return `${clock(hour)}–${clock(hour + 1)}　对墙打 ${activity.hours.practice[hour]} 场 · 双人对局 ${activity.hours.human[hour]} 场`;
  }

  const hourHint = '选择时段查看开局场数';
  function communityHours() {
    const { practice, human } = activity.hours;
    const max = Math.max(...practice, ...human);
    if (!max) return '<p class="hour-empty">统计期内暂无开局记录。</p>';

    // Plot each hourly count at the middle of its interval on one shared count scale.
    const limit = max * 1.08;
    const magnitude = 10 ** Math.floor(Math.log10(max));
    const step = Math.max(
      1,
      magnitude * (max < 2 * magnitude ? 0.5 : max >= 5 * magnitude ? 2 : 1)
    );
    const ticks = [];
    for (let n = 0; n <= limit; n += step) {
      ticks.push(
        `<div class="hour-guide" style="bottom:${(100 * n) / limit}%"><span>${n}</span></div>`
      );
    }
    const points = (counts) =>
      counts.map((count, h) => `${h + 0.5},${100 - (100 * count) / limit}`).join(' ');
    const columns = practice.map(
      (count, h) => `<button type="button" class="hour-column" data-hour="${h}"
    style="--practice-y:${(100 * count) / limit}%;--human-y:${(100 * human[h]) / limit}%" tabindex="${h === 0 ? 0 : -1}" aria-label="${hourText(h)}">
    <i class="practice-point" aria-hidden="true"></i><i class="human-point" aria-hidden="true"></i></button>`
    );
    return `<figure class="hour-figure" aria-label="对墙打和双人对局的全天开局分布">
    <div class="hour-labels"><div><b>对墙打</b><small>${peakLabel(practice)}</small></div>
      <div><b>双人对局</b><small>${peakLabel(human)}</small></div></div>
    <div class="hour-unit">开局场数</div>
    <div class="hour-plot">
      <div class="hour-lines">
        ${ticks.join('')}
        <svg viewBox="0 0 24 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <polyline class="practice-line" points="${points(practice)}" vector-effect="non-scaling-stroke"/>
          <polyline class="human-line" points="${points(human)}" vector-effect="non-scaling-stroke"/>
        </svg>
        <div class="hour-columns" role="group" aria-label="逐小时开局数">${columns.join('')}</div>
      </div>
      <div class="hour-axis" aria-hidden="true">${[0, 6, 12, 18, 24].map((h) => `<span style="--tick:${(100 * h) / 24}%">${String(h).padStart(2, '0')}:00</span>`).join('')}</div>
    </div>
    <div class="hour-foot"><span>北京时间</span><span class="hour-readout">${hourHint}</span></div>
  </figure>`;
  }

  function bindHourChart() {
    const chart = main.querySelector('.hour-figure');
    if (!chart) return;
    const plot = chart.querySelector('.hour-columns');
    const buttons = [...plot.querySelectorAll('button')];
    const note = chart.querySelector('.hour-readout');
    function preview(button) {
      for (const item of buttons) item.classList.toggle('is-current', item === button);
      note.textContent = button ? hourText(Number(button.dataset.hour)) : hourHint;
    }
    function focusHour(button) {
      for (const item of buttons) item.tabIndex = item === button ? 0 : -1;
      preview(button);
    }
    plot.addEventListener('pointerover', (event) => {
      const button = event.target.closest('button');
      if (button && event.pointerType === 'mouse') preview(button);
    });
    plot.addEventListener('pointerleave', () =>
      preview(plot.contains(document.activeElement) ? document.activeElement : null)
    );
    plot.addEventListener('focusin', (event) => focusHour(event.target));
    plot.addEventListener('focusout', (event) => {
      if (!plot.contains(event.relatedTarget)) preview(null);
    });
    function buttonAt(x) {
      const { left, width } = plot.getBoundingClientRect();
      return buttons[Math.max(0, Math.min(23, Math.floor(((x - left) * buttons.length) / width)))];
    }
    let touchStart = null,
      scrubbing = false;
    plot.addEventListener(
      'touchstart',
      (event) => {
        touchStart = event.touches.length === 1 ? event.touches[0] : null;
        scrubbing = false;
      },
      { passive: true }
    );
    plot.addEventListener(
      'touchmove',
      (event) => {
        if (!touchStart || event.touches.length !== 1) return;
        const touch = event.touches[0];
        const dx = Math.abs(touch.clientX - touchStart.clientX),
          dy = Math.abs(touch.clientY - touchStart.clientY);
        if (!scrubbing && dx > dy && dx > 4) scrubbing = true;
        if (scrubbing && event.cancelable) {
          event.preventDefault();
          preview(buttonAt(touch.clientX));
        }
      },
      { passive: false }
    );
    plot.addEventListener('touchend', (event) => {
      if (scrubbing && touchStart && event.changedTouches.length) {
        const button = buttonAt(event.changedTouches[0].clientX);
        button.focus({ preventScroll: true });
        focusHour(button);
      }
      touchStart = null;
      scrubbing = false;
    });
    plot.addEventListener('touchcancel', () => {
      touchStart = null;
      scrubbing = false;
      preview(null);
    });
    plot.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (button) focusHour(button);
    });
    plot.addEventListener('keydown', (event) => {
      const hour = Number(event.target.dataset.hour);
      const destinations = {
        ArrowLeft: Math.max(0, hour - 1),
        ArrowRight: Math.min(23, hour + 1),
        Home: 0,
        End: 23,
      };
      if (event.key === 'Escape') preview(null);
      if (Object.hasOwn(destinations, event.key)) {
        event.preventDefault();
        buttons[destinations[event.key]].focus();
      }
    });
  }

  const entertainmentNames = {
    hextech: '海克斯',
    sealed: '开盒战',
    constructed: '自由构筑',
    other: '其他',
  };

  function communityActivity() {
    const formats = Object.entries(activity.entertainment)
      .filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1]);
    const entertainmentTotal = formats.reduce((sum, [, n]) => sum + n, 0);
    const total = (mode) => activity.hours[mode].reduce((a, b) => a + b, 0).toLocaleString('zh-CN');
    return `<section class="activity" aria-labelledby="activity-title"><h2 id="activity-title">这一年打过的对局</h2>
    <div class="activity-counts">
      <div><h3>对墙打</h3><p><b>${total('practice')}</b> 场</p></div>
      <div><h3>双人对局</h3><p><b>${total('human')}</b> 场</p></div>
    </div>
    ${
      entertainmentTotal
        ? `<div class="entertainment">
      <h3>其中 <b>${entertainmentTotal.toLocaleString('zh-CN')}</b> 场玩了娱乐模式</h3>
      <ol class="mode-bars" aria-label="娱乐玩法，按开局场数降序">${formats.map(([format, n]) => `<li><span>${entertainmentNames[format]}</span><i aria-hidden="true" style="--bar:${(100 * n) / formats[0][1]}%"></i></li>`).join('')}</ol>
    </div>`
        : ''
    }
  </section>`;
  }

  function cardValue(card) {
    return card.value == null
      ? card.cardType === 'LIVE'
        ? 'LIVE 卡'
        : '成员卡'
      : (card.cardType === 'LIVE' ? '分数 ' : '费用 ') + card.value;
  }

  function recapCard(code, rank) {
    const card = recapCards[code];
    const rate = cardUsage.find((item) => item.code === code)?.rate;
    const preview =
      rate === undefined
        ? card.group + ' · ' + cardValue(card)
        : '入组率 ' + (rate * 100).toFixed(1) + '%';
    return `<button type="button" class="recap-card" data-card="${htmlText(code)}" aria-haspopup="dialog" aria-controls="card-dialog" aria-description="${preview}" aria-label="${htmlText(card.name)}，${cardValue(card)}，查看卡牌详情">
    <span class="usage-art"><img src="${card.image}" alt="">${rank ? `<span class="card-position">${String(rank).padStart(2, '0')}</span>` : ''}</span>
    <span class="usage-identity"><strong>${htmlText(card.name)}</strong><span class="card-meta"><span class="at-rest">${cardValue(card)}</span><span class="on-preview">${preview}</span></span></span>
    <span class="card-arrow" aria-hidden="true">›</span></button>`;
  }

  const deckInks = ['#98324f', '#006b61', '#4667a8', '#b65316', '#75499b'];

  function deckSeasonPlot(report) {
    const periods = report.seasons;
    if (periods.filter((p) => p.eligibleSeats > 0).length < 2) return '';
    const peak = Math.max(
      ...periods.flatMap((p) =>
        p.eligibleSeats ? p.uses.map((n) => (100 * n) / p.eligibleSeats) : []
      )
    );
    const step = [0.5, 1, 2, 5, 10, 25, 50].find((n) => n * 4 >= peak) ?? 50;
    const ceiling = Math.max(step * 2, Math.ceil(peak / (step * 2)) * step * 2);
    const x = (i) => 7 + (86 * i) / (periods.length - 1);
    const traces = report.top
      .map((_, deck) => {
        let penDown = false,
          path = '',
          points = '';
        periods.forEach((period, i) => {
          if (!period.eligibleSeats) {
            penDown = false;
            return;
          }
          const y = 100 - (100 * ((100 * period.uses[deck]) / period.eligibleSeats)) / ceiling;
          path += (penDown ? ' L' : ' M') + x(i) + ' ' + y;
          points += `<i class="trend-dot shape-${deck}" style="left:${x(i)}%;top:${y}%"></i>
          <span class="trace-value${y < 13 ? ' below' : ''}" style="left:${x(i)}%;top:${y}%">${usagePercent(period.uses[deck], period.eligibleSeats)}</span>`;
          penDown = true;
        });
        return `<div class="deck-trace" data-trace="${deck}" aria-hidden="true" style="--series:${deckInks[deck]}">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${path}" vector-effect="non-scaling-stroke"/></svg>${points}</div>`;
      })
      .join('');
    const controls = periods
      .map(
        (p, i) =>
          `<button type="button" data-season-point="${i}" aria-pressed="false" style="left:${x(i)}%" title="${htmlText(p.name)}" aria-label="查看${htmlText(p.name)}使用占比">${htmlText(p.name)}</button>`
      )
      .join('');
    return `<figure class="deck-season-plot"><figcaption>各赛季使用占比</figcaption>
    <div class="deck-plot-scroll"><div class="deck-plot-frame" style="min-width:${Math.max(0, periods.length - 1) * 54 + 66}px">
    <div class="deck-y-axis" aria-hidden="true"><span>${ceiling}%</span><span>${ceiling / 2}%</span><span>0%</span></div>
    <div class="deck-plot-grid"><div class="deck-plot-lines">${traces}<i class="season-guide" hidden></i></div>
    <div class="deck-x-axis" style="--label-width:min(120px,${86 / (periods.length - 1)}%)" role="group" aria-label="查看各赛季占比">${controls}</div></div></div></div>
    <span class="sr-only" data-season-summary role="status"></span></figure>`;
  }

  function communityDeckRanking(report = annualArchetypes) {
    if (!report?.top.length) return '';
    const plot = deckSeasonPlot(report);
    const rows = report.top
      .map(({ name, uses, rank }, i) => {
        const info = `全年 ${uses} 次使用，占可统计用牌记录的 ${usagePercent(uses, report.eligibleSeats)}。`;
        return `<li class="usage-method archetype-row" data-deck-row="${i}" style="--series:${deckInks[i]}"><button type="button" aria-expanded="false" aria-describedby="arch-${i}" aria-controls="arch-${i}">
      <span class="archetype-rank">${String(rank).padStart(2, '0')}</span><span class="deck-key shape-${i}" aria-hidden="true"></span><b>${htmlText(name)}</b>
      <span class="deck-meter"><span class="archetype-track" aria-hidden="true"><i style="width:${(100 * uses) / report.top[0].uses}%"></i></span><span class="season-number"></span></span>
      </button><span role="tooltip" id="arch-${i}" class="usage-tip" hidden>${info}</span></li>`;
      })
      .join('');
    return `<section id="deck-ranking" class="community-deck-ranking" aria-labelledby="archetype-title">
    <header><h2 id="archetype-title">年度常用卡组</h2><span>TOP ${report.top.length}</span></header>
    <div class="deck-ranking-body${plot ? ' with-plot' : ''}"><div class="deck-order">
    ${plot ? '<div class="deck-order-key"><span>全年排名</span><span data-deck-period></span></div>' : ''}
    <ol>${rows}</ol>${report.tiedOutside ? '<p>另有 ' + report.tiedOutside + ' 类与榜尾并列。</p>' : ''}</div>${plot}</div>
    ${usageTip('annual-deck-scope', '统计范围', `合计对墙打玩家席，以及排位、房间、匹配和娱乐对局的有效主卡组。全年按使用次数排名。折线取各赛季期间该类卡组占全部可统计席位的比例，赛季外记录计入全年；缺样本的赛季留空。本次有 ${report.eligibleSeats} 份记录，${report.unknownSeats} 份未识别，${report.ambiguousSeats} 份分类冲突。`)}</section>`;
  }

  function bindDeckSeasonPlot(report = annualArchetypes) {
    const root = main.querySelector('#deck-ranking');
    const plot = root?.querySelector('.deck-season-plot');
    if (!plot) return;
    const rows = [...root.querySelectorAll('[data-deck-row]')];
    const buttons = [...plot.querySelectorAll('[data-season-point]')];
    const lines = plot.querySelector('.deck-plot-lines'),
      guide = plot.querySelector('.season-guide');
    let pinned = null,
      active;
    function preview(index) {
      if (active === index) return;
      active = index;
      const period = report.seasons[index],
        values = [];
      guide.hidden = !period;
      if (period) guide.style.left = buttons[index].style.left;
      root.classList.toggle('season-preview', Boolean(period));
      root.querySelector('[data-deck-period]').textContent = period ? period.name + ' 占比' : '';
      rows.forEach((row, i) => {
        const value = !period
          ? ''
          : period.eligibleSeats
            ? usagePercent(period.uses[i], period.eligibleSeats)
            : '—';
        row.querySelector('.season-number').textContent = value;
        if (period?.eligibleSeats) values.push(report.top[i].name + ' ' + value);
      });
      buttons.forEach((b, i) => b.classList.toggle('active-period', i === index));
      plot.querySelector('[data-season-summary]').textContent = period
        ? period.name + '，' + (values.join('，') || '没有可统计牌表')
        : '';
    }
    function pin(index) {
      pinned = pinned === index ? null : index;
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === pinned)));
      preview(pinned);
    }
    function nearest(clientX) {
      const box = lines.getBoundingClientRect();
      return Math.max(
        0,
        Math.min(
          buttons.length - 1,
          Math.round((((clientX - box.left) / box.width - 0.07) / 0.86) * (buttons.length - 1))
        )
      );
    }
    lines.onpointermove = (e) => {
      if (e.pointerType === 'mouse') preview(nearest(e.clientX));
    };
    lines.onclick = (e) => pin(nearest(e.clientX));
    plot.onpointerleave = () => preview(pinned);
    plot.onfocusout = (e) => {
      if (!plot.contains(e.relatedTarget)) preview(pinned);
    };
    buttons.forEach((b, i) => {
      b.onpointerenter = (e) => {
        if (e.pointerType === 'mouse') preview(i);
      };
      b.onfocus = () => preview(i);
      b.onclick = () => pin(i);
      b.onkeydown = (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          buttons[
            Math.max(0, Math.min(i + (e.key === 'ArrowRight' ? 1 : -1), buttons.length - 1))
          ].focus();
        }
      };
    });
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        pin(null);
      }
    });
  }

  function highlightDeckTrace(row, active) {
    if (row.dataset.deckRow === undefined) return;
    for (const trace of row.closest('#deck-ranking').querySelectorAll('[data-trace]')) {
      const selected = trace.dataset.trace === row.dataset.deckRow;
      trace.classList.toggle('highlighted', active && selected);
      trace.classList.toggle('muted', active && !selected);
    }
  }

  function communityCardUsage() {
    const ranks = [
      ['MEMBER', '成员卡'],
      ['LIVE', 'LIVE 卡'],
    ]
      .map(([type, label]) => {
        const cards = cardUsage.filter(
          ({ code }) =>
            !excludedCardCodes.has(baseCardCode(code)) && recapCards[code]?.cardType === type
        );
        if (!cards.length) return '';
        return `<section class="type-card-ranking" aria-labelledby="cards-${type}"><h3 id="cards-${type}">${label} <small>TOP ${cards.length}</small></h3>
      <ol class="usage-list">${cards.map(({ code }, i) => '<li>' + recapCard(code, i + 1) + '</li>').join('')}</ol></section>`;
      })
      .join('');
    return ranks
      ? `<section id="card-ranking" class="card-usage" aria-labelledby="usage-title"><header><h2 id="usage-title">年度常用卡</h2>${usageTip('annual-card-scope', '统计范围', '统计已结算排位和已结束的公共桌、房间对局，包含使用完整主卡组的娱乐对局。每位玩家等权，同一张牌每场最多计一次。' + cardUsageExclusionNote)}</header>
    <div class="type-card-rankings">${ranks}</div></section>`
      : '';
  }

  function comboLineup(set) {
    const cards = set.cardCodes.map((code) => recapCards[code]);
    const count = cards.length;
    const stack = set.cardCodes
      .map((code, i) => {
        const card = recapCards[code];
        const tilt = (i - (count - 1) / 2) * 5;
        return `<button type="button" class="stack-card" data-card="${htmlText(code)}"
      aria-label="${htmlText(card.name)}，${cardValue(card)}，查看卡牌详情" aria-haspopup="dialog" aria-controls="card-dialog"
      style="--tilt:${tilt}deg" title="${htmlText(card.name)} · ${cardValue(card)}"><span class="stack-face"><img alt="" src="${card.image}" /></span></button>`;
      })
      .join('');
    return `<article class="combo-group">
    <div class="stack-hand"><div class="stack-fan">${stack}</div></div>
    <div class="stack-caption"><h3>${['双卡', '三卡', '四卡'][count - 2]}搭档</h3>
      <p class="stack-names">${cards.map((c) => `<span>${htmlText(c.name)}</span>`).join('<wbr>')}</p></div>
    <details class="combo-evidence"><summary>共现记录</summary>
      <p>${set.playerCount} 位玩家带过这组牌。在 ${set.totalBuilds} 套不同的主卡组中，有 <b>${set.buildCount} 套</b>同时带齐了它们。</p>
      <p>即使把这些牌拆成最常见的两部分，它们同时入组的频率仍是两部分独立出现时预期的 <b>${set.lift.toFixed(1)} 倍</b>。</p></details>
  </article>`;
  }
  function communityCardPartners() {
    if (!cardPartners.length) return '';
    return `<section id="card-partners" class="card-partners" aria-labelledby="combo-title">
    <h2 id="combo-title">常常一起入组的牌</h2>
    <div class="combo-groups">${cardPartners.map(comboLineup).join('')}</div></section>`;
  }
  function bindPartnerCardImages() {
    for (const image of main.querySelectorAll('.stack-face img')) {
      // Published thumbnails are already portrait. Preview assets may still be landscape.
      const orient = () =>
        image.classList.toggle('is-landscape', image.naturalWidth > image.naturalHeight);
      if (image.complete) orient();
      else image.addEventListener('load', orient, { once: true });
    }
  }
  function openRecapCard(code) {
    const card = recapCards[code];
    const rate = cardUsage.find((item) => item.code === code)?.rate;
    const dialog = document.querySelector('#card-dialog');
    const image = new Image();
    image.alt = card.name + '卡面';
    image.src = card.image;
    dialog.querySelector('.detail-art').replaceChildren(image);
    dialog.querySelector('h2').textContent = card.name;
    dialog.querySelector('.card-kind').textContent =
      card.group + ' · ' + (card.cardType === 'LIVE' ? 'LIVE' : '成员');
    dialog.querySelector('.card-code').textContent = code;
    const facts =
      card.value == null ? [] : [[card.cardType === 'LIVE' ? '分数' : '费用', card.value]];
    if (card.blades !== undefined) facts.push(['Blade', card.blades]);
    if (card.hearts) facts.push([card.cardType === 'LIVE' ? '所需心' : '心', card.hearts]);
    if (rate !== undefined) facts.push(['年度入组率', (100 * rate).toFixed(1) + '%']);
    const list = dialog.querySelector('dl');
    list.replaceChildren();
    for (const [label, value] of facts) {
      const row = document.createElement('div'),
        dt = document.createElement('dt'),
        dd = document.createElement('dd');
      dt.textContent = label;
      dd.textContent = value;
      row.append(dt, dd);
      list.append(row);
    }
    const ability = dialog.querySelector('.card-ability');
    ability.hidden = !card.text;
    ability.textContent = card.text;
    dialog.showModal();
  }

  function communityChart() {
    if (!annualLiveCount) return '';
    const calendar = Array.from({ length: 12 }, (_, i) => i);
    const headings = calendar.map((i) => {
      // A future month has no details to open. Past months with an empty sample can still be read.
      const label = `${i + 1}<span class="month-unit">月</span>`;
      const heading = months[i]
        ? `<button type="button" data-select-period="${i}" aria-label="查看 ${i + 1} 月" aria-pressed="false">${label}</button>`
        : `<span aria-label="${i + 1} 月未纳入统计">${label}</span>`;
      return `<th scope="col" class="month-heading" data-period="${i}">${heading}</th>`;
    });
    const rows = annualGroups.map(
      (group) => `<tr>
    <th scope="row" class="group-name">${htmlText(group.name)}</th>
    <td class="annual-rate"><button type="button" class="year-rate" aria-pressed="false" aria-description="全年 LIVE 占比 ${annualRate(group.count)}" aria-label="${htmlText(group.name)}，全年${annualRateLabel(group.count)}，查看占比"><span class="mobile-year" aria-hidden="true">全年 </span><span class="at-rest">${annualRateLabel(group.count)}</span><span class="on-preview">${annualRate(group.count)}</span></button></td>
    ${calendar.map((i) => monthCell(i, group)).join('')}
  </tr>`
    );
    const scope = nonRankedLiveGroups ? '全部对局' : '排位对局';
    const palette = {
      'μ’s': '#a23e65',
      Aqours: '#27759e',
      虹咲: '#95551e',
      'Liella!': '#725094',
      莲之空: '#34745f',
      'A-RISE': '#a94b37',
      'Saint Snow': '#525c91',
      'Sunny Passion': '#867722',
    };
    const stops = [];
    let from = 0;
    const legend = annualGroups
      .filter((g) => g.count > 0)
      .map(({ group, name, count }) => {
        const ink = palette[group] ?? '#797276';
        const to = from + count;
        stops.push(`${ink} ${(100 * from) / annualLiveCount}% ${(100 * to) / annualLiveCount}%`);
        from = to;
        return `<li style="--mix-ink:${ink}"><i aria-hidden="true"></i><span>${htmlText(name)}</span>
        <button type="button" class="year-rate" aria-pressed="false" aria-label="${htmlText(name)}，全年占比 ${annualRate(count)}"><span class="at-rest">${annualRateLabel(count)}</span><span class="on-preview">${annualRate(count)}</span></button></li>`;
      })
      .join('');
    return `<section class="deck-mix group-year-summary" aria-labelledby="group-year-title">
    <header><h2 id="group-year-title">年度团体分布</h2><button type="button" id="open-group-year" aria-haspopup="dialog" aria-controls="group-year-dialog">按月查看 <span aria-hidden="true">↗</span></button></header>
    <div class="deck-mix-body"><div class="deck-mix-ring" style="--mix-segments:conic-gradient(${stops.join(',')})" aria-hidden="true"><span><b>全年</b>${scope}</span></div>
    <ul aria-label="${scope}的全年团体占比">${legend}</ul></div>
    <dialog id="group-year-dialog" aria-labelledby="chart-title"><form method="dialog"><button class="group-dialog-close" aria-label="关闭团体分布">×</button></form>
    <div class="year-chart">
    <div class="chart-header"><div><h2 id="chart-title">各月团体分布</h2></div>
      <div class="period-summary"><button type="button" data-select-period="all" aria-pressed="true" aria-label="查看全年">全年</button><span id="period-note" role="status"></span></div>
    </div>
    <table class="heatmap" aria-labelledby="chart-title" aria-describedby="heatmap-key">
      <thead><tr><th scope="col" class="group-heading">团体</th><th scope="col" class="year-heading">全年</th>${headings.join('')}</tr></thead>
      <tbody>${rows.join('')}</tbody>
    </table>
    <div id="heatmap-key"><span class="heat-scale" aria-label="颜色越深，LIVE 占比越高">少<span class="swatches" aria-hidden="true">${heatLevels.map((_, i) => `<i class="tone-${i + 1}"></i>`).join('')}</span>多</span><span>□ 未出现　— 无样本　· 未统计</span><span>${scope} · 按标准牌表中 12 张 LIVE 的团体归属统计</span></div>
    </div></dialog></section>`;
  }

  function selectPeriod(period) {
    const chart = main.querySelector('.year-chart');
    for (const button of chart.querySelectorAll('[data-select-period]')) {
      button.setAttribute('aria-pressed', String(button.dataset.selectPeriod === period));
    }
    for (const cell of chart.querySelectorAll('[data-period]')) {
      cell.classList.toggle('selected-period', cell.dataset.period === period);
    }
    const note = chart.querySelector('#period-note');
    if (period === 'all') {
      note.textContent = (annualLiveCount / 12).toLocaleString('zh-CN') + ' 份牌表';
    } else {
      const i = Number(period);
      const { total, counts } = months[i];
      if (!total) {
        note.textContent = `${i + 1} 月 · 无可分析牌表`;
        return;
      }
      const known = annualGroups.filter((row) => row.group !== null && counts[row.index] > 0);
      const peak = Math.max(...known.map((row) => counts[row.index]));
      const top = known.filter((row) => counts[row.index] === peak).map((row) => row.name);
      note.textContent = top.length
        ? `${i + 1} 月 · ${top.join('、')}${top.length > 1 ? '并列' : ''}最多`
        : `${i + 1} 月 · 暂无团体分布`;
    }
  }

  function render(focusTitle = false) {
    closeUsageTip();
    const pages = chapters(),
      id = community ? 'community' : letterSealed ? 'envelope' : pages[pageIndex],
      src = story(id);
    const lastAction = community ? '回到个人篇' : id === 'cover' ? '翻开日历' : '下一页';
    main.innerHTML =
      src.page ??
      '<article class="page ' +
        src.theme +
        '"><div class="folio-scroll" role="region" tabindex="0" aria-labelledby="chapter-title"><div class="spread"><div class="copy">' +
        (src.eyebrow ? '<p class="kicker">' + src.eyebrow + '</p>' : '') +
        '<h1 id="chapter-title" tabindex="-1">' +
        src.title +
        '</h1>' +
        (src.lead ? '<p class="lead">' + src.lead + '</p>' : '') +
        (src.note ? '<p class="aside-line">' + src.note + '</p>' : '') +
        (src.controls || '') +
        '</div><div class="visual">' +
        src.visual +
        '</div></div></div>' +
        '<footer class="page-foot"' +
        (pages.length ? '' : ' hidden') +
        '><span class="step-count">' +
        (community
          ? '全站篇'
          : `<i class="folio-progress" aria-hidden="true" style="--read:${(100 * (pageIndex + 1)) / pages.length}%"></i>` +
            String(pageIndex + 1).padStart(2, '0') +
            ' / ' +
            String(pages.length).padStart(2, '0')) +
        '</span><div class="step-nav">' +
        (!community && pageIndex ? '<button class="back" id="back">上一页</button>' : '') +
        '<button class="next" id="next">' +
        lastAction +
        ' <span aria-hidden="true">→</span></button></div></footer></article>';
    document.querySelector('#personal').setAttribute('aria-pressed', String(!community));
    document.querySelector('#community').setAttribute('aria-pressed', String(community));
    document.querySelector('.mast nav').hidden = !pages.length;
    if (switchPlayer) switchPlayer.hidden = community && pages.length > 0;
    displaySound();
    document.querySelector('#back')?.addEventListener('click', () => move(-1));
    document.querySelector('#next').addEventListener('click', () => {
      if (community) return setCommunity(false);
      if (id === 'envelope') return openLetter();
      if (id === 'ticket') return saveTicket();
      move(1);
    });
    if (id === 'favorites' || id === 'ranked') bindUsageTips();
    if (community) {
      bindUsageTips();
      bindHourChart();
      bindDeckSeasonPlot();
      bindPartnerCardImages();
      const groupYear = main.querySelector('#open-group-year');
      if (groupYear) {
        groupYear.onclick = () => main.querySelector('#group-year-dialog').showModal();
        selectPeriod('all');
      }
      main.querySelector('.community').addEventListener('click', (event) => {
        const target = event.target.closest('button');
        for (const rate of main.querySelectorAll('.year-rate[aria-pressed="true"]')) {
          if (rate !== target) rate.setAttribute('aria-pressed', 'false');
        }
        if (target?.matches('.year-rate')) {
          const pinned = target.getAttribute('aria-pressed') === 'true';
          target.setAttribute('aria-pressed', String(!pinned));
          target.classList.toggle('preview-off', pinned);
        }
        if (target?.dataset.card) openRecapCard(target.dataset.card);
      });
      main.querySelector('.year-chart')?.addEventListener('click', (event) => {
        const button = event.target.closest('button[data-select-period]');
        if (button) selectPeriod(button.dataset.selectPeriod);
      });
    }
    main.querySelector('#rank-usage-link')?.addEventListener('click', () => {
      usageFromRanked = true;
      usageScope = 'ranked';
      pageIndex = chapters().indexOf('reveal');
      render(true);
    });
    if (id === 'reveal') bindUsage();
    if (id === 'practice') bindActivityCalendar();
    if (id === 'season-decks' || (id === 'ranked' && stats.hasRankDetail)) bindSeasons(id);
    const privacy = main.querySelector('#hide-opponents');
    if (privacy)
      privacy.onchange = () => {
        hideOpponentNames = privacy.checked;
        try {
          localStorage.setItem(privacyKey, String(hideOpponentNames));
        } catch {
          // Keep the in-memory choice if browser storage is unavailable.
        }
        if (id === 'ticket') updateTicket();
        else main.querySelector('.visual').innerHTML = opponentPanel();
      };
    if (id === 'ticket') {
      const settings = main.querySelector('#ticket-settings');
      if (ticketFormat === 'short') bindPortraitDialog();
      settings.querySelector('.ending-options')?.addEventListener('change', (event) => {
        endingStyle = event.target.value;
        updateTicket();
        const previewPane = main.querySelector('.ticket-preview');
        previewPane.scrollTop = previewPane.scrollHeight;
      });
      main.querySelector('.edit-ticket').onclick = () => settings.showModal();
      settings.addEventListener('click', (event) => {
        if (event.target !== settings) return;
        const rect = settings.getBoundingClientRect();
        if (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        )
          settings.close();
      });
      main.querySelector('.ticket-formats').onchange = (event) => {
        ticketFormat = event.target.value;
        render();
        main.querySelector('.ticket-formats :checked').focus({ preventScroll: true });
      };
      const nameBox = document.querySelector('#name');
      nameBox.checked = showName;
      nameBox.onchange = () => {
        showName = nameBox.checked;
        updateTicket();
      };
      const scoresBox = main.querySelector('#share-scores'),
        ranksBox = main.querySelector('#share-ranks');
      if (scoresBox) {
        scoresBox.checked = showScores;
        scoresBox.onchange = () => {
          showScores = scoresBox.checked;
          updateTicket();
        };
      }
      if (ranksBox) {
        ranksBox.checked = showRanks;
        ranksBox.onchange = () => {
          showRanks = ranksBox.checked;
          updateTicket();
        };
      }
      main.querySelectorAll('.chips input').forEach(
        (box) =>
          (box.onchange = () => {
            const choices = ticketFormat === 'long' ? selectedChapters : selected;
            if (box.checked) choices.add(box.value);
            else choices.delete(box.value);
            updateTicket();
          })
      );
      updateTicket();
    }
    if (focusTitle) {
      main.querySelector('h1').focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }
  // Inline previews keep their own space. Escape dismisses a preview until the next hover or focus.
  main.addEventListener('pointerover', (event) => {
    const card = event.target.closest('.recap-card,.year-rate');
    if (card && !card.contains(event.relatedTarget)) card.classList.remove('preview-off');
  });
  main.addEventListener('focusin', (event) => event.target.classList.remove('preview-off'));
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    closeUsageTip();
    for (const button of main.querySelectorAll(
      '.recap-card:hover,.recap-card:focus,.year-rate:hover,.year-rate:focus,.year-rate[aria-pressed="true"]'
    )) {
      button.classList.add('preview-off');
      if (button.matches('.year-rate')) button.setAttribute('aria-pressed', 'false');
    }
  });
  const cardDialog = document.querySelector('#card-dialog');
  cardDialog.addEventListener('click', (event) => {
    if (event.target !== cardDialog) return;
    const rect = cardDialog.getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    )
      cardDialog.close();
  });
  function openLetter() {
    const envelope = main.querySelector('.envelope');
    if (!letterSealed || !envelope) return;
    letterSealed = false;
    input.onLetterOpened?.();
    envelope.classList.add('opening');
    if (soundOn) playTrack('cue');
    const reveal = () => {
      if (main.contains(envelope)) render(true);
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) reveal();
    else window.setTimeout(reveal, 760);
  }
  function move(delta) {
    if (main.querySelector('.envelope')) return;
    const pages = chapters();
    const next =
      delta < 0 && usageFromRanked && pages[pageIndex] === 'reveal'
        ? pages.indexOf('ranked')
        : pageIndex + delta;
    if (community || next < 0 || next >= pages.length) return;
    usageFromRanked = false;
    if (delta > 0 && pages[next] === 'reveal') usageScope = 'all';
    pageIndex = next;
    render(true);
  }
  function selectReport(value) {
    if (letterSealed && value !== community) {
      pauseSound();
      track = null;
      soundOn = !value && preferSound;
    }
    community = value;
  }
  function setCommunity(value, changedPlayer = false) {
    if (cardDialog.open) cardDialog.close();
    selectReport(value || !stats.logs.length);
    const url = new URL(location.href);
    if (changedPlayer && /^https?:$/.test(url.protocol)) {
      url.searchParams.set('player', profile);
      url.searchParams.delete('chapter');
    }
    url.hash = community ? 'year' : '';
    if (demo && url.href !== location.href) history.replaceState(null, '', url.href);
    render(true);
  }
  function scrollToCommunitySection() {
    if (['#card-partners', '#deck-ranking', '#card-ranking'].includes(location.hash))
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }
  window.addEventListener('hashchange', () => {
    selectReport(
      !stats.logs.length ||
        ['#year', '#card-partners', '#deck-ranking', '#card-ranking'].includes(location.hash)
    );
    render(true);
    scrollToCommunitySection();
  });
  document.querySelector('#personal').onclick = () => setCommunity(false);
  document.querySelector('#community').onclick = () => setCommunity(true);
  if (switchPlayer)
    switchPlayer.onclick = () => {
      for (const button of demoPlayers.querySelectorAll('[data-profile]')) {
        button.setAttribute('aria-pressed', String(button.dataset.profile === profile));
      }
      demoPlayers.showModal();
      demoPlayers.querySelector('[aria-pressed="true"]').focus();
    };
  demoPlayers?.querySelector('.player-choices').addEventListener('click', (event) => {
    const button = event.target.closest('[data-profile]');
    if (!button) return;
    demoPlayers.close();
    profile = button.dataset.profile;
    stats = summarize(profiles[profile]);
    pauseSound();
    track = null;
    letterSealed = !!stats.logs.length;
    soundOn = letterSealed && preferSound;
    pageIndex = 0;
    seasonIndex = 0;
    usageScope = 'all';
    usageFromRanked = false;
    activityDay = defaultActivityDay();
    resetTicket();
    setCommunity(false, true);
  });
  document.addEventListener('keydown', (e) => {
    if (
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.shiftKey ||
      e.target.matches(
        'input,select,[data-season],[data-activity-month],[data-activity-day],[data-usage-scope]'
      ) ||
      document.querySelector('dialog[open]') ||
      community
    )
      return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      move(e.key === 'ArrowRight' ? 1 : -1);
    }
  });

  // The share image keeps one memory from each eligible chapter.
  function posterSections() {
    const pages = chapters();
    if (!pages.length) return [];
    const first = stats.logs[0];
    const shortDate = (day) => dateText(day).replaceAll(' ', '');
    const sections = [
      {
        id: 'first',
        label: '打牌日历',
        days: stats.dates.length,
        coverArt:
          hasUsage() && !selectedChapters.has('reveal') ? defaultFan : stats.usage.all.coverArt,
        caption: shortDate(first.date) + '，从' + first.mode + '开始',
      },
    ];
    if (pages.includes('favorites')) {
      const lineup = annualLineup(true);
      sections.push({
        id: 'favorites',
        setting: 'reveal',
        label: '年度用牌',
        ...lineup,
        art: personalCardSheet
          ? [personalCardSheet]
          : lineup.collections.flatMap((g) => g.shown.map((c) => c.image)),
      });
    }
    if (pages.includes('opponents')) {
      const { ranked, streak } = stats.opponents;
      const top = ranked.filter((p) => p.count === ranked[0].count);
      const tied = top.length > 1;
      const names = top.slice(0, 2).map(opponentName).join('、');
      const tally = (tied ? '各交手 ' : '交手 ') + top[0].count + ' 场';
      const withTop = top.length === 1 && streak?.id === top[0].id;
      sections.push({
        id: 'opponents',
        label: '联机对手',
        heading: tied ? '交手最多的对手 · 并列' : '交手最多的对手',
        focus: names + (top.length > 2 ? ' 等 ' + top.length + ' 人' : ''),
        scores: top
          .slice(0, 2)
          .map((player) => opponentScore(player, tied ? opponentName(player) : '对方')),
        caption: tally + (withTop ? '，有 ' + streak.count + ' 场连续相遇' : ''),
        secondLine:
          streak && !withTop
            ? '曾与' + opponentName(streak) + '连续交手 ' + streak.count + ' 场'
            : '',
      });
    }
    if (pages.includes('practice')) {
      const { start, end, count } = stats.activityPeak;
      const days = [];
      for (let date = Date.parse(start); date <= Date.parse(end); date += 86400000) {
        const day = new Date(date).toISOString().slice(0, 10);
        days.push({ day: Number(day.slice(8)), ...activityCounts(stats.byDay.get(day) ?? []) });
      }
      sections.push({
        id: 'practice',
        label: '打牌高峰',
        period: datePeriod(start, end),
        heading: stats.dates.length === 1 ? '开局那天' : '打牌高峰',
        count,
        days,
      });
    }
    if (pages.includes('ranked')) {
      const bySeason = new Map(stats.earned.map((b) => [b.season, { id: b.season, badge: b }]));
      for (const season of stats.seasons) {
        const score = season.rows.at(-1).after;
        const mark = bySeason.get(season.id) ?? { id: season.id };
        mark.label = season.label;
        if (showScores && Number.isFinite(score)) mark.score = Math.round(score);
        if (showRanks && season.standing) mark.standing = season.standing;
        if (mark.badge || mark.standing || Number.isFinite(mark.score))
          bySeason.set(season.id, mark);
      }
      const marks = [...bySeason.values()].sort((a, b) =>
        a.id.localeCompare(b.id, 'zh-CN', { numeric: true })
      );
      marks.forEach((mark, i) => {
        mark.label ??= seasonNumber(mark.id) ?? '#' + (i + 1);
      });
      const busiest = stats.seasons.reduce(
        (best, s) => (!best || s.rows.length > best.rows.length ? s : best),
        null
      );
      const curve =
        showScores &&
        busiest &&
        busiest.rows.filter((r) => Number.isFinite(r.before) && Number.isFinite(r.after)).length >=
          2
          ? busiest
          : null;
      sections.push({
        id: 'ranked',
        marks,
        curve,
        percentile:
          showRanks && stats.annualRankPercent
            ? `全年排位表现超过了 ${stats.annualRankPercent}% 的上榜玩家`
            : '',
        label: '排位赛季',
        heading: '首次踏上排位赛场',
        focus: shortDate(stats.ranked[0].date),
        caption: '全年 ' + stats.ranked.length + ' 场排位',
        awards: stats.earned,
      });
    }
    if (pages.includes('binder')) {
      sections.push({
        id: 'binder',
        label: '我的卡册',
        heading: '今年留下的卡组',
        focus: stats.saved.length + ' 副',
      });
    }
    for (const { id, label, when, row } of stats.clockMemories) {
      sections.push({
        id,
        label,
        focus: row.time,
        caption: shortDate(row.date) + when + ' · ' + (row.variant || row.mode),
      });
    }
    return sections;
  }

  const posterImages = new Map();
  function posterImage(url) {
    if (posterImages.has(url)) return posterImages.get(url);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = img.onerror = () => {
      if (main.querySelector('#ticket')) updateTicket();
    };
    posterImages.set(url, img);
    img.src = url;
    return img;
  }

  // The long print carries the cover colors into its opening and closing pages.
  const coverInk = '#35192f';
  const coverCoral = '#e95678';
  const coverSecondary = '#655865';

  const segmenter = Intl.Segmenter ? new Intl.Segmenter('zh') : null;
  function wrapPrintText(ctx, value, maxWidth) {
    const rows = [];
    let line = '';
    const tokens =
      value.match(
        /（[^（）]+）|\([^()]+\)|[A-Za-z0-9À-ž]+(?:[’'-][A-Za-z0-9À-ž]+)*[!！?.☆]*|./gsu
      ) ?? [];
    const pieces = tokens.flatMap((token) =>
      ctx.measureText(token).width <= maxWidth
        ? [token]
        : [...(segmenter?.segment(token) ?? token)].map((part) => part.segment ?? part)
    );
    for (const glyph of pieces) {
      if (!line && !glyph.trim()) continue;
      if (line && ctx.measureText(line + glyph).width > maxWidth) {
        rows.push(line.trimEnd());
        line = '';
        if (!glyph.trim()) continue;
      }
      line += glyph;
    }
    if (line.trim()) rows.push(line.trimEnd());
    return rows;
  }

  function drawPoster(canvas, sections) {
    const width = 420,
      inset = 32,
      room = width - inset * 2;
    const ink = '#462b39',
      wine = '#722e4c',
      cream = '#fff3d9',
      mint = '#23655b';
    const serif = 'Georgia, "Songti SC", "Noto Serif CJK SC", "SimSun", serif';
    const script = '"Kaiti SC", "STKaiti", "KaiTi", "AR PL KaitiM GB", "Noto Serif CJK SC", serif';
    const sans = 'system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
    const ctx = canvas.getContext('2d');
    const font = (size, family, weight = 400) => weight + ' ' + size + 'px ' + family;
    function text(value, x, y, size, color, family = sans, weight = 400, align = 'left') {
      ctx.font = font(size, family, weight);
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.fillText(String(value), x, y);
    }
    function wrap(value, maxWidth, size, family, weight) {
      ctx.font = font(size, family, weight);
      return wrapPrintText(ctx, value, maxWidth);
    }
    function gradient(height, start, end) {
      const g = ctx.createLinearGradient(0, 0, width, height);
      g.addColorStop(0, start);
      g.addColorStop(1, end);
      return g;
    }
    function fill(color, x, y, w, h) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    }
    function oval(x, y, rx, ry, rotation, color) {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    function star(x, y, r, color) {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const angle = (i / 4 - 0.5) * Math.PI;
        const len = i % 2 ? r * 0.23 : r;
        const a = x + Math.cos(angle) * len,
          b = y + Math.sin(angle) * len;
        if (i) ctx.lineTo(a, b);
        else ctx.moveTo(a, b);
      }
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }
    function card(x, y, w, angle, color, image) {
      const h = w * 1.405;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.shadowColor = '#38243740';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = '#fff2d4';
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, 5);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.clip();
      if (image?.naturalWidth) {
        ctx.drawImage(image, -w / 2 + 2, -h / 2 + 2, w - 4, h - 4);
      } else {
        fill(color, -w / 2 + 2, -h / 2 + 2, w - 4, h - 4);
        ctx.strokeStyle = '#f5dfa6';
        ctx.lineWidth = 1;
        ctx.strokeRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12);
        oval(0, 0, w * 0.28, h * 0.28, 0.52, '#ebd3a5');
        oval(0, 0, w * 0.28, h * 0.28, -0.52, '#ebd3a5');
        star(0, 0, w * 0.19, '#ffe6ab');
        star(-w * 0.32, -h * 0.35, 3, '#ffe6ab');
        star(w * 0.32, h * 0.35, 3, '#ffe6ab');
      }
      ctx.restore();
    }

    function lineupLayout(s) {
      const gap = 9,
        col = (room - 2 * gap) / 3;
      const decks = s.decks.shown.map((row) => {
        const lines = wrap(row.name, room - 96, 21, serif, 600);
        return { ...row, lines, height: 30 + 26 * lines.length };
      });
      const groups = s.collections.map((group) => {
        const cards = group.shown.map((card) => ({
          ...card,
          lines: wrap(card.name, col - 3, 15, sans, 600),
        }));
        const live = cards[0].cardType === 'LIVE';
        const faceWidth = live ? col : col * 0.83;
        const faceHeight = live ? (faceWidth * 5) / 7 : (faceWidth * 7) / 5;
        const nameY = 46 + faceHeight + 18;
        const statsY = nameY + Math.max(...cards.map((card) => card.lines.length)) * 20 + 2;
        return {
          ...group,
          cards,
          live,
          faceWidth,
          faceHeight,
          nameY,
          statsY,
          height: statsY + (group.note ? 45 : 22),
        };
      });
      const deckHeight = decks.length
        ? 73 + decks.reduce((sum, d) => sum + d.height, 0) + (s.decks.note ? 23 : 0)
        : 0;
      return {
        col,
        gap,
        decks,
        deckHeight,
        groups,
        height: deckHeight + groups.reduce((sum, g) => sum + g.height, 0),
      };
    }
    function drawLineup(s, layout, alt) {
      const { decks, deckHeight, groups, col, gap } = layout;
      if (decks.length) {
        fill(gradient(deckHeight, '#203f40', '#31524d'), 0, 0, width, deckHeight);
        text('最常用的卡组', inset, 35, 26, '#fff2cd', serif, 650);
        alt.push('最常用的卡组');
        let y = 66;
        for (const deck of decks) {
          const rank = decks.findIndex((d) => d.games === deck.games) + 1;
          const color = rank === 1 ? '#f5cb83' : '#b9d8c6';
          text(String(rank).padStart(2, '0'), inset, y + 11, 17, color, serif, 550);
          deck.lines.forEach((line, i) =>
            text(line, inset + 36, y + 11 + 26 * i, 21, cream, serif, 600)
          );
          text(deck.games + ' 场', width - inset, y + 11, 16, cream, sans, 550, 'right');
          const barY = y + 26 * deck.lines.length + 6;
          fill('#57716a', inset + 36, barY, room - 36, 4);
          fill(color, inset + 36, barY, ((room - 36) * deck.games) / decks[0].games, 4);
          alt.push('第 ' + rank + ' 名 ' + deck.name + '，' + deck.games + ' 场');
          y += deck.height;
        }
        if (s.decks.note) {
          text(s.decks.note, inset, y + 2, 14, '#d8e5d6');
          alt.push(s.decks.note);
        }
      }
      let y = deckHeight;
      const sheet = posterImages.get(personalCardSheet);
      for (const group of groups) {
        fill('#fff9ec', 0, y, width, group.height);
        if (y > deckHeight) fill('#d9c9b3', inset, y, room, 1);
        text(group.title, inset, y + 26, 20, wine, serif, 650);
        alt.push(group.title);
        group.cards.forEach((card, i) => {
          const center = inset + col / 2 + i * (col + gap);
          const face = posterImages.get(card.image);
          const artY = y + 46;
          if (face?.naturalWidth) {
            // The image service stores LIVE faces clockwise on portrait canvases.
            const rotate = group.live && face.naturalWidth < face.naturalHeight;
            const scale = Math.min(
              group.faceWidth / (rotate ? face.naturalHeight : face.naturalWidth),
              group.faceHeight / (rotate ? face.naturalWidth : face.naturalHeight)
            );
            const w = face.naturalWidth * scale,
              h = face.naturalHeight * scale;
            ctx.save();
            ctx.translate(center, artY + group.faceHeight / 2);
            if (rotate) ctx.rotate(-Math.PI / 2);
            ctx.drawImage(face, -w / 2, -h / 2, w, h);
            ctx.restore();
          } else if (sheet?.naturalWidth) {
            const tile = sheet.naturalWidth / 10;
            const side = Math.min(group.faceWidth, group.faceHeight);
            ctx.drawImage(
              sheet,
              (card.tile % 10) * tile,
              Math.floor(card.tile / 10) * tile,
              tile,
              tile,
              center - side / 2,
              artY + (group.faceHeight - side) / 2,
              side,
              side
            );
          }
          const labelY = y + group.nameY;
          card.lines.forEach((line, j) =>
            text(line, center, labelY + j * 20, 15, ink, sans, 600, 'center')
          );
          text(
            cardValue(card) + ' · ' + card.games + ' 场',
            center,
            y + group.statsY,
            13,
            '#614c50',
            sans,
            500,
            'center'
          );
          alt.push(card.name + '，' + cardValue(card) + '，' + card.games + ' 场');
        });
        y += group.height;
        if (group.note) {
          text(group.note, inset, y - 12, 13, '#695756');
          alt.push(group.note);
        }
      }
    }
    const badgeHeight = 54;
    const rankNoteSize = 12;
    const rankNoteStep = 16;
    const rankNoteInk = '#796455';
    function rankLayout(marks) {
      const rows = [];
      const rowCount = Math.ceil(marks.length / 4);
      const pitch = rowCount ? (width - 40) / Math.ceil(marks.length / rowCount) : room;
      ctx.font = font(rankNoteSize, serif);
      let start = 0;
      let height = 0;
      for (let i = 0; i < rowCount; i++) {
        const count = Math.ceil((marks.length - start) / (rowCount - i));
        const row = marks.slice(start, start + count);
        const labelY = height + (row.some((m) => m.badge) ? badgeHeight + 12 : 8);
        const entries = row.map((mark) => {
          const parts = [];
          if (Number.isFinite(mark.score)) parts.push(mark.score + '分');
          if (mark.standing) parts.push('第' + mark.standing.rank + '名');
          const caption = parts.join(' · ');
          const lines =
            parts.length === 2 && ctx.measureText(caption).width <= pitch - 8 ? [caption] : parts;
          return { mark, lines };
        });
        rows.push({ entries, top: height, labelY });
        height =
          labelY + Math.max(...entries.map((entry) => entry.lines.length)) * rankNoteStep + 23;
        start += count;
      }
      return { rows, height, pitch };
    }
    function drawRankCurve(season, top) {
      const rows = season.rows;
      const values = rows.flatMap((r) => [r.before, r.after]).filter(Number.isFinite);
      const low = Math.floor(Math.min(...values) / 10) * 10,
        high = Math.max(low + 10, Math.ceil(Math.max(...values) / 10) * 10);
      text(season.label + ' · 逐场积分', inset, top, 16, wine, sans, 600);
      text(rows.length + ' 场', width - inset, top, 14, '#685649', sans, 400, 'right');
      const left = inset + 42,
        right = width - inset - 3,
        bottom = top + 70;
      const y = (value) => bottom - ((value - low) * 44) / (high - low),
        x = (i) => left + ((right - left) * i) / rows.length;
      for (const value of [low, high]) {
        text(String(value), inset, y(value), 12, '#6e584c');
        fill('#d9c9b0', left, y(value), right - left, 1);
      }
      for (const [i, row] of rows.entries()) {
        if (Number.isFinite(row.before) && Number.isFinite(row.after)) {
          ctx.beginPath();
          ctx.moveTo(x(i), y(row.before));
          ctx.lineTo(x(i + 1), y(row.after));
          ctx.strokeStyle = mint;
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
        for (const [idx, value] of [
          [i, row.before],
          [i + 1, row.after],
        ]) {
          if (!Number.isFinite(value)) continue;
          ctx.beginPath();
          ctx.arc(x(idx), y(value), 2.5, 0, Math.PI * 2);
          ctx.fillStyle = mint;
          ctx.fill();
        }
      }
      text('首场前', left, top + 91, 13, '#6e584c');
      text('第 ' + rows.length + ' 场后', right, top + 91, 13, '#6e584c', sans, 400, 'right');
    }
    // Measure variable names and ties before drawing so the exported sheet can grow.
    const panels = sections.map((s) => {
      let size = 38,
        family = serif,
        weight = 600,
        maxWidth = room;
      if (s.id === 'opponents') {
        size = 63;
        family = script;
        weight = 500;
      }
      const layout =
        s.id === 'favorites' ? lineupLayout(s) : s.id === 'ranked' ? rankLayout(s.marks) : null;
      const hasCards = s.art?.length > 0;
      if (hasCards) maxWidth = 206;
      ctx.font = font(size, family, weight);
      if (s.focus && ctx.measureText(s.focus).width > maxWidth)
        size = s.id === 'opponents' ? 41 : 29;
      const lines = wrap(s.focus ?? '', maxWidth, size, family, weight);
      const captionLines = [s.caption, s.secondLine]
        .filter(Boolean)
        .flatMap((line) => wrap(line, hasCards ? maxWidth : room, 16, sans, 400));
      const scoreLines = (s.scores ?? []).flatMap((score) => wrap(score, room, 18, sans, 650));
      const lineStep = Math.ceil(size * 1.24);
      let height;
      switch (s.id) {
        case 'first':
          height = 251 + (showName ? 25 : 0);
          break;
        case 'favorites':
          height = layout.height;
          break;
        case 'opponents':
          height =
            116 + lines.length * lineStep + scoreLines.length * 28 + captionLines.length * 25;
          break;
        case 'practice':
          height = s.days.length > 1 ? 252 : 172;
          break;
        case 'ranked':
          height = 167 + layout.height + (s.percentile ? 33 : 0) + (s.curve ? 130 : 0);
          break;
        case 'morning':
        case 'night':
          height = 196;
          break;
        default:
          height = Math.max(
            hasCards ? 224 : 158,
            100 + lines.length * lineStep + captionLines.length * 25
          );
      }
      return {
        s,
        size,
        family,
        weight,
        lines,
        lineStep,
        captionLines,
        scoreLines,
        height,
        hasCards,
        layout,
      };
    });
    const closingHeight = 185;
    canvas.height = (panels.reduce((total, p) => total + p.height, 0) + closingHeight) * 2;
    ctx.scale(canvas.width / width, 2);
    ctx.textBaseline = 'middle';
    const alt = [year + ' 我的打牌手记', ...(showName ? [name] : [])];
    let top = 0;
    for (const p of panels) {
      const { s, height: h } = p;
      ctx.save();
      ctx.translate(0, top);
      ctx.beginPath();
      ctx.rect(0, 0, width, h);
      ctx.clip();
      alt.push(s.label);
      switch (s.id) {
        case 'first': {
          fill('#fcf4f3', 0, 0, width, h);
          const blossom = posterImages.get(coverBlossom);
          if (blossom?.naturalWidth) {
            ctx.save();
            ctx.globalAlpha = 0.7;
            ctx.drawImage(blossom, width - 152, 40, 180, 156);
            ctx.restore();
          }
          text('Loveca', inset, 27, 17, coverInk, sans, 700);
          text(year, width - inset, 27, 16, coverSecondary, sans, 600, 'right');
          fill(coverCoral, inset, 49, 26, 2);
          const [front, left, right] = s.coverArt.map((url) => posterImages.get(url));
          ctx.save();
          ctx.translate(340, 159);
          card(-27, 0, 68, -0.35, '#3b6660', left);
          card(27, 0, 68, 0.27, '#976a48', right);
          card(1, -6, 72, -0.04, '#854557', front);
          ctx.restore();
          text('我的打牌手记', inset, 86, 29, coverInk, sans, 700);
          const days = String(s.days);
          text(days, inset - 2, 149, 78, coverInk, sans, 650);
          const numWidth = ctx.measureText(days).width;
          text('天在打牌', inset + numWidth + 6, 168, 17, coverInk, sans, 550);
          text(s.caption, inset, 210, 16, coverSecondary);
          if (showName) text(name, inset, 239, 17, coverInk, script, 600);
          alt.push(s.days + ' 天在打牌', s.caption);
          break;
        }
        case 'favorites':
          drawLineup(s, p.layout, alt);
          break;
        case 'opponents': {
          fill(gradient(h, '#55243d', '#773b4d'), 0, 0, width, h);
          for (const [x, y] of [
            [-63, 5],
            [width + 63, h - 3],
          ]) {
            oval(x, y, 109, 171, -0.48, '#efb99c22');
            oval(x, y, 120, 181, -0.48, '#efb99c22');
          }
          text(s.heading, width / 2, 36, 16, '#f1ccc0', sans, 500, 'center');
          const nameY = 68;
          p.lines.forEach((line, i) =>
            text(
              line,
              width / 2,
              nameY + p.lineStep * (i + 0.5),
              p.size,
              '#ffe4a2',
              p.family,
              p.weight,
              'center'
            )
          );
          const ruleY = nameY + p.lines.length * p.lineStep + 7;
          fill('#c19579', width / 2 - 34, ruleY, 26, 1);
          star(width / 2, ruleY, 3.5, '#f3d29e');
          fill('#c19579', width / 2 + 8, ruleY, 26, 1);
          p.scoreLines.forEach((line, i) =>
            text(line, width / 2, ruleY + 31 + i * 28, 18, cream, sans, 650, 'center')
          );
          const captionY = ruleY + 31 + p.scoreLines.length * 28;
          p.captionLines.forEach((line, i) =>
            text(line, width / 2, captionY + i * 25, 16, cream, sans, 400, 'center')
          );
          alt.push(s.heading, s.focus, ...s.scores, ...[s.caption, s.secondLine].filter(Boolean));
          break;
        }
        case 'practice': {
          fill('#fbf7e9', 0, 0, width, h);
          text(s.heading, inset, 34, 16, mint, sans, 600);
          text(s.period, inset, 78, 24, ink, serif, 600);
          text(String(s.count), inset - 1, 126, 51, mint, serif, 600);
          text('场对局', inset + ctx.measureText(String(s.count)).width + 9, 137, 17, ink);
          if (s.days.length > 1) {
            const max = Math.max(...s.days.map((d) => d.total)),
              spacing = room / s.days.length;
            s.days.forEach((d, i) => {
              const x = inset + (i + 0.5) * spacing,
                bar = Math.min(29, spacing * 0.65),
                scale = 47 / max;
              fill('#327869', x - bar / 2, 207 - d.practice * scale, bar, d.practice * scale);
              fill('#ad543f', x - bar / 2, 207 - d.total * scale, bar, d.online * scale);
              if (!d.total) fill('#b9bb9b', x - bar / 2, 206, bar, 1);
              text(String(d.day), x, 226, 14, '#536354', sans, 500, 'center');
            });
            fill('#327869', width - 161, 129, 9, 9);
            text('练牌', width - 147, 134, 14, ink);
            fill('#ad543f', width - 91, 129, 9, 9);
            text('联机', width - 77, 134, 14, ink);
          }
          alt.push(s.heading, s.period, s.count + ' 场对局');
          if (s.days.length > 1)
            alt.push(...s.days.map((d) => d.day + '日 ' + activityBreakdown(d)));
          break;
        }
        case 'ranked': {
          fill('#f9efdd', 0, 0, width, h);
          text(s.heading, inset, 34, 16, '#80582c', sans, 600);
          text(s.focus, inset, 87, 38, ink, serif, 600);
          text(s.caption, inset, 133, 16, '#684c3f');
          const gridTop = 159;
          alt.push(s.heading, s.focus, s.caption);
          for (const row of p.layout.rows) {
            row.entries.forEach(({ mark, lines }, i) => {
              const x = width / 2 + (i + 0.5 - row.entries.length / 2) * p.layout.pitch;
              if (mark.badge) {
                const y = gridTop + row.top + badgeHeight / 2;
                const img = mark.badge.image && posterImages.get(mark.badge.image);
                if (img?.naturalWidth) {
                  const scale = Math.min(68 / img.naturalWidth, badgeHeight / img.naturalHeight);
                  const w = img.naturalWidth * scale,
                    h = img.naturalHeight * scale;
                  ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
                } else {
                  oval(x, y, 21, 21, 0, '#ac895a');
                  star(x, y, 14, '#957347');
                }
              }
              text(mark.label, x, gridTop + row.labelY, 13, '#684c3f', sans, 650, 'center');
              lines.forEach((line, j) =>
                text(
                  line,
                  x,
                  gridTop + row.labelY + (j + 1) * rankNoteStep,
                  rankNoteSize,
                  rankNoteInk,
                  serif,
                  400,
                  'center'
                )
              );
              alt.push(
                mark.id + (mark.badge ? ' 徽章' : ''),
                Number.isFinite(mark.score) ? mark.score + ' 分' : '',
                mark.standing
                  ? '赛季榜第 ' + mark.standing.rank + ' 名，共 ' + mark.standing.total + ' 人'
                  : ''
              );
            });
          }
          let y = gridTop + p.layout.height;
          if (s.percentile) {
            text(s.percentile, width / 2, y + 7, 14, rankNoteInk, sans, 400, 'center');
            alt.push(s.percentile);
            y += 33;
          }
          if (s.curve) {
            fill('#d8c6a3', inset, y, room, 1);
            drawRankCurve(s.curve, y + 22);
            alt.push(
              s.curve.id + ' 逐场积分',
              ...s.curve.rows.map(
                (r, i) =>
                  '第 ' + (i + 1) + ' 场 ' + (r.before ?? '缺记录') + ' 到 ' + (r.after ?? '缺记录')
              )
            );
          }
          break;
        }
        case 'night':
        case 'morning': {
          const morning = s.id === 'morning';
          const sky = morning
            ? gradient(h, '#fff1ce', '#f1d5ab')
            : gradient(h, '#252c4f', '#424967');
          fill(sky, 0, 0, width, h);
          // A lit window frames the timestamp without competing with it.
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(267, 27, 116, 146, [57, 57, 3, 3]);
          ctx.clip();
          fill(morning ? '#b29d80' : '#818ca6', 267, 27, 116, 146);
          fill(
            morning ? gradient(h, '#afd5d5', '#ffe2a4') : gradient(h, '#444b7c', '#9987a0'),
            272,
            32,
            106,
            141
          );
          ctx.fillStyle = morning ? '#fff7cf' : '#ffe9af';
          ctx.beginPath();
          ctx.arc(345, morning ? 105 : 64, morning ? 18 : 13, 0, 2 * Math.PI);
          ctx.fill();
          if (!morning)
            [
              [298, 89],
              [322, 52],
              [359, 96],
              [330, 108],
            ].forEach(([x, y]) => star(x, y, 2.4, '#f8ddb3'));
          for (const [x, y, w] of [
            [271, 136, 16],
            [287, 121, 23],
            [310, 133, 21],
            [331, 117, 18],
            [349, 129, 29],
          ]) {
            fill(morning ? '#7c938a' : '#474665', x, y, w, 173 - y);
            fill(morning ? '#c9d7bd' : '#e1bd8e', x + 5, y + 7, 3, 4);
          }
          fill(morning ? '#b29d80' : '#666983', 319, 31, 4, 143);
          ctx.restore();
          fill(morning ? '#9b876d' : '#a9a1ae', 263, 172, 124, 3);
          text(s.label, inset, 40, 16, morning ? '#734f34' : '#dcdbea');
          text(s.focus, inset - 2, 99, 57, morning ? '#844329' : '#ffe3a8', serif, 500);
          text(s.caption, inset, 151, 16, morning ? '#503d35' : '#fff3e3');
          alt.push(s.focus, s.caption);
          break;
        }
        default: {
          fill(gradient(h, '#ecf3e7', '#cddfd0'), 0, 0, width, h);
          if (p.hasCards) {
            const faces = s.art.map((url) => posterImages.get(url));
            faces.forEach((img, i) => {
              const offset = i - (faces.length - 1) / 2;
              card(
                323 + offset * 23,
                h / 2 + 2 + Math.abs(offset) * 7,
                faces.length > 1 ? 78 : 103,
                0.09 + offset * 0.22,
                '#557967',
                img
              );
            });
          }
          text(s.heading, inset, 36, 16, mint, sans, 600);
          p.lines.forEach((line, i) =>
            text(line, inset, 65 + (i + 0.5) * p.lineStep, p.size, mint, p.family, p.weight)
          );
          const detailsY = 83 + p.lines.length * p.lineStep;
          p.captionLines.forEach((line, i) => text(line, inset, detailsY + i * 25, 16, ink));
          alt.push(s.heading, s.focus, s.caption, s.secondLine);
        }
      }
      ctx.restore();
      top += h;
    }
    let closingText;
    if (endingStyle === 'first') {
      const first = stats.logs[0];
      const date = first.date.replaceAll('-', '.');
      const firstModeKnown = stats.byDay
        .get(first.date)
        .every(
          (row) => row.mode === first.mode || (first.time && row.time && row.time > first.time)
        );
      const note = firstModeKnown ? '那天的第一场 · ' + first.mode : '你第一次在这里打牌的日子';
      fill('#f1f4eb', 0, top, width, closingHeight);
      text('首局纪念票', inset, top + 34, 16, mint, sans, 650);
      text(date, inset, top + 75, 35, coverInk, serif, 650);
      text(note, inset, top + 110, 14, coverSecondary);
      ctx.save();
      ctx.strokeStyle = '#a3b6ab';
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(312, top + 17);
      ctx.lineTo(312, top + 122);
      ctx.stroke();
      ctx.restore();
      let x = 330;
      for (const bar of [3, 1, 4, 2, 1, 3, 4, 1, 2, 3, 1, 2, 3]) {
        fill(mint, x, top + 49, bar, 42);
        x += bar + 2;
      }
      closingText = '首局纪念票，' + date + '，' + note;
    } else if (endingStyle === 'postmark') {
      const days = stats.dates.length + ' 个打牌日';
      const note = '最近一次开局 · ' + dateText(stats.dates.at(-1)).replaceAll(' ', '');
      fill('#faf2ef', 0, top, width, closingHeight);
      text(year === '2026' ? '首年邮戳' : '年度邮戳', inset, top + 34, 16, wine, sans, 650);
      text(days, inset, top + 75, 32, coverInk, serif, 650);
      text(note, inset, top + 110, 14, coverSecondary);
      ctx.save();
      ctx.translate(348, top + 75);
      ctx.rotate(-0.12);
      ctx.strokeStyle = '#ad6679';
      for (const radius of [39, 34]) {
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      text('LOVECA', 0, -16, 9, wine, sans, 600, 'center');
      text(year, 0, 1, 21, wine, serif, 650, 'center');
      text(year === '2026' ? '首年留念' : '年度留念', 0, 18, 9, wine, sans, 500, 'center');
      ctx.restore();
      closingText = endingLabels.postmark + '，' + days + '，' + note;
    } else {
      const farewell = '下次开局见。';
      const thanks =
        year === '2026' ? '谢谢你来打牌，陪 Loveca 走过第一年。' : '谢谢你来打牌，明年再一起开局。';
      fill('#fcf4f3', 0, top, width, closingHeight);
      fill(coverCoral, inset, top + 32, 26, 2);
      text(farewell, inset, top + 68, 35, coverInk, serif, 650);
      text(thanks, inset, top + 107, 14, coverSecondary);
      card(width - inset - 35, top + 76, 58, 0.12, wine, posterImages.get(cardBackArt));
      closingText = farewell + thanks;
    }

    const signatureY = top + closingHeight - 48;
    ctx.strokeStyle = '#d5c4c8';
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(inset, signatureY);
    ctx.lineTo(width - inset, signatureY);
    ctx.stroke();
    ctx.setLineDash([]);
    text('Loveca', inset, signatureY + 22, 16, coverInk, sans, 700);
    text(
      prefix + '截至 ' + reportEnd.replaceAll('-', '.'),
      width - inset,
      signatureY + 22,
      13,
      '#655550',
      sans,
      400,
      'right'
    );
    canvas.setAttribute(
      'aria-label',
      [alt.filter(Boolean).join('，'), closingText, prefix + '北京时间 · 截至 ' + reportEnd].join(
        '\n'
      )
    );
  }

  function drawTicketStub(canvas, rows, portrait) {
    const width = 360,
      stageHeight = 244;
    const ctx = canvas.getContext('2d');
    const sans = 'system-ui, "PingFang SC", sans-serif';
    const serif = 'Georgia, "Songti SC", "Noto Serif CJK SC", serif';
    const ink = '#46273e',
      muted = '#745965',
      paper = '#fff8e9';
    const valueFont = '650 18px ' + sans;
    const nameFont = '600 22px ' + serif;

    ctx.font = valueFont;
    const fields = rows.map(([label, value]) => ({
      label,
      lines: wrapPrintText(ctx, value, 195),
    }));
    ctx.font = nameFont;
    const holder = showName && name ? wrapPrintText(ctx, name, 239) : [];
    const tear =
      stageHeight +
      (fields.length ? 20 : 0) +
      fields.reduce((height, field) => height + 19 + field.lines.length * 23, 0);
    const height = tear + 78 + (holder.length ? 14 + holder.length * 26 : 0);
    const scale = canvas.width / width;
    canvas.height = Math.ceil(height * scale);
    canvas.parentElement.style.setProperty('--ticket-ratio', canvas.width / canvas.height);
    ctx.scale(scale, scale);
    function print(value, x, y, font, color = ink, align = 'left') {
      ctx.font = font;
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.fillText(value, x, y);
    }
    function shape(path, color) {
      ctx.fillStyle = color;
      ctx.fill(new Path2D(path));
    }
    const spark = new Path2D('M0 -10 Q1 -2 7 0 Q1 2 0 10 Q-1 2 -7 0 Q-1 -2 0 -10Z');
    function glint(x, y, size, color) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(size, size);
      ctx.fillStyle = color;
      ctx.fill(spark);
      ctx.restore();
    }
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(1, 1, width - 2, height - 2, 8);
    ctx.clip();
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, width, height);

    // The printed stage stays the same when the player hides their personal metrics.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, stageHeight);
    ctx.clip();
    const wash = ctx.createLinearGradient(0, 0, width, stageHeight);
    wash.addColorStop(0, '#41253e');
    wash.addColorStop(0.65, '#873e64');
    wash.addColorStop(1, '#c1637a');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, width, stageHeight);
    ctx.strokeStyle = '#f6c5cb51';
    ctx.lineWidth = 0.8;
    for (const offset of [0, 6, 12]) {
      ctx.stroke(
        new Path2D(
          `M-8 ${58 + offset} Q86 ${69 + offset} 174 -6 M16 ${248 + offset} Q114 ${194 + offset} 204 211`
        )
      );
    }
    const arch = new Path2D('M180 241V113a82 82 0 0 1 164 0v104Z');
    ctx.save();
    ctx.clip(arch);
    ctx.fillStyle = '#d69daa';
    ctx.fillRect(178, 28, 167, 215);
    if (portrait.naturalWidth) {
      ctx.drawImage(portrait, 180, 31, 164, 210);
    } else {
      shape('M180 31h38l80 211h-24Zm119 0h45l-104 211h-19Z', '#f6d4bb');
      glint(266, 128, 3, paper);
      glint(232, 151, 0.8, paper);
    }
    ctx.restore();
    ctx.strokeStyle = '#ffe6d4';
    ctx.lineWidth = 2;
    ctx.stroke(arch);
    shape('M0 237 Q75 202 160 226 Q234 246 360 212 V245 H0Z', '#cf8598');
    shape('M0 242 Q76 217 158 233 Q251 252 360 223 V245 H0Z', '#f0b6ab');
    glint(22, 26, 0.7, '#ffd7c7');
    print('Loveca', 35, 32, 'italic bold 20px Georgia, serif', paper);
    glint(142, 77, 0.65, '#efbdc9');
    glint(159, 69, 0.32, '#f8d4aa');
    print(year, 16, 147, 'italic 65px Georgia, serif', '#ffe2c6');
    print('年度票根', 21, 188, '700 36px ' + serif, paper);
    ctx.restore();

    let y = stageHeight + 12;
    for (const [index, field] of fields.entries()) {
      if (index) {
        ctx.fillStyle = '#e6d8c9';
        ctx.fillRect(21, y, 318, 0.8);
      }
      print(field.label, 21, y + 28, '500 14px ' + sans, muted);
      field.lines.forEach((line, i) => print(line, 337, y + 29 + i * 23, valueFont, ink, 'right'));
      y += 19 + field.lines.length * 23;
    }

    ctx.fillStyle = '#f8e9e4';
    ctx.fillRect(0, tear, width, height - tear);
    ctx.strokeStyle = '#b79098';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, tear);
    ctx.lineTo(width, tear);
    ctx.stroke();
    ctx.setLineDash([]);
    y = tear + 27;
    if (holder.length) {
      print('持票人', 21, y, '500 13px ' + sans, muted);
      holder.forEach((line, i) => print(line, 82, y + 1 + 26 * i, nameFont));
      y += 14 + 26 * holder.length;
    }
    print(
      year + '.01.01 — ' + reportEnd.slice(5).replace('-', '.'),
      21,
      y + 4,
      'bold 20px Georgia, serif'
    );
    print(prefix + '北京时间', 21, y + 29, '500 13px ' + sans, muted);
    // A small star postmark signs the detachable portion.
    ctx.save();
    ctx.translate(308, height - 44);
    ctx.rotate(-0.18);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#a16277';
    for (const r of [18, 21]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    glint(-2, 1, 1.1, '#a16277');
    glint(8, -7, 0.4, '#a16277');
    ctx.restore();
    ctx.globalCompositeOperation = 'destination-out';
    for (const x of [0, width]) {
      ctx.beginPath();
      ctx.arc(x, tear, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    canvas.setAttribute(
      'aria-label',
      [
        year + ' 年度票根',
        portrait.naturalWidth
          ? '票面人物 ' + ticketPortraits[portraitGroup][portraitIndex][0]
          : '星光舞台',
        ...(holder.length ? [name] : []),
        ...rows.map(([label, value]) => label + ' ' + value),
        year + '.01.01 — ' + reportEnd.replaceAll('-', '.'),
        prefix + '北京时间',
      ].join('，')
    );
  }

  function updateTicket() {
    const canvas = document.querySelector('#ticket');
    if (ticketFormat === 'long') {
      for (const privacy of main.querySelectorAll('.privacy-toggle'))
        privacy.hidden = !selectedChapters.has('opponents');
      for (const option of main.querySelectorAll('.ranked-option'))
        option.hidden = !selectedChapters.has('ranked');
      const sections = posterSections().filter(
        (section) => section.id === 'first' || selectedChapters.has(section.setting ?? section.id)
      );
      const sources = sections.flatMap(
        (s) => s.coverArt ?? s.art ?? s.awards?.map((b) => b.image).filter(Boolean) ?? []
      );
      const images = [coverBlossom, cardBackArt, ...sources].map(posterImage);
      drawPoster(canvas, sections);
      main.querySelector('#next').disabled = images.some((img) => !img.complete);
      return;
    }
    main.querySelectorAll('.chips input').forEach((box) => {
      box.disabled = !box.checked && selected.size >= 3;
    });
    const portrait = posterImage(ticketPortraits[portraitGroup][portraitIndex][1]);
    drawTicketStub(
      canvas,
      metrics().filter(([label]) => selected.has(label)),
      portrait
    );
    main.querySelector('#portrait-error').hidden = !portrait.complete || portrait.naturalWidth > 0;
    main.querySelector('#next').disabled = !portrait.complete;
  }
  function saveTicket() {
    const link = document.createElement('a');
    link.download =
      ticketFormat === 'long'
        ? 'Loveca-' + year + '-年度长图.png'
        : 'Loveca-' + year + '-年度票根.png';
    link.href = document.querySelector('#ticket').toDataURL('image/png');
    document.body.append(link);
    link.click();
    link.remove();
  }
  render();
  scrollToCommunitySection();
};
