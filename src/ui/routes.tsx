import type { ComponentType } from 'preact';
import { lazy } from 'preact-iso';
import { Account } from './pages/Account';
import { Catalog } from './pages/Catalog';
import { ForgotPassword } from './pages/ForgotPassword';
import { Home } from './pages/Home';
import { NotFound } from './pages/NotFound';
import { Privacy } from './pages/Privacy';
import { ResetPassword } from './pages/ResetPassword';
import { SignIn } from './pages/SignIn';

const Credits = lazy(() => import('./pages/Credits').then((module) => module.Credits));
const Table = lazy(() => import('./pages/Table').then((module) => module.Table));
const TableSettings = lazy(() =>
  import('./pages/TableSettings').then((module) => module.TableSettings),
);
const Campaigns = lazy(() => import('./pages/Campaigns').then((module) => module.Campaigns));
const CampaignPage = lazy(() =>
  import('./pages/CampaignPage').then((module) => module.CampaignPage),
);
const DossierPage = lazy(() => import('./pages/DossierPage').then((module) => module.DossierPage));
const Join = lazy(() => import('./pages/Join').then((module) => module.Join));
const CompendiumHub = lazy(() =>
  import('./pages/compendium/CompendiumHub').then((module) => module.CompendiumHub),
);
const CompendiumCategoryPage = lazy(() =>
  import('./pages/compendium/CompendiumPages').then((module) => module.CompendiumCategoryPage),
);
const CompendiumDetailPage = lazy(() =>
  import('./pages/compendium/CompendiumPages').then((module) => module.CompendiumDetailPage),
);

const CharacterWizard = lazy(() =>
  import('./pages/characters/CharacterWizard').then((module) => module.CharacterWizard),
);
const CharacterList = lazy(() =>
  import('./pages/characters/CharacterList').then((module) => module.CharacterList),
);
const CharacterSheetPage = lazy(() =>
  import('./pages/characters/CharacterSheetPage').then((module) => module.CharacterSheetPage),
);
const CharacterLevelUp = lazy(() =>
  import('./pages/characters/sheet/LevelUp').then((module) => module.CharacterLevelUp),
);
const MapLibrary = lazy(() => import('./maps/MapLibrary').then((module) => module.MapLibrary));
const MapEditor = lazy(() => import('./maps/MapEditor').then((module) => module.MapEditor));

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
  { path: '/mesa', title: 'Mesa', component: Table, signedIn: true },
  {
    path: '/mesa/ajustes',
    title: 'Ajustes de la mesa',
    component: TableSettings,
    signedIn: true,
    inNav: false,
  },
  { path: '/campanas', title: 'Campañas', component: Campaigns, signedIn: true },
  { path: '/campanas/:id', title: 'Campaña', component: CampaignPage, inNav: false },
  { path: '/campanas/:id/mesa', title: 'Mesa', component: Table, inNav: false },
  {
    path: '/campanas/:id/ajustes',
    title: 'Ajustes de la mesa',
    component: TableSettings,
    inNav: false,
  },
  { path: '/campanas/:id/dosier', title: 'Dosier', component: DossierPage, inNav: false },
  { path: '/unirse', title: 'Invitación', component: Join, inNav: false },
  { path: '/entrar', title: 'Entrar', component: SignIn, inNav: false },
  { path: '/recuperar', title: 'Recuperar contraseña', component: ForgotPassword, inNav: false },
  { path: '/restablecer', title: 'Elegir contraseña', component: ResetPassword, inNav: false },
  { path: '/cuenta', title: 'Cuenta', component: Account, inNav: false },
  { path: '/privacidad', title: 'Privacidad', component: Privacy, inNav: false },
  { path: '/creditos', title: 'Créditos', component: Credits, inNav: false },
  { path: '/*', title: 'No encontrado', component: NotFound, fallback: true },
];
