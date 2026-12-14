import type { ViewAnswer } from '../BoardGateway';

/**
 * The view to keep when an answer arrives: the one with the higher version. Answers can come back out
 * of order, and an old one must never put the table back where it was; on a tie the later arrival wins.
 */
export function newestView(current: ViewAnswer | null, incoming: ViewAnswer): ViewAnswer {
  return current !== null && current.version > incoming.version ? current : incoming;
}
