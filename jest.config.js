/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  testMatch: ['<rootDir>/{src,tools}/**/*.test.ts?(x)'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@testing/(.*)$': '<rootDir>/testing/$1',
  },
  collectCoverageFrom: ['src/{engine,language,data,services}/**/*.ts', '!**/__tests__/**'],
};
