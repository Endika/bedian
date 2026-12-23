import { BASE_PATH } from '../navigation/paths';

/** Where an error of the web came from. Its message stays out, as it may quote what a person wrote. */
export type CrashReport = {
  name: string;
  /** The places of the code it went through, the nearest first. */
  frames: readonly string[];
  /** The page, without the ids of its address. */
  page: string;
};

const MAX_FRAMES = 5;
/** A script of the app in a line of a stack, in the ways that the browsers write it. */
const FRAME = /\/([\w.-]+\.(?:js|tsx?))(?:\?[^:\s)]*)?:(\d+):(\d+)\)?$/;
/** The part of an address that is a word of the app; anything else is an id or something typed. */
const WORD = /^[a-z]+(?:-[a-z]+)*$/;

function framesOf(stack: string, origin: string): string[] {
  return stack
    .split('\n')
    .filter((line) => line.includes(`${origin}${BASE_PATH}/`))
    .flatMap((line) => {
      const found = FRAME.exec(line);
      return found ? [found.slice(1).join(':')] : [];
    })
    .slice(0, MAX_FRAMES);
}

const pageOf = (path: string): string =>
  path
    .split('/')
    .map((part) => (part === '' || WORD.test(part) ? part : ':id'))
    .join('/');

/** What is told of an error, or null for one that did not come from the code of the app. */
export function crashReport(
  error: unknown,
  { origin, pathname }: { origin: string; pathname: string },
): CrashReport | null {
  if (!(error instanceof Error)) return null;
  const frames = framesOf(error.stack ?? '', origin);
  return frames.length === 0 ? null : { name: error.name, frames, page: pageOf(pathname) };
}
