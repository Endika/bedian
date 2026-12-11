import { render } from 'preact';
import { createServices } from './bootstrap/container';
import { App } from './ui/App';
import { ServicesProvider } from './ui/services/ServicesProvider';
import './ui/theme/fonts.css';
import './ui/theme/tokens.css';
import { browserStorage } from './application/shared/storage';
import { applyThemeChoice, readThemeChoice } from './application/theme/theme';

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app element');
applyThemeChoice(document.documentElement, readThemeChoice(browserStorage()));
const services = createServices(import.meta.env, window.location.origin);
render(
  <ServicesProvider services={services}>
    <App />
  </ServicesProvider>,
  root,
);
