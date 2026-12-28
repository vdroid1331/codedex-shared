const js = require('@eslint/js');
const globals = require('globals');
const tseslint = require('typescript-eslint');

module.exports = tseslint.config(
    { ignores: ['dist'] },
    js.configs.recommended,
    { files: ['**/*.js'], languageOptions: { sourceType: 'commonjs', globals: globals.node } },
    { files: ['src/**/*.ts'], extends: [tseslint.configs.recommended] }
);
