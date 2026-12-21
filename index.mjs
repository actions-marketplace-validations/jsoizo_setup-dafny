import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PLATFORMS = {
  'Linux-X64': 'x64-ubuntu',
  'macOS-X64': 'x64-macos',
  'macOS-ARM64': 'arm64-macos',
};

const env = process.env;

async function get(url, read, headers = {}) {
  for (let attempt = 1; ; attempt++) {
    let res;
    try {
      res = await fetch(url, { headers, signal: AbortSignal.timeout(300_000) });
      if (res.ok) return await read(res);
    } catch (error) {
      if (attempt === 3) throw error;
      res = undefined;
    }
    if (res && (attempt === 3 || (res.status < 500 && res.status !== 429))) {
      throw new Error(`GET ${url} returned HTTP ${res.status}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
  }
}

function hasIcu() {
  if (['1', 'true'].includes(env.DOTNET_SYSTEM_GLOBALIZATION_INVARIANT?.toLowerCase())) return true;
  return execFileSync('ldconfig', ['-p'], { encoding: 'utf8' }).includes('libicuuc.so');
}

async function main() {
  const version = (env['INPUT_DAFNY-VERSION'] ?? '').trim().replace(/^v/, '');
  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error(`dafny-version must be an exact release version such as 4.11.0, got "${env['INPUT_DAFNY-VERSION']}"`);
  }
  const pinned = env.INPUT_SHA256?.trim().toLowerCase();
  if (pinned && !/^[0-9a-f]{64}$/.test(pinned)) throw new Error(`sha256 must be 64 hexadecimal characters, got "${env.INPUT_SHA256}"`);
  const platform = PLATFORMS[`${env.RUNNER_OS}-${env.RUNNER_ARCH}`];
  if (!platform) throw new Error(`Unsupported platform: ${env.RUNNER_OS} ${env.RUNNER_ARCH} (supported: Linux x64, macOS x64, macOS arm64)`);
  if (env.RUNNER_OS === 'Linux' && !hasIcu()) {
    throw new Error('Dafny requires ICU on Linux. Install libicu (for example, libicu74 on Ubuntu 24.04) or set DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1.');
  }

  const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  if (env.INPUT_TOKEN && env.GITHUB_SERVER_URL === 'https://github.com') headers.Authorization = `Bearer ${env.INPUT_TOKEN}`;
  const release = await get(`https://api.github.com/repos/dafny-lang/dafny/releases/tags/v${version}`, (res) => res.json(), headers);
  if (release.prerelease) throw new Error(`v${version} is a prerelease and is not supported`);

  const prefix = `dafny-${version}-${platform}-`;
  const assets = release.assets.filter(({ name }) => name.startsWith(prefix) && /^\d+(\.\d+)*\.zip$/.test(name.slice(prefix.length)));
  if (assets.length !== 1) {
    throw new Error(`Expected 1 asset matching ${prefix}<os version>.zip in v${version}, found ${assets.length}: ${release.assets.map(({ name }) => name).join(', ')}`);
  }
  const [asset] = assets;

  const digest = /^sha256:([0-9a-f]{64})$/.exec(asset.digest ?? '')?.[1];
  if (asset.digest != null && !digest) throw new Error(`Unexpected GitHub digest format for ${asset.name}: ${asset.digest}`);
  if (digest && pinned && pinned !== digest) throw new Error(`sha256 input (${pinned}) differs from the GitHub digest (${digest}) for ${asset.name}`);
  const expected = digest ?? pinned;
  if (!expected) console.log(`::warning::No GitHub digest or sha256 input is available for ${asset.name}; its SHA-256 checksum was not checked.`);

  const zip = Buffer.from(await get(asset.browser_download_url, (res) => res.arrayBuffer()));
  const actual = createHash('sha256').update(zip).digest('hex');
  if (expected && actual !== expected) throw new Error(`SHA-256 of ${asset.name} is ${actual}, expected ${expected}`);

  const installDir = join(env.RUNNER_TEMP, 'setup-dafny', version);
  const dafny = join(installDir, 'dafny', 'dafny');
  try {
    rmSync(installDir, { recursive: true, force: true });
    mkdirSync(installDir, { recursive: true });
    const zipPath = join(installDir, asset.name);
    writeFileSync(zipPath, zip);
    execFileSync('unzip', ['-q', zipPath, '-d', installDir], { stdio: 'inherit' });
    rmSync(zipPath);
    const reported = execFileSync(dafny, ['--version'], { encoding: 'utf8' }).trim();
    if (reported.split('+')[0] !== version) throw new Error(`${dafny} --version printed "${reported}", expected ${version}`);
  } catch (error) {
    rmSync(installDir, { recursive: true, force: true });
    throw error;
  }

  appendFileSync(env.GITHUB_PATH, `${join(installDir, 'dafny')}\n`);
  appendFileSync(env.GITHUB_OUTPUT, `dafny-version=${version}\ndafny-path=${dafny}\n`);
  console.log(`Installed Dafny ${version} at ${dafny}`);
}

main().catch((error) => {
  console.log(`::error::${error.message}`);
  process.exitCode = 1;
});
