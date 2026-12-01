import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import { base } from '../../eslint.config.base.mjs';

export default [
  ...base,
  { ignores: ['babel.config.js', 'metro.config.js', 'jest.setup.js', '.expo/**'] },
  {
    plugins: { 'react-hooks': reactHooks },
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
];
