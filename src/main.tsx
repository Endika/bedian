import { render } from 'preact';
import { App } from './ui/App';
import './ui/theme/fonts.css';
import './ui/theme/tokens.css';
import { applyThemeChoice, browserStorage, readThemeChoice } from './application/theme/theme';

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app element');
applyThemeChoice(document.documentElement, readThemeChoice(browserStorage()));
render(<App />, root);
