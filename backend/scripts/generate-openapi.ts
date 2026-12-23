import { resolve } from 'node:path';

import { buildBackendEntrypoint } from './build-app';

const backendRoot = resolve(import.meta.dir, '..');
const bundlePath = await buildBackendEntrypoint({
  entrypoint: 'scripts/generate-openapi.runtime.ts',
  outdir: 'build/openapi',
});
// AppModule validates the environment while it is being imported, so these values must be
// set before the child process starts.
const schemaOnlyKey = 'sentris-openapi-master-key-32bxx';
const child = Bun.spawn([process.execPath, bundlePath], {
  cwd: backendRoot,
  env: {
    ...process.env,
    // Skip ingest services that require external connections during OpenAPI generation.
    SKIP_INGEST_SERVICES: 'true',
    SENTRIS_SKIP_MIGRATION_CHECK: 'true',
    // These keys only construct the Nest application for schema generation.
    SECRET_STORE_MASTER_KEY: process.env.SECRET_STORE_MASTER_KEY ?? schemaOnlyKey,
    INTEGRATION_STORE_MASTER_KEY: process.env.INTEGRATION_STORE_MASTER_KEY ?? schemaOnlyKey,
    SENTRIS_OPENAPI_OUTPUT: resolve(backendRoot, '..', 'openapi.json'),
  },
  stdin: 'inherit',
  stdout: 'inherit',
  stderr: 'inherit',
});
const exitCode = await child.exited;
if (exitCode !== 0) throw new Error(`OpenAPI generator exited with code ${exitCode}`);
