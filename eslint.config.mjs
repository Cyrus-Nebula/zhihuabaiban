// 最小 ESLint 扁平配置：只启用能抓真实错误的规则，不引入构建/转译。
// 浏览器全局与项目既有全局通过 globals 声明，避免 no-undef 误报。
export default [
  {
    ignores: ['libs/**', 'vendor/**', 'node_modules/**', 'functions/node_modules/**'],
  },
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        window: 'readonly', document: 'readonly', navigator: 'readonly',
        localStorage: 'readonly', sessionStorage: 'readonly', console: 'readonly',
        fetch: 'readonly', URL: 'readonly', URLSearchParams: 'readonly',
        setTimeout: 'readonly', clearTimeout: 'readonly', setInterval: 'readonly',
        clearInterval: 'readonly', requestAnimationFrame: 'readonly',
        alert: 'readonly', confirm: 'readonly', location: 'readonly',
        JSXGraph: 'readonly', JXG: 'readonly', THREE: 'readonly',
        supabase: 'readonly', process: 'readonly', globalThis: 'readonly',
        TextEncoder: 'readonly', TextDecoder: 'readonly',
      },
    },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': ['warn', { args: 'none', varsIgnorePattern: '^_' }],
      'no-dupe-keys': 'error',
      'no-unreachable': 'error',
      'no-console': 'off',
    },
  },
];
