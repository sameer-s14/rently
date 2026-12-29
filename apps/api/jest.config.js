module.exports = {
  rootDir: '.', testMatch: ['<rootDir>/test/**/*.spec.ts'], testEnvironment: 'node', testTimeout: 30000, maxWorkers: '50%',
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/test/tsconfig.json', diagnostics: false }] },
};
