const nextJest = require('next/jest');
module.exports = nextJest({ dir: __dirname })({ testEnvironment: 'jsdom', testMatch: ['<rootDir>/test/**/*.test.tsx'], moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' }, setupFilesAfterEnv: ['<rootDir>/test/setup.ts'] });
