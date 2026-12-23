import { cellar } from './scenes/cellar';
import { crypt } from './scenes/crypt';
import { gallery } from './scenes/gallery';
import type { Scene } from './script';

export const SHOWCASE: readonly Scene[] = [crypt, cellar, gallery];
