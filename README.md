# Setup Dafny Lite

A GitHub Action that installs an official [Dafny](https://github.com/dafny-lang/dafny) release and nothing else.
It downloads the release ZIP for the runner, checks its SHA-256 against the digest GitHub reports for that asset, unpacks it, and puts `dafny` on `PATH`.

## Why not dafny-lang/setup-dafny-action?

[dafny-lang/setup-dafny-action](https://github.com/dafny-lang/setup-dafny-action) also installs .NET, Node.js and report tools.
That helps when you need them, but it changes toolchains your job may already have set up.

This action only downloads, verifies, extracts and adds Dafny to `PATH`.
Dafny's release ZIPs bundle their own .NET runtime, so the action installs nothing else and changes nothing but `PATH`.
The action itself runs on the Node.js runtime bundled with the Actions runner, not on any Node.js your job sets up.

## Usage

```yaml
steps:
  - uses: actions/checkout@v7
  - uses: jsoizo/setup-dafny@v1
    with:
      dafny-version: 4.11.0
  - run: dafny verify dfyconfig.toml
```

The `v1` tag moves to each new v1.x release. To make sure later changes to the tag cannot change what runs in your workflow, pin the full commit SHA of a release instead, such as `jsoizo/setup-dafny@<commit SHA> # v1.0.0`.

## Inputs

| Name | Required | Description |
| --- | --- | --- |
| `dafny-version` | yes | Exact release, such as `4.11.0` or `v4.11.0`. `latest`, ranges, nightly builds and prerelease suffixes are rejected. |
| `sha256` | no | Expected SHA-256 of the ZIP for this runner, as 64 hex characters. It must match both the digest GitHub reports and the downloaded file. |
| `token` | no | Token for the GitHub API request that looks up the release. Defaults to the workflow token; you do not need to set it. It is sent only when the workflow runs on github.com. |

## Outputs

| Name | Description |
| --- | --- |
| `dafny-version` | Installed version, without a leading `v`. |
| `dafny-path` | Absolute path of the `dafny` executable. |

Dafny is installed under `$RUNNER_TEMP/setup-dafny/<version>/dafny`, so it goes away with the job.

## Supported platforms and versions

| Runner | Release asset used |
| --- | --- |
| Linux x64 | `dafny-<version>-x64-ubuntu-<os version>.zip` |
| macOS x64 | `dafny-<version>-x64-macos-<os version>.zip` |
| macOS arm64 | `dafny-<version>-arm64-macos-<os version>.zip` |

The action fails on Linux arm64, where Dafny publishes no build, and on Windows, which v1 does not support.
Besides the runner's own Node.js, the action needs only `unzip`, plus `ldconfig` on Linux.
GitHub-hosted runners have both; self-hosted runners are not tested.

In practice the action supports Dafny 4.11.0 and later (see [Checksums](#checksums)).

CI runs the action with Dafny 4.11.0 on `ubuntu-22.04`, `ubuntu-24.04`, `ubuntu-26.04`, `macos-15-intel`, `macos-26-intel`, `macos-15` and `macos-26`, and in an `ubuntu:22.04` container that has only `unzip` and `libicu70` added.
Each run checks that `dafny` verifies a correct program and rejects a broken one.
On the hosted runners, CI also checks that `PATH` gains only the Dafny directory and that `dotnet` and `node` are unchanged.
CI also expects the action to fail on `ubuntu-24.04-arm` and in the container before ICU is installed.

## Checksums

The action reads the release from the GitHub API and requires the asset's `digest` field (`sha256:...`).
If GitHub reports no digest, the action fails, even when you pass `sha256`.
Dafny releases before 4.11.0 have no digest, so they are not supported.
The downloaded ZIP must match the digest; otherwise the action stops before extracting anything.

To pin the checksum, pass `sha256`. You can list the digests with:

```sh
curl -s https://api.github.com/repos/dafny-lang/dafny/releases/tags/v4.11.0 \
  | jq -r '.assets[] | "\(.digest | ltrimstr("sha256:"))  \(.name)"'
```

You can also download the ZIP yourself and run `shasum -a 256` on it.
Each platform has its own ZIP and digest, so in a matrix pass the value for each runner.
A pin makes the action fail if the asset is later replaced.

The digest proves that you received the bytes that were uploaded to the release.
It is not a signature: if the Dafny release process or account were compromised, a malicious ZIP would come with a matching digest, and a pin taken after that point would match it too.

## Linux needs ICU

Dafny's bundled .NET runtime needs ICU (`libicu`) on Linux.
GitHub-hosted Ubuntu runners already have it; a plain `ubuntu:22.04` container does not.
Before downloading, the action looks for `libicuuc` with `ldconfig -p` and fails early if it is missing.
Install it first, for example `libicu70` on Ubuntu 22.04 or `libicu74` on Ubuntu 24.04:

```yaml
jobs:
  verify:
    runs-on: ubuntu-24.04
    container: ubuntu:22.04
    steps:
      - run: apt-get update && apt-get install -y --no-install-recommends unzip libicu70
      - uses: actions/checkout@v7
      - uses: jsoizo/setup-dafny@v1
        with:
          dafny-version: 4.11.0
      - run: dafny verify dfyconfig.toml
```

If you run .NET without ICU on purpose, set `DOTNET_SYSTEM_GLOBALIZATION_INVARIANT` to `1` or `true`; the action then skips the check.

## Out of scope

This action does not set up the toolchains needed to compile Dafny to other languages (.NET SDK, Java, Go, Python, Node.js).
Use their own setup actions for that.

v1 also does not:

- resolve `latest`, version ranges or nightly builds
- download from other URLs or mirrors
- cache Dafny between jobs
- run `dafny verify` for you
- install report tools
- support Windows or Linux arm64

## License

[MIT](LICENSE)
