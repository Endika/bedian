import type { ComponentType } from 'preact';
import { Account } from './pages/account/Account';
import { Catalog } from './pages/Catalog';
import { ForgotPassword } from './pages/ForgotPassword';
import { Home } from './pages/Home';
import { NotFound } from './pages/NotFound';
import { PlayRedirect } from './pages/PlayRedirect';
import { Privacy } from './pages/Privacy';
import { ResetPassword } from './pages/ResetPassword';
import { SignIn } from './pages/SignIn';
import { staleChunkReload } from './staleChunk';

const Credits = staleChunkReload.lazyPage(() =>
  import('./pages/Credits').then((module) => module.Credits),
);
const Opinions = staleChunkReload.lazyPage(() =>
  import('./pages/Opinions').then((module) => module.Opinions),
);
const Table = staleChunkReload.lazyPage(() =>
  import('./pages/Table').then((module) => module.Table),
);
const TableSettings = staleChunkReload.lazyPage(() =>
  import('./pages/TableSettings').then((module) => module.TableSettings),
);
const Campaigns = staleChunkReload.lazyPage(() =>
  import('./pages/Campaigns').then((module) => module.Campaigns),
);
const CampaignPage = staleChunkReload.lazyPage(() =>
  import('./pages/CampaignPage').then((module) => module.CampaignPage),
);
const DossierPage = staleChunkReload.lazyPage(() =>
  import('./pages/DossierPage').then((module) => module.DossierPage),
);
const Join = staleChunkReload.lazyPage(() => import('./pages/Join').then((module) => module.Join));
const CompendiumHub = staleChunkReload.lazyPage(() =>
  import('./pages/compendium/CompendiumHub').then((module) => module.CompendiumHub),
);
const CompendiumCategoryPage = staleChunkReload.lazyPage(() =>
  import('./pages/compendium/CompendiumPages').then((module) => module.CompendiumCategoryPage),
);
const CompendiumDetailPage = staleChunkReload.lazyPage(() =>
  import('./pages/compendium/CompendiumPages').then((module) => module.CompendiumDetailPage),
);

const CharacterWizard = staleChunkReload.lazyPage(() =>
  import('./pages/characters/CharacterWizard').then((module) => module.CharacterWizard),
);
const CharacterList = staleChunkReload.lazyPage(() =>
  import('./pages/characters/CharacterList').then((module) => module.CharacterList),
);
const CharacterSheetPage = staleChunkReload.lazyPage(() =>
  import('./pages/characters/CharacterSheetPage').then((module) => module.CharacterSheetPage),
);
const CharacterLevelUp = staleChunkReload.lazyPage(() =>
  import('./pages/characters/sheet/LevelUp').then((module) => module.CharacterLevelUp),
);
const MapLibrary = staleChunkReload.lazyPage(() =>
  import('./maps/MapLibrary').then((module) => module.MapLibrary),
);
const MapEditor = staleChunkReload.lazyPage(() =>
  import('./maps/MapEditor').then((module) => module.MapEditor),
);

export interface AppRoute {
  path: string;
  title: string;
  component: ComponentType;
  fallback?: true;
  inNav?: false;
  /** Listed in the navigation only for someone who has signed in. */
  signedIn?: true;
}

export const routes: AppRoute[] = [
  { path: '/', title: 'Inicio', component: Home },
  { path: '/catalogo', title: 'Catálogo', component: Catalog },
  { path: '/compendio', title: 'Compendio', component: CompendiumHub },
  {
    path: '/compendio/:category',
    title: 'Compendio',
    component: CompendiumCategoryPage,
    inNav: false,
  },
  {
    path: '/compendio/:category/:id',
    title: 'Compendio',
    component: CompendiumDetailPage,
    inNav: false,
  },
  { path: '/personajes', title: 'Personajes', component: CharacterList, signedIn: true },
  {
    path: '/personajes/nuevo',
    title: 'Nuevo personaje',
    component: CharacterWizard,
    inNav: false,
  },
  { path: '/personajes/:id', title: 'Personaje', component: CharacterSheetPage, inNav: false },
  {
    path: '/personajes/:id/subir',
    title: 'Subir de nivel',
    component: CharacterLevelUp,
    inNav: false,
  },
  { path: '/mapas', title: 'Mapas', component: MapLibrary, signedIn: true },
  { path: '/mapas/:id', title: 'Editor de mapas', component: MapEditor, inNav: false },
  { path: '/mesa', title: 'Mesa', component: Table, signedIn: true, inNav: false },
  {
    path: '/mesa/ajustes',
    title: 'Ajustes de la mesa',
    component: TableSettings,
    signedIn: true,
    inNav: false,
  },
  { path: '/campanas', title: 'Tus partidas', component: Campaigns, signedIn: true },
  { path: '/campanas/:id', title: 'Gestionar la partida', component: CampaignPage, inNav: false },
  { path: '/campanas/:id/mesa', title: 'Mesa', component: Table, inNav: false },
  {
    path: '/campanas/:id/ajustes',
    title: 'Ajustes de la mesa',
    component: TableSettings,
    inNav: false,
  },
  { path: '/campanas/:id/jugar', title: 'Mesa', component: PlayRedirect, inNav: false },
  { path: '/campanas/:id/dosier', title: 'Dosier', component: DossierPage, inNav: false },
  { path: '/unirse', title: 'Invitación', component: Join, inNav: false },
  { path: '/entrar', title: 'Entrar', component: SignIn, inNav: false },
  { path: '/recuperar', title: 'Recuperar contraseña', component: ForgotPassword, inNav: false },
  { path: '/restablecer', title: 'Elegir contraseña', component: ResetPassword, inNav: false },
  { path: '/cuenta', title: 'Cuenta', component: Account, inNav: false },
  { path: '/opiniones', title: 'Opiniones', component: Opinions, inNav: false },
  { path: '/privacidad', title: 'Privacidad', component: Privacy, inNav: false },
  { path: '/creditos', title: 'Créditos', component: Credits, inNav: false },
  { path: '/*', title: 'No encontrado', component: NotFound, fallback: true },
];
