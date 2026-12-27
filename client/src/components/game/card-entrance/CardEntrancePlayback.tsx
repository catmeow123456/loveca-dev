import { RinaEntranceVisuals } from './rina-sec/RinaEntranceVisuals';
import { isShizukuSec } from '@game/shared/card-entrance';
import { ShizukuEntranceLight } from './ShizukuTheatre';
import { rinaSecTiming } from './rina-sec/rinaSecTimeline';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { CardEntranceProfile } from '@/lib/cardEntranceProfiles';
import { prepareEntranceAssets } from '@/lib/cardEntranceAssets';
import { entranceTimeline, entranceRemaining } from '@/lib/cardEntranceTimeline';
import { DoubleRelayFusion } from './DoubleRelayFusion';
import { GinkoNight, WaitingFlower } from './ginko/GinkoNight';
import { prepareGinkoPortrait } from './ginko/portrait';
import { ginkoFlowerTimeline } from '@/lib/ginkoFlowerTransfer';
import { doubleRelayTimeline, type DoubleRelaySource } from '@/lib/doubleRelayEntrance';
import { waitingReturnTimeline, type WaitingReturnSource } from '@/lib/waitingReturnEntrance';
import { getCardBackUrl } from '@/lib/imageService';
import { WaitingRoomReturn } from './WaitingRoomReturn';
import { CardEntrancePortrait } from './CardEntrancePortrait';
import { Reprise } from './reprise/Reprise';
import { getRepriseRole } from './reprise/roles';
import { prepareReprisePortrait } from './reprise/portrait';
import { RenPortrait } from './ren/RenPortrait';
import { SummerPortrait } from './summer/SummerPortrait';
import { isSummerProfile } from './summer/stage';
import { readLandingSite, type LandingLeadIn } from './landingSite';
import { CardLanding, type LandingPresentation } from './CardLanding';
import { useGameStore } from '@/store/gameStore';
import { getEntranceStageTarget, sameEntranceTarget } from '@/lib/cardEntranceLanding';
import { izumiReplayTiming, type IzumiReplaySource } from '@/lib/izumiReplay';
import { IzumiReplayPrelude } from './izumi-replay/IzumiReplayPrelude';

const NO_RELAY_SOURCES: readonly DoubleRelaySource[] = [];

/** One cancellable resource preparation and one clock for portrait, landing and completion. */
export function CardEntrancePlayback({
  presentation,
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
  const reprise = !reduced ? getRepriseRole(profile.id) : null;
  const rina = profile.id === 'rina';
  const [foldedRelay, setFoldedRelay] = useState(false);
  const fusion = !reduced && !foldedRelay && relaySources.length === 2;
  const returning = !reduced && !!waitingReturn;
  const ginko = profile.id === 'ginko' && !reduced;
  const kahoRelay = ginko && !!kahoSource;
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
        repriseRig?: ReturnType<typeof prepareReprisePortrait>;
        ginkoRig?: ReturnType<typeof prepareGinkoPortrait>;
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
      request.preludeUrls
    )
      .then((assets) => {
        if (controller.signal.aborted) return;
        const ginkoRig =
          ginko && assets.card
            ? prepareGinkoPortrait(assets.portrait, request.profile, kahoRelay, controller.signal)
            : undefined;
        const repriseRig =
          reprise && assets.card
            ? prepareReprisePortrait(
                reprise,
                request.profile,
                assets.portrait,
                assets.blink,
                controller.signal
              )
            : undefined;
        setLoaded({ request, ...assets, ginkoRig, repriseRig, startedAt: performance.now() });
      })
      .catch(() => {
        if (!controller.signal.aborted) done.current();
      });
    return () => controller.abort();
  }, [request, sourceValid, ginko, kahoRelay, reprise]);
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
  const summer = isSummerProfile(profile) ? profile : null;
  const leadIn =
    ready?.card &&
    !reduced &&
    (profile.id === 'ren' || summer || ready.ginkoRig || ready.repriseRig)
      ? {
          presentation,
          image: ready.portrait,
          blink: ready.blink,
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
      {fusion && !returning && !ready?.repriseRig && (
        <DoubleRelayFusion
          sources={relaySources}
          cardPath={presentation.imagePath}
          startedAt={ready?.startedAt ?? null}
          onInvalid={() => {
            // A folded phone has no opponent slots. Keep the public portrait,
            // without a guessed ribbon origin or an empty 1.22 s prelude.
            if (
              reprise === 'duo' &&
              relaySources.every((s) => s.side === 'opponent') &&
              !readLandingSite(presentation.target, true)
            ) {
              setFoldedRelay(true);
            } else done.current();
          }}
        />
      )}
      {ready && isShizukuSec(presentation.target.cardCode) && (
        <ShizukuEntranceLight startedAt={ready.startedAt + portraitOffset} reduced={reduced} />
      )}
      {ready &&
        (rina ? (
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
            {!leadIn && (
              <CardEntrancePortrait
                profile={profile}
                image={ready.portrait}
                blinkImage={ready.blink}
                startedAt={ready.startedAt + portraitOffset}
                reduced={reduced}
                onDone={onDone}
              />
            )}
            {!reduced && (
              <CardLanding
                leadInRef={leadIn ? leadInRef : undefined}
                presentation={presentation}
                startedAt={ready.startedAt + portraitOffset}
                onImpact={onImpact}
                onDone={onDone}
              />
            )}
            {leadIn &&
              (reprise && ready.repriseRig ? (
                <Reprise
                  {...leadIn}
                  leadInRef={leadInRef}
                  profile={profile}
                  id={reprise}
                  backdrop={ready.backdrop}
                  takeRig={ready.repriseRig}
                  sources={fusion ? relaySources : NO_RELAY_SOURCES}
                />
              ) : ready.ginkoRig ? (
                <GinkoNight
                  {...leadIn}
                  leadInRef={leadInRef}
                  profile={profile}
                  takeRig={ready.ginkoRig}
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
