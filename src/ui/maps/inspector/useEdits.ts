import { useEffect, useState } from 'preact/hooks';
import type { GridMap } from '../../../domain/board/GridMap';

/** What a field hands over when the person is done: nothing when the map took it, or why it did not. */
export type Refusal = string | null;

export type FormProps = { map: GridMap; id: string; onApply(map: GridMap): void };

export type Edits = {
  notice: Refusal;
  refuse(why: Refusal): Refusal;
  /** Puts the changed map in place. One left as it was is a refusal, if the person had `wanted` a change. */
  put(changed: GridMap, wanted: boolean): Refusal;
};

export const differs = <T extends object>(current: T, patch: Partial<T>): boolean =>
  (Object.keys(patch) as (keyof T)[]).some((key) => current[key] !== patch[key]);

export function useEdits({ map, id, onApply }: FormProps, refusal: string): Edits {
  const [notice, setNotice] = useState<Refusal>(null);
  useEffect(() => setNotice(null), [id]);
  const refuse = (why: Refusal): Refusal => {
    setNotice(why);
    return why;
  };
  return {
    notice,
    refuse,
    put(changed, wanted) {
      if (changed !== map) onApply(changed);
      return refuse(changed === map && wanted ? refusal : null);
    },
  };
}
