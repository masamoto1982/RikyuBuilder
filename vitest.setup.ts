// The Rust core as the app starts it, from the file rather than over the network.
import { readFileSync } from 'node:fs';
import { initSync } from './src/core/generated/rikyu_core.js';

initSync({ module: readFileSync(new URL('./src/core/generated/rikyu_core_bg.wasm', import.meta.url)) });
