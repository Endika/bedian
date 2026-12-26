import type { ViewAnswer } from '../BoardGateway';

/** Answers can arrive out of order; on a tie the later one wins. */
export function newestView(current: ViewAnswer | null, incoming: ViewAnswer): ViewAnswer {
  return current !== null && current.version > incoming.version ? current : incoming;
}
