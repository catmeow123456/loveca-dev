import { nightBackdrops, loadNight } from '../song-animation/live-songs/nightAssets';
import { sunnyTextures, loadSunny } from '../song-animation/live-songs/sunny/assets';
import { getLiveSongPresentation, showsPublicSong } from '@/lib/liveSong';
import { LiveSongPlayback } from '../song-animation/live-songs/LiveSongPlayback';
import { getSnowHalationPresentation } from '@/lib/snowHalation';
import { SnowHalationPlayback } from '../song-animation/snow-halation/SnowHalationPlayback';
import { getSetsushizuCannon } from '@/lib/setsushizuCannon';
import { SetsushizuPlayback } from './setsushizu/SetsushizuPlayback';
import { getSolitudeRain, solitudeRainPreloadUrls } from '@/lib/solitudeRain';
import { SolitudeRainPlayback } from '../song-animation/solitude-rain/SolitudeRainPlayback';
import { getMiraiReturn, miraiPreloadUrls } from '@/lib/miraiReturn';
import { MiraiReturnPlayback } from '../song-animation/mirai-return/MiraiReturnPlayback';
import { getRinaLiveSwapSource } from '@/lib/rinaLiveSwap';
import { RinaLivePlayback } from './rina-sec/RinaLivePlayback';
import { useCardEntranceBarrier, useWindowVisualEligibility } from '../BattleRuntime';
import { useTextPresentation } from '@/lib/appPresentation';
import { useCallback, useContext, useEffect, useLayoutEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { useGameStore } from '@/store/gameStore';
import { cardEntranceProfiles, getCardEntranceProfile } from '@/lib/cardEntranceProfiles';
import { EffectImageCache } from '@/lib/effectImageCache';
import { collectSpecialEffectImageUrls } from '@/lib/specialEffectPreload';
import { preloadEntranceProfiles } from '@/lib/cardEntrancePreload';
import { onEffectIdle } from '@/lib/effectIdle';
import { PortraitStandbyContext } from './PortraitCanvas';
import { PortraitStandby } from './portraitStandby';
import { warmSunsetReflections } from './kanata/sunsetField';
import { prepareLandingImpactTextures } from './landingImpactTextures';
import { entranceLoadingPlan, type EntranceLoadingPlan } from '@/lib/entranceLoadingPlan';
import { EffectLoadingContext } from '../EffectLoadingProvider';
import { getEntranceStageTarget, sameEntranceTarget } from '@/lib/cardEntranceLanding';
import { CardEntrancePlayback } from './CardEntrancePlayback';
import { RenRelay, type RenLanding } from './ren/RenRelay';
import { EntranceWaitNotice } from './EntranceWaitNotice';
import type { PlayerViewState } from '@game/online/types';
import { getDoubleRelaySources } from '@/lib/doubleRelayEntrance';
import { getWaitingReturnSource } from '@/lib/waitingReturnEntrance';
import {
  getAbilityTransferSource,
  getKahoRelaySource,
  type AbilityTransferSource,
} from '@/lib/ginkoFlowerTransfer';
import { AbilityTransferPlayback } from './AbilityTransferPlayback';
import { GinkoTransferNotice } from './GinkoTransferNotice';
import { getHonokaMemoryPresentation } from '@/lib/honokaMemoryPresentation';
import { HonokaMemoryPlayback } from './HonokaMemoryPlayback';
import { getShizukuRole } from '@/lib/shizukuRole';
import { ShizukuRolePlayback } from './ShizukuRolePlayback';
import './cardEntrance.css';
import { getBokuhikaPresentation, shouldPreloadBokuhika } from '@/lib/bokuhikaPresentation';
import { BokuhikaPlayback } from '../song-animation/BokuhikaPlayback';
import { bokuhikaImageUrls } from '../song-animation/bokuhikaAssets';
import { loadBokuhikaRenderer } from '../song-animation/bokuhikaLoading';
import { getIzumiReplaySource } from '@/lib/izumiReplay';
import { IzumiReplayPlayback } from './izumi-replay/IzumiReplayPlayback';

function usePreloadImages(cache: EffectImageCache, urls: readonly string[]) {
  const key = JSON.stringify(urls);
  useEffect(() => {
    const timer = setTimeout(() => cache.preload(JSON.parse(key)), 0);
    return () => clearTimeout(timer);
  }, [cache, key]);
}

export function CardEntranceLayer({
  enabled,
  opponentTableVisible,
}: {
  enabled: boolean;
  opponentTableVisible: boolean;
}) {
  const view = useGameStore((s) => s.playerViewState);
  if (!view) return null;
  // A pending receipt and its image caches must never survive a match or viewer change.
  return (
    <ViewerEntrances
      key={`${view.match.matchId}:${view.match.viewerSeat}`}
      view={view}
      enabled={enabled}
      opponentTableVisible={opponentTableVisible}
    />
  );
}

function ViewerEntrances({
  view,
  enabled,
  opponentTableVisible,
}: {
  view: PlayerViewState;
  enabled: boolean;
  opponentTableVisible: boolean;
}) {
  const wait = view.match.entrance;
  const { mode, paused, hidden } = useContext(EffectLoadingContext);
  const active = enabled && !hidden && !view.match.endInfo;
  // Keep independent queues for portraits, public faces and songs so one stalled image
  // can never occupy another effect's foreground slots.
  const [{ images, portraits, standby, downloaded, songImages, miraiImages, rainImages }] =
    useState(() => ({
      images: new EffectImageCache(),
      portraits: new EffectImageCache(),
      standby: new PortraitStandby(),
      downloaded: new Set<(typeof cardEntranceProfiles)[number]['loadArt']>(),
      songImages: new EffectImageCache(),
      miraiImages: new EffectImageCache(),
      rainImages: new EffectImageCache(),
    }));
  const speculate = active && !paused;
  const smart = speculate && mode === 'smart';
  // A content key avoids restarting on every snapshot/ACK. The board already gates eligible modes.
  const reduced = !!useReducedMotion();
  const preloadKey =
    speculate && !wait ? JSON.stringify(entranceLoadingPlan(view, mode, undefined, reduced)) : '';
  const [renLanding, setRenLanding] = useState<RenLanding | null>(null);
  const finishRen = useCallback(() => setRenLanding(null), []);
  const [notice, setNotice] = useState<{
    windowId: string;
    source: AbilityTransferSource;
  } | null>(null);
  const dismissNotice = useCallback(() => setNotice(null), []);
  const showNotice =
    enabled &&
    !view.match.endInfo &&
    notice &&
    (!wait || wait.id === notice.windowId) &&
    view.objects[notice.source.hostObjectId]?.hasTemporaryOnEnterAbility &&
    sameEntranceTarget(
      notice.source.target,
      getEntranceStageTarget(view, notice.source.hostObjectId)
    );
  if (notice && !showNotice) setNotice(null);
  const imagePath = useGameStore((s) => s.getCardImagePath);
  usePreloadImages(miraiImages, smart ? miraiPreloadUrls(view, imagePath) : []);
  usePreloadImages(rainImages, smart ? solitudeRainPreloadUrls(view) : []);
  const warmSong = smart && shouldPreloadBokuhika(view);
  const warmSunny = smart && !reduced && showsPublicSong(view, 'sunny');
  const warmBay = smart && !reduced && showsPublicSong(view, 'dreamer');
  const warmGalaxy =
    smart && !reduced && (showsPublicSong(view, 'door') || showsPublicSong(view, 'aurora'));
  const warmNight = warmBay || warmGalaxy || (smart && !reduced && showsPublicSong(view, 'glass'));
  useEffect(() => {
    if (warmNight)
      return onEffectIdle(() => {
        void loadNight().catch(() => {});
      });
  }, [warmNight]);
  usePreloadImages(songImages, [
    ...(warmBay ? [nightBackdrops.dreamer] : []),
    ...(warmGalaxy ? [nightBackdrops.door] : []),
    ...(warmSunny ? sunnyTextures : []),
    ...(warmSong ? bokuhikaImageUrls : []),
  ]);
  useEffect(() => {
    if (!warmSunny) return;
    return onEffectIdle(() => {
      void loadSunny()
        .then((m) => m.prepareSunny())
        .catch(() => {});
    });
  }, [warmSunny]);
  useEffect(() => {
    if (warmSong && !reduced) void loadBokuhikaRenderer();
  }, [warmSong, reduced]);
  usePreloadImages(images, smart ? collectSpecialEffectImageUrls(view, imagePath, reduced) : []);
  useEffect(
    () => () => {
      images.clear();
      songImages.clear();
      miraiImages.clear();
      rainImages.clear();
    },
    [active, images, songImages, miraiImages, rainImages]
  );
  useEffect(
    () => () => {
      portraits.clear();
      downloaded.clear();
    },
    [speculate, portraits, downloaded]
  );
  useEffect(() => () => standby.clear(), [standby, smart, reduced]);
  useEffect(() => {
    if (!preloadKey) return;
    const plan: EntranceLoadingPlan = JSON.parse(preloadKey);
    const first = plan.decode[0];
    // The viewfinder and the serving tray own their physical card renderers.
    const stage = smart && !reduced && first && first !== 'natsumi' && first !== 'izumi-bp9';
    standby.retain(stage ? first : undefined);
    if (!plan.immediate.length) return;
    let stopReflections: (() => void) | undefined;
    const stop = preloadEntranceProfiles(cardEntranceProfiles, reduced, {
      plan,
      portraits,
      downloaded,
      prepare: stage
        ? (profile, image, blink) => {
            standby.prepare(profile, image, blink);
            if (profile.id === 'kanata') stopReflections = warmSunsetReflections();
          }
        : undefined,
    });
    const stopImpact =
      !reduced && plan.decode.length
        ? onEffectIdle(() => {
            void prepareLandingImpactTextures();
          })
        : undefined;
    return () => {
      stop();
      standby.pause();
      stopReflections?.();
      stopImpact?.();
    };
  }, [preloadKey, portraits, downloaded, reduced, smart, standby]);
  // These siblings overlap while the receipt outlives the playback; their keys must differ.
  return (
    <PortraitStandbyContext.Provider value={standby}>
      {wait && !view.match.endInfo && (
        <SynchronizedEntrance
          key={`entrance:${wait.id}`}
          view={view}
          enabled={enabled}
          opponentTableVisible={opponentTableVisible}
          images={images}
          portraits={portraits}
          songImages={songImages}
          miraiImages={miraiImages}
          rainImages={rainImages}
          onTransferReceived={(source) => setNotice({ windowId: wait.id, source })}
          onRenLanded={setRenLanding}
          onDismissNotice={dismissNotice}
        />
      )}
      {renLanding && (
        <RenRelay
          landing={renLanding}
          view={view}
          enabled={enabled && !reduced}
          onDone={finishRen}
        />
      )}
      {showNotice && notice && (
        <GinkoTransferNotice
          key={`notice:${notice.windowId}`}
          source={notice.source}
          reduced={reduced}
          onDone={dismissNotice}
        />
      )}
    </PortraitStandbyContext.Provider>
  );
}

function SynchronizedEntrance({
  view,
  portraits,
  enabled,
  opponentTableVisible,
  images,
  songImages,
  miraiImages,
  rainImages,
  onTransferReceived,
  onRenLanded,
  onDismissNotice,
}: {
  view: PlayerViewState;
  portraits: EffectImageCache;
  enabled: boolean;
  opponentTableVisible: boolean;
  images: EffectImageCache;
  songImages: EffectImageCache;
  miraiImages: EffectImageCache;
  rainImages: EffectImageCache;
  onTransferReceived: (source: AbilityTransferSource) => void;
  onRenLanded: (landing: RenLanding) => void;
  onDismissNotice: () => void;
}) {
  const wait = view.match.entrance!;
  const textOnly = useTextPresentation();
  const playVisuals = useWindowVisualEligibility(wait.id, enabled);
  const viewerWaiting = wait.waitingSeats.includes(view.match.viewerSeat);
  const reduced = !!useReducedMotion();
  const [transfer] = useState(() =>
    getAbilityTransferSource(view, useGameStore.getState().getCardImagePath)
  );
  const [cannon] = useState(() =>
    getSetsushizuCannon(view, useGameStore.getState().getCardImagePath)
  );
  const [cannonDone, setCannonDone] = useState(false);
  const finishCannon = useCallback(() => setCannonDone(true), []);
  const activeCannon = playVisuals && viewerWaiting && !reduced && !cannonDone ? cannon : undefined;
  const [liveSong] = useState(() => getLiveSongPresentation(view));
  const [liveSongDone, setLiveSongDone] = useState(false);
  const finishLiveSong = useCallback(() => setLiveSongDone(true), []);
  const activeLiveSong = playVisuals && viewerWaiting && !liveSongDone ? liveSong : null;
  const [snow] = useState(() => getSnowHalationPresentation(view));
  const [snowDone, setSnowDone] = useState(false);
  const finishSnow = useCallback(() => setSnowDone(true), []);
  const activeSnow = playVisuals && viewerWaiting && !snowDone ? snow : null;
  const [rain] = useState(() => getSolitudeRain(view));
  const [rainDone, setRainDone] = useState(false);
  const activeRain = playVisuals && viewerWaiting && !rainDone ? rain : null;
  const [mirai] = useState(() => getMiraiReturn(view, useGameStore.getState().getCardImagePath));
  const [miraiDone, setMiraiDone] = useState(false);
  const activeMirai = playVisuals && viewerWaiting && !miraiDone ? mirai : null;
  const [song] = useState(() => getBokuhikaPresentation(view));
  const [songDone, setSongDone] = useState(false);
  const activeSong = playVisuals && viewerWaiting && !songDone ? song : null;
  const [rinaSwap] = useState(() =>
    getRinaLiveSwapSource(view, useGameStore.getState().getCardImagePath)
  );
  const [swapDone, setSwapDone] = useState(false);
  const activeSwap = playVisuals && viewerWaiting && !swapDone ? rinaSwap : undefined;
  const [memory] = useState(() =>
    getHonokaMemoryPresentation(view, useGameStore.getState().getCardImagePath)
  );
  const [role] = useState(() => getShizukuRole(view, useGameStore.getState().getCardImagePath));
  const [replay] = useState(() =>
    getIzumiReplaySource(view, useGameStore.getState().getCardImagePath)
  );
  const [replayDone, setReplayDone] = useState(false);
  const activeReplay =
    playVisuals &&
    viewerWaiting &&
    !replayDone &&
    replay &&
    !getCardEntranceProfile(replay.target.cardCode)
      ? replay
      : undefined;
  const [roleDone, setRoleDone] = useState(false);
  const activeRole = playVisuals && viewerWaiting && !roleDone ? role : undefined;
  // Snapshot only public, already-present stage cards. No historical event replay on mount.
  const [queue] = useState(() =>
    (wait.abilityTransfer ||
    wait.rinaLiveSwap ||
    wait.honokaMemory ||
    wait.shizukuRole ||
    wait.liveSong ||
    wait.snowHalationSuccess ||
    wait.bokuhikaSuccess ||
    wait.miraiReturn ||
    wait.setsushizuCannon ||
    wait.solitudeRain
      ? []
      : wait.objectIds
    ).flatMap((objectId) => {
      const target = getEntranceStageTarget(view, objectId);
      const profile = target && getCardEntranceProfile(target.cardCode);
      // Reduced motion leaves the printed card in its slot, without a flash of the cover.
      if (reduced && profile?.id === 'izumi-bp9') return [];
      return target && profile
        ? [
            {
              id: `${wait.id}:${objectId}`,
              target,
              profile,
              imagePath: useGameStore.getState().getCardImagePath(target.cardCode),
              izumiReplay: replay?.targetObjectId === objectId ? replay : undefined,
              kahoSource: getKahoRelaySource(
                view,
                objectId,
                useGameStore.getState().getCardImagePath
              ),
              waitingReturn: getWaitingReturnSource(
                view,
                objectId,
                useGameStore.getState().getCardImagePath
              ),
              relaySources: getDoubleRelaySources(
                view,
                objectId,
                useGameStore.getState().getCardImagePath
              ),
            },
          ]
        : [];
    })
  );
  const [index, setIndex] = useState(0);
  const [landedId, setLandedId] = useState<string | null>(null);
  const [releasedPreludeId, setReleasedPreludeId] = useState<string | null>(null);
  const [transferDone, setTransferDone] = useState(false);
  const [memoryDone, setMemoryDone] = useState(false);
  const activeMemory = playVisuals && viewerWaiting && !memoryDone ? memory : undefined;
  const activeTransfer = playVisuals && viewerWaiting && !transferDone ? transfer : undefined;
  const active = playVisuals && viewerWaiting ? queue[index] : undefined;
  const done =
    !active &&
    !activeTransfer &&
    !activeSwap &&
    !activeMemory &&
    !activeRole &&
    !activeSong &&
    !activeLiveSong &&
    !activeSnow &&
    !activeCannon &&
    !activeRain &&
    !activeMirai &&
    !activeReplay;

  useCardEntranceBarrier(view, done);

  useLayoutEffect(() => {
    const candidates = playVisuals && viewerWaiting && !reduced ? queue.slice(index) : [];
    const ids = candidates
      .filter((p) => p.id !== landedId)
      .flatMap((p) =>
        [
          p.target.objectId,
          ...p.relaySources.map((s) => s.objectId),
          ...(p.kahoSource && releasedPreludeId !== p.id ? [p.kahoSource.objectId] : []),
          ...(p.waitingReturn?.objectIds ?? []),
        ].map((objectId) => ({
          eventId: `entrance:${p.id}:${objectId}`,
          objectId,
          suppressDefaultMovement: true,
        }))
      );
    const store = useGameStore.getState();
    store.addBattleAnimationOcclusions(ids);
    return () => {
      for (const { eventId } of ids) store.removeBattleAnimationOcclusion(eventId);
    };
  }, [playVisuals, viewerWaiting, reduced, queue, index, landedId, releasedPreludeId]);

  useLayoutEffect(() => {
    if (!activeSwap || reduced) return;
    const store = useGameStore.getState();
    const eventId = `entrance:${wait.id}:rina-live`;
    store.addBattleAnimationOcclusions([
      { eventId, objectId: activeSwap.liveObjectId, suppressDefaultMovement: true },
    ]);
    return () => store.removeBattleAnimationOcclusion(eventId);
  }, [activeSwap, reduced, wait.id]);

  useLayoutEffect(() => {
    if (!activeReplay || reduced) return;
    const store = useGameStore.getState();
    const eventId = `entrance:${wait.id}:izumi-replay`;
    store.addBattleAnimationOcclusions([
      { eventId, objectId: activeReplay.targetObjectId, suppressDefaultMovement: true },
    ]);
    return () => store.removeBattleAnimationOcclusion(eventId);
  }, [activeReplay, reduced, wait.id]);

  if (textOnly) return null;
  return (
    <>
      <div className="absolute inset-0 z-[59]" aria-hidden="true" />
      {activeLiveSong ? (
        <LiveSongPlayback
          cue={activeLiveSong}
          songImages={songImages}
          images={images}
          reduced={reduced}
          onDone={finishLiveSong}
        />
      ) : activeSnow ? (
        <SnowHalationPlayback
          awards={activeSnow}
          afterglow={wait.snowHalationSuccess?.afterglow === true}
          reduced={reduced}
          onDone={finishSnow}
        />
      ) : activeCannon ? (
        <SetsushizuPlayback source={activeCannon} images={images} onDone={finishCannon} />
      ) : activeRain ? (
        <SolitudeRainPlayback
          source={activeRain}
          images={rainImages}
          reduced={reduced}
          onDone={() => setRainDone(true)}
        />
      ) : activeMirai ? (
        <MiraiReturnPlayback
          source={activeMirai}
          images={miraiImages}
          reduced={reduced}
          onDone={() => setMiraiDone(true)}
        />
      ) : activeReplay ? (
        <IzumiReplayPlayback
          source={activeReplay}
          images={images}
          reduced={reduced}
          onDone={() => setReplayDone(true)}
        />
      ) : activeSong ? (
        <BokuhikaPlayback
          images={songImages}
          contribution={activeSong}
          sourceObjectId={wait.bokuhikaSuccess?.sourceObjectId}
          reduced={reduced}
          onDone={() => setSongDone(true)}
        />
      ) : activeRole ? (
        <ShizukuRolePlayback
          source={activeRole}
          images={images}
          reduced={reduced}
          onDone={() => setRoleDone(true)}
        />
      ) : activeSwap ? (
        <RinaLivePlayback
          source={activeSwap}
          images={images}
          reduced={reduced}
          onDone={() => setSwapDone(true)}
        />
      ) : activeMemory ? (
        <HonokaMemoryPlayback
          presentation={activeMemory}
          images={images}
          reduced={reduced}
          onDone={() => setMemoryDone(true)}
        />
      ) : activeTransfer ? (
        <AbilityTransferPlayback
          source={activeTransfer}
          reduced={reduced}
          onReceived={() => onTransferReceived(activeTransfer)}
          onDismissNotice={onDismissNotice}
          onDone={() => setTransferDone(true)}
        />
      ) : active ? (
        <CardEntrancePlayback
          key={active.id}
          portraits={portraits}
          presentation={active}
          profile={active.profile}
          // A collapsed stage has no anchors for beams or ribbons. Omit the
          // prelude before loading its faces and start the public portrait once.
          relaySources={
            !opponentTableVisible &&
            active.relaySources.some((source) => source.side === 'opponent')
              ? undefined
              : active.relaySources
          }
          // Mobile closes the opponent drawer during an entrance. Keep the public
          // portrait, but don't start a return between two unmounted zones.
          waitingReturn={
            !opponentTableVisible && active.waitingReturn?.side === 'opponent'
              ? undefined
              : active.waitingReturn
          }
          kahoSource={active.kahoSource}
          izumiReplay={active.izumiReplay}
          onPreludeDone={() => setReleasedPreludeId(active.id)}
          reduced={reduced}
          onImpact={() => setLandedId(active.id)}
          onDone={(outcome) => {
            if (
              outcome === 'played' &&
              active.profile.id === 'ren' &&
              landedId === active.id &&
              !reduced
            ) {
              onRenLanded({
                before: view,
                host: active.target.objectId,
                epoch: useGameStore.getState().publicBattleLog.presentationEpoch,
              });
            }
            setIndex((current) => (current === index ? current + 1 : current));
          }}
        />
      ) : (
        <EntranceWaitNotice viewerWaiting={viewerWaiting} />
      )}
    </>
  );
}
