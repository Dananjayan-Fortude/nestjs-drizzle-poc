import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettierConfig from 'eslint-config-prettier';
import prettierPlugin from 'eslint-plugin-prettier';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: ['dist/**', 'coverage/**', 'node_modules/**', '**/*.js'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  prettierConfig,
  {
    files: ['{src,test}/**/*.ts'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        project: './tsconfig.json',
        tsconfigRootDir: import.meta.dirname,
        sourceType: 'module',
      },
      globals: {
        ...globals.node,
        ...globals.jest,
      },
    },
    plugins: {
      prettier: prettierPlugin,
    },
    rules: {
      'prettier/prettier': 'error',
      '@typescript-eslint/naming-convention': [
        'error',
        {
          selector: 'interface',
          format: ['StrictPascalCase'],
          custom: { regex: '^I[A-Z]', match: false },
        },
        { selector: ['class', 'enum'], format: ['StrictPascalCase'] },
        { selector: 'typeParameter', format: ['PascalCase'] },
        {
          selector: 'variable',
          format: ['strictCamelCase'],
        },
        {
          selector: 'variable',
          modifiers: ['const', 'exported'],
          format: ['strictCamelCase', 'UPPER_CASE'],
        },
        {
          selector: ['variable'],
          modifiers: ['private'],
          format: ['strictCamelCase'],
          leadingUnderscore: 'require',
          trailingUnderscore: 'forbid',
        },
        {
          selector: 'parameter',
          format: ['strictCamelCase'],
          leadingUnderscore: 'allow',
        },
        { selector: ['parameterProperty'], format: ['strictCamelCase'] },
        {
          selector: ['parameterProperty'],
          modifiers: ['private'],
          format: ['strictCamelCase'],
          leadingUnderscore: 'require',
          trailingUnderscore: 'forbid',
        },
        {
          selector: ['method', 'classMethod', 'objectLiteralMethod', 'typeMethod'],
          format: ['strictCamelCase'],
        },
        {
          selector: ['method', 'classMethod', 'objectLiteralMethod', 'typeMethod'],
          modifiers: ['private'],
          format: ['strictCamelCase'],
          leadingUnderscore: 'require',
          trailingUnderscore: 'forbid',
        },
        {
          selector: 'classProperty',
          modifiers: ['private', 'static', 'readonly'],
          format: ['UPPER_CASE', 'strictCamelCase'],
          leadingUnderscore: 'allow',
        },
        {
          selector: 'property',
          modifiers: ['private'],
          format: ['strictCamelCase'],
          leadingUnderscore: 'require',
          trailingUnderscore: 'forbid',
        },
        { selector: 'property', format: ['strictCamelCase'] },
        {
          selector: ['objectLiteralProperty', 'typeProperty'],
          format: null,
          modifiers: ['requiresQuotes'],
        },
        { selector: 'enumMember', format: ['UPPER_CASE'] },
        { selector: 'variableLike', format: ['strictCamelCase'] },
        { selector: 'memberLike', format: ['strictCamelCase'] },
        { selector: 'typeLike', format: ['StrictPascalCase'] },
      ],
      'no-underscore-dangle': ['error', { allowAfterThis: true }],
      semi: 'error',
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      'lines-between-class-members': [
        'error',
        'always',
        { exceptAfterSingleLine: true },
      ],
    },
  },
);
