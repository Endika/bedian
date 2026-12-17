import type { GameLogGateway } from '../../src/application/gamelog/GameLogGateway';

export type FakeGameLog = GameLogGateway & {
  /** What `exportMine` hands over. */
  mine: object[];
};

export function createFakeGameLog(): FakeGameLog {
  const fake: FakeGameLog = {
    mine: [],
    exportMine: async () => ({ ok: true, value: fake.mine }),
  };
  return fake;
}
