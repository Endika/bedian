/** The header the local game master bridge asks for besides the person's JWT. */
// Stryker disable next-line StringLiteral: equivalent, vite.config loads this module to build the dev plugin, before any mutant is active, so a mutated constant is never the one a test sees; bridgeGm.test pins the value
export const BRIDGE_TOKEN_HEADER = 'X-Bridge-Token';

/** Where the dev server hands the bridge's token to the page. */
// Stryker disable next-line StringLiteral: equivalent, loaded by vite.config before any mutant is active; bridgeGm.test pins the value
export const BRIDGE_TOKEN_PATH = '/__gm-bridge/token';

// Stryker disable next-line StringLiteral: equivalent, loaded by vite.config before any mutant is active; bridgeGm.test pins the value
export const DEFAULT_BRIDGE_URL = 'http://127.0.0.1:8787';

/** Where the bridge lists the model calls it made (`GET`) and forgets them (`DELETE`). */
// Stryker disable next-line StringLiteral: equivalent, loaded by vite.config before any mutant is active; callsEndpoint.test asks for the literal path
export const BRIDGE_CALLS_PATH = '/calls';
