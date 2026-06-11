/** Integration tests — require the docker compose stack (MSSQL/Redis/MinIO) to be up
 *  and migrations + seed applied. Run with: pnpm --filter @smart-assets/api test:int
 */
module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testMatch: ['<rootDir>/test/**/*.int-spec.ts'],
  transform: { '^.+\\.ts$': ['ts-jest', { isolatedModules: true }] },
  testEnvironment: 'node',
  testTimeout: 30000,
};
