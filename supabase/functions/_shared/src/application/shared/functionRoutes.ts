// Generated from src/application/shared/functionRoutes.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
// The routes of each Edge Function, as `<function>/<route>`: what the browser asks for is what the function answers.

export type BoardRoute =
  | 'move'
  | 'search'
  | 'door'
  | 'edges'
  | 'fog'
  | 'view-as'
  | 'secrets'
  | 'secret-act'
  | 'create'
  | 'place'
  | 'place-many'
  | 'remove'
  | 'patch'
  | 'copy'
  | 'remove-copies'
  | 'disguise'
  | 'reveal'
  | 'bars'
  | 'border'
  | 'notice-dc'
  | 'ambient'
  | 'route'
  | 'activate'
  | 'go-to-map'
  | 'transfer'
  | 'gather';

export type CombatRoute = 'start' | 'act' | 'end-turn' | 'end' | 'hold' | 'view';

export type RestRoute = 'view' | 'preview' | 'apply' | 'spend' | 'cast' | 'needs' | 'sleep';

export type AssetsRoute = 'upload-url' | 'confirm-upload' | 'sign' | 'tidy' | 'delete-account';
