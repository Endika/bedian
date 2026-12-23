import type { RefObject } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  fitView,
  type Inset,
  joinInsets,
  NO_INSET,
  type Size,
  type View,
  wholeInSight,
} from '../../../application/board/editor/viewport';
import type { GridMap } from '../../../domain/board/GridMap';
import { FIRST_VIEW } from '../MapCanvas';
import { chromeInset, inspectorInset } from './insets';

type Options = {
  stage: RefObject<HTMLDivElement | null>;
  shown: GridMap;
  inspectorOpen: boolean;
  stroking: boolean;
};

/** Where the plan is on the screen, always clear of the bars and the inspector when it is seen whole. */
export function usePlanView({ stage, shown, inspectorOpen, stroking }: Options) {
  const [view, setView] = useState<View>(FIRST_VIEW);
  const [screen, setScreen] = useState<Size>({ width: 1280, height: 800 });
  const wasOpen = useRef(inspectorOpen);
  const inspectorRoom = useRef<Inset>(NO_INSET);

  useLayoutEffect(() => {
    const element = stage.current as HTMLDivElement;
    const place = () =>
      element.style.setProperty(
        '--stage-top',
        `${element.getBoundingClientRect().top + window.scrollY}px`,
      );
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, []);

  // When the inspector opens or closes while the whole plan is in sight, the plan is fitted again to the
  // room left, so that it never hides under the inspector and takes the room back when it closes; a
  // stroke in progress is left alone, and the fit waits for it to end.
  useLayoutEffect(() => {
    if (wasOpen.current === inspectorOpen || stroking) return;
    wasOpen.current = inspectorOpen;
    const element = stage.current as HTMLDivElement;
    if (inspectorOpen) inspectorRoom.current = inspectorInset(element);
    const chrome = chromeInset(element);
    const room = joinInsets(chrome, inspectorRoom.current);
    const [before, after] = inspectorOpen ? [chrome, room] : [room, chrome];
    if (room !== chrome && wholeInSight(view, shown, screen, before)) {
      setView(fitView(shown, screen, after));
    }
  }, [inspectorOpen, stroking]);

  return {
    view,
    setView,
    screen,
    setScreen,
    fitInset(): Inset {
      const element = stage.current as HTMLDivElement;
      return joinInsets(chromeInset(element), inspectorInset(element));
    },
  };
}
