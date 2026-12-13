/** The header the local game master bridge asks for besides the person's JWT. */
export const BRIDGE_TOKEN_HEADER = 'X-Bridge-Token';

/** Where the dev server hands the bridge's token to the page. */
export const BRIDGE_TOKEN_PATH = '/__gm-bridge/token';

export const DEFAULT_BRIDGE_URL = 'http://127.0.0.1:8787';
