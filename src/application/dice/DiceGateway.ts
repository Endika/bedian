import type { RollMessage, RollSecret, RollVisibility } from './RollMessage';

export type DiceError =
  | 'invalid_request'
  | 'invalid_spec'
  | 'physical_disabled'
  | 'wrong_dice_count'
  | 'face_out_of_range'
  | 'not_member'
  | 'forbidden'
  | 'conflict'
  | 'rate_limited'
  | 'campaign_full'
  | 'network'
  | 'unknown';

export const TABLE_LOG_LIMIT = 50;

export type DiceResult<T> = { ok: true; value: T } | { ok: false; error: DiceError };

export type RollRequest = {
  campaignId: string;
  /** The server checks it. */
  spec: string;
  purpose: string;
  /** Reused on every retry: the same key never rolls twice. */
  requestKey: string;
  /** `gm` only for a gm, `self` for any member; a hidden roll comes back sealed. */
  visibility: RollVisibility;
  /** In notation order, for real dice; the server checks them. Physical rolls are always public. */
  faces?: readonly number[];
};

/** Rolled only on the server: no connection, no roll. */
export type DiceGateway = {
  roll(request: RollRequest): Promise<DiceResult<RollMessage>>;
  /** Revealing again changes nothing. */
  reveal(rollId: string): Promise<DiceResult<RollMessage>>;
  /** The gm reads a gm roll's, the roller a self roll's. */
  readSecret(rollId: string): Promise<DiceResult<RollSecret | null>>;
  /** Hidden rolls stay sealed until revealed; none for a table the person is not in. */
  listTable(campaignId: string): Promise<DiceResult<readonly RollMessage[]>>;
  /** By user id, only for members; rolls do not carry it. Anyone missing rolls the default die. */
  tableDieColors(campaignId: string): Promise<DiceResult<Readonly<Record<string, string>>>>;
  exportMine(): Promise<DiceResult<readonly RollMessage[]>>;
  exportSecretsMine(): Promise<DiceResult<readonly RollSecret[]>>;
};
