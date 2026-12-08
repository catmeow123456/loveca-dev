// The authenticated host passes just the selected report after the frame has loaded.
window.showAnnualReport = function (report, onLetterOpened) {
  const { platform, personal, calculatedAt, excludedCardCodes } = report;
  const day = new Date(Date.parse(calculatedAt) + 8 * 3600000).toISOString().slice(0, 10);
  const profile = personal?.data ?? { logs: [], saved: [] };
  const builds = profile.builds ?? {};
  document.querySelector('#cutoff').textContent =
    '统计至 ' + day.replaceAll('-', '.') + ' · 北京时间';
  window.openAnnualAlbum({
    ...platform,
    onLetterOpened,
    excludedCardCodes,
    name: personal?.name ?? '',
    reportEnd: day,
    platformOnly: !personal,
    profiles: { regular: profile },
    builds,
    deckSlots: Object.fromEntries(Object.entries(builds).map(([id, b]) => [id, b.slots])),
    personalPrints: new Map(Object.entries(profile.cards ?? {})),
    personalCardSheet: null,
    coverBlossom: 'assets/album-blossom.svg',
    cardBackArt: '/images/medium/back.webp',
    art: {
      ayumu: 'assets/ayumu.webp',
      kaho: 'assets/kaho.webp',
      kanon: 'assets/kanon-card.webp',
      honoka: 'assets/honoka-card.webp',
    },
    soundTracks: { cue: '/music/music-start.mp3', theme: '/music/event-menu-theme.mp3' },
  });
};
