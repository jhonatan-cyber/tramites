import { spawnSync } from 'node:child_process';

process.env.RUN_DATABASE_INTEGRATION_TESTS = '1';

const result = spawnSync(process.execPath, [
  'test',
  '--timeout',
  '60000',
  'src/users/roles.integration.test.ts',
], { stdio: 'inherit' });

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;