import { configure } from '@testing-library/preact';

// The pages load lazily, and a loaded machine can take longer than the default second.
configure({ asyncUtilTimeout: 5000 });
