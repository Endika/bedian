import type { Cell } from '../../src/domain/board/edges';
import type { WalkStore } from '../../src/server/board/ports';

export type FakeWalkStore = Pick<WalkStore, 'memories' | 'setRoute'> & {
  /** The route of each token that has one. */
  routes: Map<string, Cell[]>;
  /** Makes the next writes of a route fail like this, until it is cleared with null. */
  failWith(error: 'not_found' | 'unavailable' | null): void;
};

/** The routes of a board in memory, as the walk store keeps them. */
export function createFakeWalkStore(): FakeWalkStore {
  const routes = new Map<string, Cell[]>();
  let failure: 'not_found' | 'unavailable' | null = null;
  return {
    routes,
    failWith: (error) => {
      failure = error;
    },
    async memories() {
      const home = { x: 0, y: 0 };
      return [...routes].map(([tokenId, route]) => ({ tokenId, home, last: home, route, leg: 0 }));
    },
    async setRoute(_boardId, tokenId, route) {
      if (failure) return { ok: false, error: failure };
      if (route === null) routes.delete(tokenId);
      else
        routes.set(
          tokenId,
          route.map(({ x, y }) => ({ x, y })),
        );
      return { ok: true };
    },
  };
}
