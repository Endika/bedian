import { configure } from '@testing-library/preact';

// The pages load lazily, and a loaded machine can take longer than the default second.
configure({ asyncUtilTimeout: 5000 });

// jsdom does not lay anything out, so it has nothing to scroll.
Element.prototype.scrollIntoView = () => {};
