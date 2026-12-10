import type { ComponentType } from 'preact';
import { Account } from './pages/Account';
import { Catalog } from './pages/Catalog';
import { ForgotPassword } from './pages/ForgotPassword';
import { Home } from './pages/Home';
import { NotFound } from './pages/NotFound';
import { Privacy } from './pages/Privacy';
import { ResetPassword } from './pages/ResetPassword';
import { SignIn } from './pages/SignIn';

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
  { path: '/entrar', title: 'Entrar', component: SignIn, inNav: false },
  { path: '/recuperar', title: 'Recuperar contraseña', component: ForgotPassword, inNav: false },
  { path: '/restablecer', title: 'Elegir contraseña', component: ResetPassword, inNav: false },
  { path: '/cuenta', title: 'Cuenta', component: Account, inNav: false },
  { path: '/privacidad', title: 'Privacidad', component: Privacy, inNav: false },
  { path: '/*', title: 'No encontrado', component: NotFound, fallback: true },
];
