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

/** A plan seen whole stays clear of the bars and the inspector. */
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

  // A plan fitted whole is refitted when the inspector opens or closes, so it never hides under it; a stroke in progress delays this.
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
