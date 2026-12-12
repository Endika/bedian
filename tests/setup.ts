import { configure } from '@testing-library/preact';
import { options } from 'preact';

// Preact's hooks cancel their frame callback with cancelAnimationFrame, which no longer exists once jsdom is torn down.
options.requestAnimationFrame = (callback) => setTimeout(callback, 0);

// The pages load lazily, and a loaded machine can take longer than the default second.
configure({ asyncUtilTimeout: 5000 });

// jsdom does not lay anything out, so it has nothing to scroll.
Element.prototype.scrollIntoView = () => {};
