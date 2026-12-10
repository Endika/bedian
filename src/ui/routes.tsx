import type { ComponentType } from 'preact';
import { Catalog } from './pages/Catalog';
import { Home } from './pages/Home';
import { NotFound } from './pages/NotFound';
import { SignIn } from './pages/SignIn';

export interface AppRoute {
  path: string;
  title: string;
  component: ComponentType;
  fallback?: true;
}

export const routes: AppRoute[] = [
  { path: '/', title: 'Inicio', component: Home },
  { path: '/catalogo', title: 'Catálogo', component: Catalog },
  { path: '/entrar', title: 'Entrar', component: SignIn },
  { path: '/*', title: 'No encontrado', component: NotFound, fallback: true },
];
