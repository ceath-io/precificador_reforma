/** @type {import('jest').Config} */
const config = {
  testEnvironment: 'node',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  moduleNameMapper: {
    // 'server-only' lança fora do bundle do servidor do Next; nos testes ele é um módulo vazio.
    '^server-only$': '<rootDir>/__tests__/helpers/vazio.ts',
    '^@/(.*)$': '<rootDir>/$1',
  },
  testPathIgnorePatterns: [
    '<rootDir>/node_modules/',
    '<rootDir>/.next/',
    '<rootDir>/_origem/',
    '<rootDir>/__tests__/helpers/',
    '<rootDir>/__tests__/motor/_fixtures/',
    '<rootDir>/__tests__/fixtures/',
  ],
  modulePathIgnorePatterns: ['<rootDir>/_origem/', '<rootDir>/.next/'],
  transform: {
    '^.+\\.(ts|tsx)$': ['ts-jest', { tsconfig: { jsx: 'react-jsx', strict: true, esModuleInterop: true } }],
  },
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json'],
}

module.exports = config
