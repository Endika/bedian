// Generated from src/domain/shared/hexColor.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
const HEX_COLOR = /^#[0-9a-f]{6}$/;

/** As the database accepts and a colour picker gives it. */
export const isHexColor = (value: unknown): value is string =>
  typeof value === 'string' && HEX_COLOR.test(value);
