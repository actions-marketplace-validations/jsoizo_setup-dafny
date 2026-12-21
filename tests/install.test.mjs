import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const work = mkdtempSync(join(tmpdir(), 'setup-dafny-test-'));
after(() => rmSync(work, { recursive: true, force: true }));
const api = (version) => `https://api.github.com/repos/dafny-lang/dafny/releases/tags/v${version}`;
const download = (name, version = '4.11.0') => `https://github.com/dafny-lang/dafny/releases/download/v${version}/${name}`;
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const fixture = (version) => JSON.parse(readFileSync(join(root, 'tests/fixtures', `v${version}.json`), 'utf8'));

function fakeZip(name, printedVersion) {
  const dir = join(work, name);
  mkdirSync(join(dir, 'dafny'), { recursive: true });
  writeFileSync(join(dir, 'dafny/dafny'), `#!/bin/sh\necho "${printedVersion}+0123abc"\n`, { mode: 0o755 });
  execFileSync('zip', ['-qr', `${dir}.zip`, 'dafny'], { cwd: dir });
  return `${dir}.zip`;
}

const goodZip = fakeZip('good', '4.11.0');
const zip410 = fakeZip('v4.10.0', '4.10.0');
const brokenZip = join(work, 'broken.zip');
writeFileSync(brokenZip, 'not a zip');

function routes411({ zip = goodZip, digest = `sha256:${sha256(zip)}`, edit = (release) => release, download: served } = {}) {
  const release = fixture('4.11.0');
  for (const asset of release.assets) asset.digest = digest;
  const routes = { [api('4.11.0')]: { json: edit(release) } };
  for (const asset of release.assets) routes[asset.browser_download_url] = served ?? { file: zip };
  return routes;
}

function run({ version = '4.11.0', os = 'Linux', arch = 'X64', sha = '', icu = true, env = {}, routes = routes411() } = {}) {
  const temp = mkdtempSync(join(work, 'run-'));
  const files = { path: join(temp, 'path'), output: join(temp, 'output'), log: join(temp, 'fetch.log') };
  for (const file of Object.values(files)) writeFileSync(file, '');
  const result = spawnSync(process.execPath, ['--import', join(root, 'tests/mock-fetch.mjs'), join(root, 'index.mjs')], {
    encoding: 'utf8',
    env: {
      PATH: `${join(root, 'tests/fake-bin')}:${process.env.PATH}`,
      'INPUT_DAFNY-VERSION': version,
      INPUT_SHA256: sha,
      INPUT_TOKEN: 'test-token',
      RUNNER_OS: os,
      RUNNER_ARCH: arch,
      RUNNER_TEMP: temp,
      GITHUB_PATH: files.path,
      GITHUB_OUTPUT: files.output,
      GITHUB_SERVER_URL: 'https://github.com',
      FAKE_ICU: icu ? '1' : '',
      MOCK_ROUTES: JSON.stringify(routes),
      MOCK_LOG: files.log,
      ...env,
    },
  });
  return {
    status: result.status,
    stdout: result.stdout,
    githubPath: readFileSync(files.path, 'utf8'),
    githubOutput: readFileSync(files.output, 'utf8'),
    requests: readFileSync(files.log, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)),
    started: existsSync(join(temp, 'setup-dafny')),
    installed: existsSync(join(temp, 'setup-dafny', version.replace(/^v/, ''))),
  };
}

function assertInstalled(result, { asset = 'dafny-4.11.0-x64-ubuntu-22.04.zip', version = '4.11.0', unchecked = false } = {}) {
  assert.equal(result.status, 0, result.stdout);
  assert.equal(/::warning::.*not checked/.test(result.stdout), unchecked, result.stdout);
  assert.deepEqual(result.requests.map(({ url }) => url).slice(-1), [download(asset, version)]);
  const binDir = result.githubPath.trim();
  assert.equal(result.githubOutput, `dafny-version=${version}\ndafny-path=${binDir}/dafny\n`);
  assert.ok(execFileSync(join(binDir, 'dafny'), ['--version'], { encoding: 'utf8' }).startsWith(`${version}+`));
}

function assertFailed(result, reason, { requests, started = false } = {}) {
  assert.equal(result.status, 1, result.stdout);
  assert.match(result.stdout, new RegExp(`::error::.*${reason}`));
  assert.equal(result.githubPath, '');
  assert.equal(result.githubOutput, '');
  assert.equal(result.started, started);
  assert.equal(result.installed, false);
  if (requests) assert.deepEqual(result.requests.map(({ url }) => url), requests);
}

for (const [os, arch, asset] of [
  ['Linux', 'X64', 'dafny-4.11.0-x64-ubuntu-22.04.zip'],
  ['macOS', 'X64', 'dafny-4.11.0-x64-macos-13.zip'],
  ['macOS', 'ARM64', 'dafny-4.11.0-arm64-macos-13.zip'],
]) {
  test(`installs ${asset} on ${os} ${arch}`, () => assertInstalled(run({ os, arch }), { asset }));
}

test('accepts a leading v', () => assertInstalled(run({ version: 'v4.11.0' })));

test('accepts a matching sha256 pin in upper case', () => {
  assertInstalled(run({ sha: sha256(goodZip).toUpperCase() }));
});

for (const version of ['latest', '4.11', '4.11.0-nightly', '4.x.0', '']) {
  test(`rejects dafny-version "${version}"`, () => assertFailed(run({ version }), 'dafny-version', { requests: [] }));
}

for (const [os, arch] of [['Linux', 'ARM64'], ['Windows', 'X64']]) {
  test(`fails on ${os} ${arch}`, () => assertFailed(run({ os, arch }), 'Unsupported platform', { requests: [] }));
}

test('fails before any download when Linux has no ICU', () => {
  assertFailed(run({ icu: false }), 'ICU', { requests: [] });
});

test('skips the ICU check in invariant globalization mode', () => {
  assertInstalled(run({ icu: false, env: { DOTNET_SYSTEM_GLOBALIZATION_INVARIANT: 'true' } }));
});

test('does not check ICU on macOS', () => {
  assertInstalled(run({ os: 'macOS', arch: 'ARM64', icu: false }), { asset: 'dafny-4.11.0-arm64-macos-13.zip' });
});

test('fails when the release does not exist', () => {
  assertFailed(run({ routes: {} }), 'HTTP 404', { requests: [api('4.11.0')] });
});

test('fails on a prerelease', () => {
  const routes = routes411({ edit: (release) => ({ ...release, prerelease: true }) });
  assertFailed(run({ routes }), 'prerelease', { requests: [api('4.11.0')] });
});

test('fails when the release has no asset for the platform', () => {
  const routes = routes411({ edit: (release) => ({ ...release, assets: release.assets.filter(({ name }) => !name.includes('ubuntu')) }) });
  assertFailed(run({ routes }), 'found 0', { requests: [api('4.11.0')] });
});

test('fails when several assets match the platform', () => {
  const routes = { [api('3.12.0')]: { json: fixture('3.12.0') } };
  assertFailed(run({ version: '3.12.0', routes }), 'found 2', { requests: [api('3.12.0')] });
});

const routes410 = {
  [api('4.10.0')]: { json: fixture('4.10.0') },
  [download('dafny-4.10.0-x64-ubuntu-20.04.zip', '4.10.0')]: { file: zip410 },
};

test('checks a release without a GitHub digest against the sha256 pin', () => {
  const result = run({ version: '4.10.0', sha: sha256(zip410), routes: routes410 });
  assertInstalled(result, { asset: 'dafny-4.10.0-x64-ubuntu-20.04.zip', version: '4.10.0' });
});

test('installs a release without a GitHub digest or pin with a warning', () => {
  const result = run({ version: '4.10.0', routes: routes410 });
  assertInstalled(result, { asset: 'dafny-4.10.0-x64-ubuntu-20.04.zip', version: '4.10.0', unchecked: true });
});

test('fails when a release without a GitHub digest does not match the pin', () => {
  assertFailed(run({ version: '4.10.0', sha: sha256(goodZip), routes: routes410 }), 'SHA-256 of');
});

test('fails on an empty digest', () => {
  assertFailed(run({ routes: routes411({ digest: '' }) }), 'Unexpected GitHub digest', { requests: [api('4.11.0')] });
});

for (const sha of ['', sha256(goodZip)]) {
  test(`fails on a digest that is not SHA-256${sha ? ', even with a sha256 pin' : ''}`, () => {
    const routes = routes411({ digest: `sha512:${sha256(goodZip)}` });
    assertFailed(run({ sha, routes }), 'Unexpected GitHub digest', { requests: [api('4.11.0')] });
  });
}

for (const sha of [`sha256:${sha256(goodZip)}`, sha256(goodZip).slice(1), `${sha256(goodZip)}0`, 'g'.repeat(64)]) {
  test(`rejects sha256 "${sha}"`, () => assertFailed(run({ sha }), 'sha256 must be', { requests: [] }));
}

test('fails before downloading when the sha256 pin differs from the GitHub digest', () => {
  assertFailed(run({ sha: sha256(brokenZip) }), 'differs from the GitHub digest', { requests: [api('4.11.0')] });
});

test('fails when the download does not match the digest', () => {
  assertFailed(run({ routes: routes411({ digest: `sha256:${sha256(brokenZip)}` }) }), 'SHA-256 of');
});

test('fails when the download fails', () => {
  assertFailed(run({ routes: routes411({ download: { status: 404 } }) }), 'HTTP 404');
});

test('retries a download that fails with a server error', () => {
  const result = run({ routes: routes411({ download: [{ status: 503 }, { file: goodZip }] }) });
  assertInstalled(result);
  assert.equal(result.requests.length, 3);
});

test('retries a download whose body is cut off', () => {
  const result = run({ routes: routes411({ download: [{ cutOff: true }, { file: goodZip }] }) });
  assertInstalled(result);
  assert.equal(result.requests.length, 3);
});

test('fails on a ZIP that does not extract', () => {
  assertFailed(run({ routes: routes411({ zip: brokenZip }) }), 'unzip', { started: true });
});

test('fails when dafny reports another version', () => {
  assertFailed(run({ routes: routes411({ zip: zip410 }) }), '--version printed', { started: true });
});

test('sends the token to the GitHub API only', () => {
  const [lookup, fetchZip] = run().requests;
  assert.equal(lookup.headers.Authorization, 'Bearer test-token');
  assert.equal(fetchZip.headers.Authorization, undefined);
});

test('does not send the token outside github.com', () => {
  const [lookup] = run({ env: { GITHUB_SERVER_URL: 'https://ghes.example.com' } }).requests;
  assert.equal(lookup.headers.Authorization, undefined);
});
