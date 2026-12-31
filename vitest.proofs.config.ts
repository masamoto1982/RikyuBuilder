import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vitest.config';

// The exhaustive proofs (src/**/*.proof.ts, docs/quality/FORMAL_VERIFICATION.md):
// the shipped code run on every case of a finite space. Kept apart from
// `npm test` because they take longer and are never sampled or cut short.
const proofs = mergeConfig(base, defineConfig({ test: { testTimeout: 300_000 } }));
proofs.test!.include = ['src/**/*.proof.ts'];
export default proofs;
