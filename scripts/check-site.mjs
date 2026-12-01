import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import {
  assertPublishedProvenance,
  validateCatalog,
  validateRepositoryIndex,
} from './validate-catalog.mjs';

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
validateRepositoryIndex(repositories);
assert.equal(repositories.sourceId, 'opensoha-official');
for (const repository of repositories.repositories) {
  for (const field of ['id', 'name', 'publisher', 'type', 'repositoryUrl']) {
    assert.ok(typeof repository[field] === 'string' && repository[field].length > 0, `repository ${field} is required`);
  }
  const sourceType = repository.sourceType ?? 'github';
  const url = new URL(repository.repositoryUrl);
  assert.equal(url.protocol, 'https:', `${repository.id}: repository URL must use HTTPS`);
  assert.equal(url.username, '', `${repository.id}: repository URL cannot contain credentials`);
  assert.equal(url.password, '', `${repository.id}: repository URL cannot contain credentials`);
  assert.equal(url.search, '', `${repository.id}: repository URL cannot contain a query string`);
  assert.equal(url.hash, '', `${repository.id}: repository URL cannot contain a fragment`);
  const pathSegments = url.pathname.split('/').filter(Boolean).length;
  assert.ok(pathSegments >= (sourceType === 'https-descriptor' ? 1 : 2), `${repository.id}: repository URL needs a descriptor or owner/repository path`);
  if (sourceType === 'github') {
    assert.equal(url.hostname, 'github.com', `${repository.id}: sourceType github requires github.com`);
    assert.match(repository.repositoryUrl, /^https:\/\/github\.com\/[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?\/[a-z0-9_.-]{1,100}$/);
  }
  assert.ok(['github', 'gitea', 'gitlab', 'https-descriptor'].includes(sourceType), `${repository.id}: unsupported sourceType`);
  assert.ok(Object.keys(repository).every((key) =>
    ['id', 'name', 'publisher', 'type', 'repositoryUrl', 'sourceType', 'slots', 'bundleMode', 'compatibility', 'summary', 'publisherKeys'].includes(key)), 'repository index entries only register author repositories');
  if ('slots' in repository) {
    const slots = ['storage.driver', 'ai.auth-provider', 'observe.signal-provider', 'identity.credential-broker', 'network.proxy-engine'];
    assert.ok(repository.slots.every((slot) => slots.includes(slot)), `${repository.id}: unsupported capability slot`);
  }
  if ('bundleMode' in repository) assert.ok(['dynamic', 'packaged'].includes(repository.bundleMode), `${repository.id}: unsupported bundleMode`);
  if ('compatibility' in repository) {
    assert.ok(repository.compatibility && typeof repository.compatibility === 'object', `${repository.id}: compatibility must be an object`);
    assert.ok(Object.values(repository.compatibility).every((value) => typeof value === 'string'), `${repository.id}: compatibility values must be strings`);
  }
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
