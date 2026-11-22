import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { assertPublishedProvenance, validateCatalog } from './validate-catalog.mjs';

const repositoryRoot = new URL('../', import.meta.url);
const catalogRoot = new URL('site/marketplace/', repositoryRoot);

async function listFiles(directory, prefix = '') {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relativePath = `${prefix}${entry.name}`;
    if (entry.isDirectory()) {
      files.push(...await listFiles(new URL(`${encodeURIComponent(entry.name)}/`, directory), `${relativePath}/`));
    } else {
      assert.ok(entry.isFile(), `not a regular file: ${relativePath}`);
      files.push(relativePath);
    }
  }
  return files;
}

const siteFiles = await listFiles(new URL('site/', repositoryRoot));
const index = JSON.parse(await readFile(new URL('index.json', catalogRoot)));
const snapshots = await validateCatalog(index, readFile, catalogRoot);
const repositories = JSON.parse(await readFile(new URL('repositories.json', catalogRoot)));
assert.equal(repositories.schemaVersion, 'marketplace.opensoha.io/repositories/v1');
assert.equal(repositories.sourceId, 'opensoha-official');
assert.ok(Array.isArray(repositories.repositories));
for (const repository of repositories.repositories) {
  for (const field of ['id', 'name', 'publisher', 'type', 'repositoryUrl']) {
    assert.ok(typeof repository[field] === 'string' && repository[field].length > 0, `repository ${field} is required`);
  }
  assert.match(repository.repositoryUrl, /^https:\/\/github\.com\/[a-z0-9-]+\/[a-z0-9_.-]+$/);
  assert.ok(Object.keys(repository).every((key) =>
    ['id', 'name', 'publisher', 'type', 'repositoryUrl', 'summary', 'publisherKeys'].includes(key)), 'repository index entries only register author repositories');
  if ('publisherKeys' in repository) {
    const keys = repository.publisherKeys;
    assert.ok(Array.isArray(keys) && keys.length <= 8, 'publisherKeys must contain at most eight Ed25519 public keys');
    assert.equal(new Set(keys).size, keys.length, 'publisherKeys must be unique');
    for (const key of keys) {
      assert.ok(typeof key === 'string' && /^[A-Za-z0-9+/]{43}=$/.test(key), 'expected a base64-encoded Ed25519 public key');
      const raw = Buffer.from(key, 'base64');
      assert.ok(raw.length === 32 && raw.toString('base64') === key, 'expected a canonical 32-byte Ed25519 public key');
    }
  }
  if ('summary' in repository) assert.equal(typeof repository.summary, 'string');
}
assert.equal(new Set(repositories.repositories.map((repository) => repository.id)).size, repositories.repositories.length);
const expectedFiles = ['marketplace/index.json', 'marketplace/repositories.json', ...[...snapshots].map((path) => `marketplace/${path}`)];
assert.deepEqual(siteFiles.sort(), expectedFiles.sort(), 'site must contain only the catalog and referenced snapshots');

const baseRevision = process.env.MARKETPLACE_BASE_SHA;
if (baseRevision && !/^0{40}$/.test(baseRevision)) {
  assert.match(baseRevision, /^[a-f0-9]{40}$/);
  const published = JSON.parse(execFileSync('git', [
    'show', `${baseRevision}:site/marketplace/index.json`,
  ], { cwd: repositoryRoot, encoding: 'utf8' }));
  assertPublishedProvenance(published, index);
  const modifiedSnapshots = execFileSync('git', [
    'diff', '--name-only', '--diff-filter=DMRT', '--no-renames',
    baseRevision, 'HEAD', '--', 'site/marketplace/plugins/',
  ], { cwd: repositoryRoot, encoding: 'utf8' });
  assert.equal(modifiedSnapshots, '', `previous snapshots may not be replaced or removed:\n${modifiedSnapshots}`);
}

console.log(`Validated ${index.plugins.length} plugins and ${snapshots.size} immutable snapshots`);
