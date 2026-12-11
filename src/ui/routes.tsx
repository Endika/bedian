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
const CharacterSaved = lazy(() =>
  import('./pages/characters/CharacterSaved').then((module) => module.CharacterSaved),
);

export interface AppRoute {
  path: string;
  title: string;
  component: ComponentType;
  fallback?: true;
  inNav?: false;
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
  {
    path: '/personajes/nuevo',
    title: 'Nuevo personaje',
    component: CharacterWizard,
    inNav: false,
  },
  { path: '/personajes/:id', title: 'Personaje', component: CharacterSaved, inNav: false },
  { path: '/entrar', title: 'Entrar', component: SignIn, inNav: false },
  { path: '/recuperar', title: 'Recuperar contraseña', component: ForgotPassword, inNav: false },
  { path: '/restablecer', title: 'Elegir contraseña', component: ResetPassword, inNav: false },
  { path: '/cuenta', title: 'Cuenta', component: Account, inNav: false },
  { path: '/privacidad', title: 'Privacidad', component: Privacy, inNav: false },
  { path: '/*', title: 'No encontrado', component: NotFound, fallback: true },
];
