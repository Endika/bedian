import { BASE_PATH } from '../navigation/paths';

/** The message stays out: it may quote what a person wrote. */
export type CrashReport = {
  name: string;
  frames: readonly string[];
  /** Without the ids of its address. */
  page: string;
};

const MAX_FRAMES = 5;
/** An app script in a stack line, as browsers write it. */
const FRAME = /\/([\w.-]+\.(?:js|tsx?))(?:\?[^:\s)]*)?:(\d+):(\d+)\)?$/;
/** A word of the app; anything else is an id or typed text. */
const WORD = /^[a-z]+(?:-[a-z]+)*$/;

function framesOf(stack: string, origin: string): string[] {
  return stack
    .split('\n')
    .filter((line) => line.includes(`${origin}${BASE_PATH}/`))
    .flatMap((line) => FRAME.exec(line)?.slice(1).join(':') ?? [])
    .slice(0, MAX_FRAMES);
}

const pageOf = (path: string): string =>
  path
    .split('/')
    .map((part) => (part === '' || WORD.test(part) ? part : ':id'))
    .join('/');

/** Null for an error not from the app's code. */
export function crashReport(
  error: unknown,
  { origin, pathname }: { origin: string; pathname: string },
): CrashReport | null {
  if (!(error instanceof Error) || !error.stack) return null;
  const frames = framesOf(error.stack, origin);
  return frames.length === 0 ? null : { name: error.name, frames, page: pageOf(pathname) };
}
