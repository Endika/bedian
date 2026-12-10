import { render } from 'preact';
import { App } from './ui/App';

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app element');
render(<App />, root);
