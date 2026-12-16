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

/** How many rolls of a table `listTable` returns at most. */
export const TABLE_LOG_LIMIT = 50;

export type DiceResult<T> = { ok: true; value: T } | { ok: false; error: DiceError };

export type RollRequest = {
  campaignId: string;
  /** Dice notation such as `2d20kh1+5>=15`; the server checks it. */
  spec: string;
  purpose: string;
  /** Made when the button is pressed and reused in every retry: the same key never rolls twice. */
  requestKey: string;
  /** `gm` is only for a gm; `self` is for any member. A hidden roll comes back sealed. */
  visibility: RollVisibility;
  /**
   * What each die showed, in the order of the notation, for a roll made with real dice. The server
   * checks every face and works out the result; a physical roll is always public.
   */
  faces?: readonly number[];
};

/**
 * Dice are rolled on the server, never here: without a connection there is no roll. The result
 * comes from the server alone, whatever the request says.
 */
export type DiceGateway = {
  roll(request: RollRequest): Promise<DiceResult<RollMessage>>;
  /** A gm reveals a gm roll: its result and salt become public. Revealing again changes nothing. */
  reveal(rollId: string): Promise<DiceResult<RollMessage>>;
  /** The secret of a hidden roll, if this person may read it (the gm for a gm roll, the roller for a self roll). */
  readSecret(rollId: string): Promise<DiceResult<RollSecret | null>>;
  /**
   * The latest rolls of a table, newest first, as the person may read them: public rolls with their
   * result, hidden ones sealed until a gm reveals them. A table the person is not in gives none.
   */
  listTable(campaignId: string): Promise<DiceResult<readonly RollMessage[]>>;
  /**
   * The colour id each person of the table chose for their dice, by user id: only those who chose
   * one, and only if this person sits at the table. The roll does not carry it, so the table asks
   * for it with the log. Anyone missing, and an old database that has no such call, roll the default die.
   */
  tableDieColors(campaignId: string): Promise<DiceResult<Readonly<Record<string, string>>>>;
  /** Every roll the person made, for the export of their data. */
  exportMine(): Promise<DiceResult<readonly RollMessage[]>>;
  /** The secrets of the hidden rolls the person made, for the export of their data. */
  exportSecretsMine(): Promise<DiceResult<readonly RollSecret[]>>;
};
