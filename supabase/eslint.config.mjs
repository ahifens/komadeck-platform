import globals from 'globals';
import { base } from '../eslint.config.base.mjs';
export default [
  ...base,
  { ignores: ['functions/_shared/komadeck/**'] },
  { languageOptions: { globals: { ...globals.node, Deno: 'readonly' } } },
];
