// Wipes the database, re-applies all migrations and runs the seed.
// Used only by the Playwright e2e run (see `npm run start:e2e`).
//
// `prisma migrate reset` DESTROYS ALL DATA, so this script refuses to run
// unless DATABASE_URL points at a database whose name ends in `_e2e`.
import { execFileSync } from 'node:child_process';

const url = process.env.DATABASE_URL;

if (!url) {
  console.error('reset-e2e-db: DATABASE_URL is not set. Refusing to run.');
  process.exit(1);
}

const databaseName = new URL(url).pathname.replace(/^\//, '');

if (!databaseName.endsWith('_e2e')) {
  console.error(
    `reset-e2e-db: "${databaseName}" is not an e2e database (its name must end in "_e2e"). Refusing to wipe it.`,
  );
  process.exit(1);
}

console.log(`reset-e2e-db: resetting and seeding "${databaseName}"...`);

execFileSync(
  'npx',
  ['prisma', 'migrate', 'reset', '--force', '--skip-generate'],
  {
    stdio: 'inherit',
    env: process.env,
    shell: process.platform === 'win32',
  },
);
