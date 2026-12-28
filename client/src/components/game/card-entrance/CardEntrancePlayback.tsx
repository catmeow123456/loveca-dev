import { RinaEntranceVisuals } from './rina-sec/RinaEntranceVisuals';
import { isShizukuSec } from '@game/shared/card-entrance';
import { ShizukuEntranceLight } from './ShizukuTheatre';
import { rinaSecTiming } from './rina-sec/rinaSecTimeline';
import {
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import type { CardEntranceProfile } from '@/lib/cardEntranceProfiles';
import { prepareEntranceAssets } from '@/lib/cardEntranceAssets';
import type { EffectImageCache } from '@/lib/effectImageCache';
import { entranceTimeline, entranceRemaining } from '@/lib/cardEntranceTimeline';
import { DoubleRelayFusion } from './DoubleRelayFusion';
import { GinkoNight, WaitingFlower } from './ginko/GinkoNight';
import { PortraitStandbyContext } from './PortraitCanvas';
import { prepareScenePortrait, type TakeScenePortrait } from './scenePortrait';
import { ginkoFlowerTimeline } from '@/lib/ginkoFlowerTransfer';
import { doubleRelayTimeline, type DoubleRelaySource } from '@/lib/doubleRelayEntrance';
import { waitingReturnTimeline, type WaitingReturnSource } from '@/lib/waitingReturnEntrance';
import { getCardBackUrl } from '@/lib/imageService';
import { WaitingRoomReturn } from './WaitingRoomReturn';
import { NatsumiViewfinder } from './natsumi/NatsumiViewfinder';
import { DinerEntrance } from './diner/DinerEntrance';
import { MiaSummer } from './mia/MiaSummer';
import { KanataSunset } from './kanata/KanataSunset';
import { ScenicPortrait } from './scenic/ScenicPortrait';
import { isScenicPortrait } from './scenic/motion';
import { CardEntrancePortrait } from './CardEntrancePortrait';
import { Reprise } from './reprise/Reprise';
import { getRepriseRole } from './reprise/roles';
import { RenPortrait } from './ren/RenPortrait';
import { SummerPortrait } from './summer/SummerPortrait';
import { isSummerProfile } from './summer/stage';
import type { LandingLeadIn } from './landingSite';
import { CardLanding, type LandingPresentation } from './CardLanding';
import { useGameStore } from '@/store/gameStore';
import { getEntranceStageTarget, sameEntranceTarget } from '@/lib/cardEntranceLanding';
import { izumiReplayTiming, type IzumiReplaySource } from '@/lib/izumiReplay';
import { IzumiReplayPrelude } from './izumi-replay/IzumiReplayPrelude';

const NO_RELAY_SOURCES: readonly DoubleRelaySource[] = [];

/** One cancellable resource preparation and one clock for portrait, landing and completion. */
export function CardEntrancePlayback({
  presentation,
  portraits,
  profile,
  reduced,
  relaySources = NO_RELAY_SOURCES,
  waitingReturn,
  kahoSource,
  izumiReplay,
  onPreludeDone,
  onImpact,
  onDone,
}: {
  presentation: LandingPresentation;
  portraits: EffectImageCache;
  profile: CardEntranceProfile;
  reduced: boolean;
  relaySources?: readonly DoubleRelaySource[];
  waitingReturn?: WaitingReturnSource;
  kahoSource?: DoubleRelaySource;
  izumiReplay?: IzumiReplaySource;
  onPreludeDone?: () => void;
  onImpact: () => void;
  onDone: (outcome?: 'played') => void;
}) {
  const standby = useContext(PortraitStandbyContext);
  const reprise = !reduced ? getRepriseRole(profile.id) : null;
  const rina = profile.id === 'rina';
  const sunset = profile.id === 'kanata' && !reduced;
  const mia = profile.id === 'mia' && !reduced;
  const viewfinder = profile.id === 'natsumi' && !reduced;
  const diner = profile.id === 'izumi-bp9' && !reduced;
  const scenic = !reduced && isScenicPortrait(profile.id) ? profile.id : null;
  const fusion = !reduced && relaySources.length === 2;
  const returning = !reduced && !!waitingReturn;
  const ginko = profile.id === 'ginko' && !reduced;
  const kahoRelay = ginko && !!kahoSource;
  const summer = isSummerProfile(profile) ? profile : null;
  const hasScene = !!(ginko || reprise || summer || profile.id === 'ren');
  const replaying = !reduced && !!izumiReplay;
  const portraitOffset = replaying
    ? izumiReplayTiming.portraitAt
    : rina
      ? rinaSecTiming.portraitAt
      : kahoRelay
        ? ginkoFlowerTimeline.relay.portraitAt
        : returning
          ? waitingReturnTimeline.portraitAt
          : fusion
            ? doubleRelayTimeline.portraitAt
            : 0;
  const done = useRef(onDone);
  useLayoutEffect(() => {
    done.current = onDone;
  }, [onDone]);
  const leadInRef = useRef<LandingLeadIn>(null);
  const sourceValid = useGameStore((state) =>
    sameEntranceTarget(
      presentation.target,
      state.playerViewState
        ? getEntranceStageTarget(state.playerViewState, presentation.target.objectId)
        : null
    )
  );
  useEffect(() => {
    if (!sourceValid) done.current();
  }, [sourceValid]);
  // Never let a freshly enabled flight borrow images from the reduced-motion pass.
  const request = useMemo(
    () => ({
      profile,
      cardUrl: reduced ? null : presentation.imagePath,
      preludeUrls: replaying
        ? [izumiReplay.imagePath, ...(izumiReplay.hostImagePath ? [izumiReplay.hostImagePath] : [])]
        : kahoRelay
          ? [kahoSource.imagePath]
          : returning
            ? [...waitingReturn.facePaths, getCardBackUrl()]
            : fusion
              ? relaySources.map((s) => s.imagePath)
              : [],
    }),
    [
      profile,
      presentation.imagePath,
      reduced,
      fusion,
      relaySources,
      returning,
      waitingReturn,
      kahoRelay,
      kahoSource,
      replaying,
      izumiReplay,
    ]
  );
  const [loaded, setLoaded] = useState<
    | (Awaited<ReturnType<typeof prepareEntranceAssets>> & {
        request: typeof request;
        startedAt: number;
        takeRig?: TakeScenePortrait;
      })
    | null
  >(null);
  const ready = sourceValid && loaded?.request === request ? loaded : null;
  useEffect(() => {
    if (!sourceValid) return;
    const controller = new AbortController();
    prepareEntranceAssets(
      request.profile,
      request.cardUrl,
      controller.signal,
      undefined,
      request.preludeUrls,
      portraits,
      reduced
    )
      .then((assets) => {
        if (controller.signal.aborted) return;
        const takeRig =
          hasScene && assets.card
            ? prepareScenePortrait(
                standby,
                request.profile,
                assets.portrait,
                assets.blink,
                controller.signal,
                kahoRelay
              )
            : undefined;
        setLoaded({ request, ...assets, takeRig, startedAt: performance.now() });
      })
      .catch(() => {
        if (!controller.signal.aborted) done.current();
      });
    return () => controller.abort();
  }, [request, sourceValid, portraits, reduced, hasScene, standby, kahoRelay]);
  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(
      () => done.current('played'),
      entranceRemaining(
        ready.startedAt,
        reduced ? entranceTimeline.reduced : portraitOffset + entranceTimeline.total
      )
    );
    return () => window.clearTimeout(timer);
  }, [ready, reduced, portraitOffset]);
  // These portraits form the physical card on the landing element itself.
  // CardLanding mounts first and remains the sole owner of flight and impact.
  const leadIn =
    ready?.takeRig && !reduced
      ? {
          presentation,
          image: ready.portrait,
          takeRig: ready.takeRig,
          startedAt: ready.startedAt + portraitOffset,
          onDone,
        }
      : null;
  return (
    <div
      className="card-entrance-presentation"
      data-profile={profile.id}
      data-phase={ready ? 'playing' : 'loading'}
      data-shizuku-sec={isShizukuSec(presentation.target.cardCode) || undefined}
      data-double-relay={fusion || undefined}
      data-kaho-relay={kahoRelay || undefined}
      style={
        {
          '--entrance-art-center': profile.center,
          '--entrance-mobile-height': profile.mobileHeight,
          '--entrance-desktop-height': profile.desktopHeight,
          '--entrance-mobile-top': profile.mobileTop,
          '--entrance-art-mask': profile.artMask,
          '--entrance-light': profile.light,
        } as CSSProperties
      }
    >
      {replaying && (
        <IzumiReplayPrelude
          source={izumiReplay}
          startedAt={ready?.startedAt ?? null}
          portrait
          reduced={false}
          onDone={() => {}}
          onInvalid={() => done.current()}
        />
      )}
      {kahoRelay && !ready && <WaitingFlower source={kahoSource} />}
      {returning && (
        <WaitingRoomReturn
          source={waitingReturn}
          startedAt={ready?.startedAt ?? null}
          onInvalid={() => done.current()}
        />
      )}
      {fusion && !returning && !(reprise && ready?.takeRig) && (
        <DoubleRelayFusion
          sources={relaySources}
          cardPath={presentation.imagePath}
          startedAt={ready?.startedAt ?? null}
          onInvalid={() => done.current()}
        />
      )}
      {ready && isShizukuSec(presentation.target.cardCode) && (
        <ShizukuEntranceLight startedAt={ready.startedAt + portraitOffset} reduced={reduced} />
      )}
      {ready &&
        (rina && !leadIn ? (
          <RinaEntranceVisuals
            target={presentation.target}
            profile={profile}
            ready={ready}
            reduced={reduced}
            onImpact={onImpact}
            onDone={onDone}
          />
        ) : (
          <>
            {diner ? (
              <DinerEntrance
                lid={ready.portrait}
                backdrop={ready.backdrop}
                name={profile.name}
                startedAt={ready.startedAt + portraitOffset}
                target={presentation.target}
                leadInRef={leadInRef}
                onDone={onDone}
              />
            ) : viewfinder ? (
              <NatsumiViewfinder
                image={ready.portrait}
                name={profile.name}
                startedAt={ready.startedAt + portraitOffset}
                target={presentation.target}
                leadInRef={leadInRef}
                onDone={onDone}
              />
            ) : scenic ? (
              <ScenicPortrait
                id={scenic}
                afterFusion={fusion && !returning}
                profile={profile}
                image={ready.portrait}
                blink={ready.blink}
                startedAt={ready.startedAt + portraitOffset}
                target={presentation.target}
                leadInRef={leadInRef}
                onDone={onDone}
              />
            ) : mia && ready.card ? (
              <MiaSummer
                profile={profile}
                image={ready.portrait}
                print={ready.card}
                target={presentation.target}
                leadInRef={leadInRef}
                startedAt={ready.startedAt + portraitOffset}
                hasReturn={returning}
                onDone={onDone}
              />
            ) : sunset ? (
              <KanataSunset
                profile={profile}
                image={ready.portrait}
                blinkImage={ready.blink}
                startedAt={ready.startedAt + portraitOffset}
                target={presentation.target}
                leadInRef={leadInRef}
                onDone={onDone}
              />
            ) : (
              !leadIn && (
                <CardEntrancePortrait
                  profile={profile}
                  image={ready.portrait}
                  blinkImage={ready.blink}
                  startedAt={ready.startedAt + portraitOffset}
                  reduced={reduced}
                  onDone={onDone}
                />
              )
            )}
            {!reduced && (
              <CardLanding
                leadInRef={
                  diner || viewfinder || scenic || sunset || mia || leadIn ? leadInRef : undefined
                }
                presentation={presentation}
                startedAt={ready.startedAt + portraitOffset}
                onImpact={onImpact}
                onDone={onDone}
              />
            )}
            {leadIn &&
              (reprise ? (
                <Reprise
                  {...leadIn}
                  leadInRef={leadInRef}
                  profile={profile}
                  id={reprise}
                  backdrop={ready.backdrop}
                  sources={fusion ? relaySources : NO_RELAY_SOURCES}
                />
              ) : ginko ? (
                <GinkoNight
                  {...leadIn}
                  leadInRef={leadInRef}
                  profile={profile}
                  backdrop={ready.backdrop}
                  relay={kahoSource}
                  onPreludeDone={onPreludeDone}
                />
              ) : summer ? (
                <SummerPortrait
                  {...leadIn}
                  leadInRef={leadInRef}
                  profile={summer}
                  backdrop={ready.backdrop}
                />
              ) : (
                <RenPortrait {...leadIn} leadInRef={leadInRef} profile={profile} />
              ))}
          </>
        ))}
      <button
        className="card-entrance-skip"
        onClick={(e) => {
          e.stopPropagation();
          onDone();
        }}
      >
        跳过演出
      </button>
    </div>
  );
}
