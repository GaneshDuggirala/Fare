module.exports = {
  root: true,
  extends: '@react-native',
  rules: {
    // The design system composes layout from tokens inline; StyleSheet indirection adds nothing here.
    'react-native/no-inline-styles': 'off',
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }],
  },
};
