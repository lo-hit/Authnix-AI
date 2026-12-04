import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'src/**/*', 'ml-training/**/*', 'backend-python/**/*']
  },
  firebaseRulesPlugin.configs['flat/recommended']
];
