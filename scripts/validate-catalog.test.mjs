import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { assertPublishedProvenance, validateCatalog, validateRepositoryIndex } from './validate-catalog.mjs';

const schemaValidator = new Ajv2020({ allErrors: true, strict: false });
addFormats(schemaValidator);
const validateRepositories = schemaValidator.compile(JSON.parse(await readFile(
  new URL('./marketplace-repositories.schema.json', import.meta.url),
)));

function repositoryFixture() {
  return {
    schemaVersion: 'marketplace.opensoha.io/repositories/v1',
    sourceId: 'opensoha-official',
    repositories: [{
      id: 'example.test', name: 'Example', publisher: 'example', type: 'resource-extension',
      repositoryUrl: 'https://git.example.com/group/example', sourceType: 'gitea',
      slots: ['storage.driver'], bundleMode: 'packaged', compatibility: { soha: '>=0.1.17' },
    }],
  };
}

function createFixture() {
  const manifest = {
    id: 'example.test', name: 'Example', version: '0.1.0', publisher: 'example',
    type: 'skill-pack', runtime: { mode: 'manifest-only' },
  };
  const bytes = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`);
  const version = {
    version: manifest.version,
    manifestUrl: `plugins/${manifest.id}/${manifest.version}/plugin.manifest.json`,
    checksum: `sha256:${createHash('sha256').update(bytes).digest('hex')}`,
  };
  const plugin = {
    id: manifest.id, name: manifest.name, version: manifest.version, publisher: manifest.publisher,
    type: manifest.type, source: 'marketplace:example.test', latestVersion: manifest.version,
    versions: [version], manifest,
  };
  const catalog = {
    schemaVersion: 'marketplace.opensoha.io/v1', generatedAt: '2026-11-21T00:00:00Z',
    sourceId: 'opensoha-official', plugins: [plugin],
  };
  return { catalog, bytes, manifest, version };
}

test('a static snapshot is validated using its exact bytes', async () => {
  const { catalog, bytes, version } = createFixture();
  version.metadata = { commitSha: 'a'.repeat(40), repository: 'https://github.com/opensoha/example' };
  const paths = await validateCatalog(catalog, async (path) => {
    assert.equal(path, version.manifestUrl);
    return bytes;
  });
  assert.deepEqual([...paths], [version.manifestUrl]);
});

test('release provenance requires a full commit', async () => {
  const { catalog, version } = createFixture();
  version.metadata = { commitSha: 'main' };
  await assert.rejects(validateCatalog(catalog, () => assert.fail('invalid release must not be read')), /full lowercase release commit/);
});

test('release provenance requires a repository and cannot be rewritten', async () => {
  const { catalog, bytes, version } = createFixture();
  version.metadata = { commitSha: 'a'.repeat(40) };
  await assert.rejects(validateCatalog(catalog, async () => bytes), /expected an HTTPS repository URL/);
  version.metadata.repository = 'https://github.com/opensoha/example';
  const published = structuredClone(catalog);
  assertPublishedProvenance(published, catalog);
  version.metadata.commitSha = 'b'.repeat(40);
  assert.throws(() => assertPublishedProvenance(published, catalog), /published provenance may not change/);
});

test('a change of formatting alone invalidates a published digest', async () => {
  const { catalog, manifest } = createFixture();
  await assert.rejects(validateCatalog(catalog, async () => Buffer.from(JSON.stringify(manifest))), /checksum mismatch/);
});

test('catalog entries cannot point outside the local version directory', async () => {
  const { catalog, version } = createFixture();
  version.manifestUrl = 'https://example.com/plugin.manifest.json';
  const readSnapshot = () => assert.fail('external snapshot should not be read');
  await assert.rejects(validateCatalog(catalog, readSnapshot), /local immutable snapshot/);
});

test('the catalog cannot list a runtime package', async () => {
  const { catalog, version } = createFixture();
  version.packageUrl = 'https://example.com/plugin.tar.gz';
  await assert.rejects(validateCatalog(catalog, () => assert.fail('package must not be read')), /outside B1/);
});

test('repository metadata accepts Pack 04-A slots, bundleMode, compatibility and sourceType', () => {
  const repositories = repositoryFixture();
  assert.ok(validateRepositories(repositories), schemaValidator.errorsText(validateRepositories.errors));
  repositories.repositories[0].slots = ['unknown.slot'];
  assert.equal(validateRepositories(repositories), false);
  repositories.repositories[0].slots = ['storage.driver'];
  repositories.repositories[0].bundleMode = 'sidecar';
  assert.equal(validateRepositories(repositories), false);
  repositories.repositories[0].bundleMode = 'dynamic';
  repositories.repositories[0].sourceType = 'github';
  assert.equal(validateRepositories(repositories), false);
});

test('non-GitHub repository entries require an explicit sourceType', () => {
  const repositories = repositoryFixture();
  delete repositories.repositories[0].sourceType;
  assert.throws(() => validateRepositoryIndex(repositories), /sourceType is required/);
});
