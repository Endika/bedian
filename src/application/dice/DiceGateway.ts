import type { RollMessage } from './RollMessage';

export type DiceError =
  | 'invalid_request'
  | 'invalid_spec'
  | 'not_member'
  | 'conflict'
  | 'rate_limited'
  | 'campaign_full'
  | 'network'
  | 'unknown';

export type DiceResult<T> = { ok: true; value: T } | { ok: false; error: DiceError };

export type RollRequest = {
  campaignId: string;
  /** Dice notation such as `2d20kh1+5>=15`; the server checks it. */
  spec: string;
  purpose: string;
  /** Made when the button is pressed and reused in every retry: the same key never rolls twice. */
  requestKey: string;
};

/**
 * Dice are rolled on the server, never here: without a connection there is no roll. The result
 * comes from the server alone, whatever the request says.
 */
export type DiceGateway = {
  roll(request: RollRequest): Promise<DiceResult<RollMessage>>;
  /** Every roll the person made, for the export of their data. */
  exportMine(): Promise<DiceResult<readonly RollMessage[]>>;
};
