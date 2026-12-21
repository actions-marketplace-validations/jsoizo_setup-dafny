# Setup Dafny

This action installs an official [Dafny](https://github.com/dafny-lang/dafny) release and adds `dafny` to `PATH`.

Unlike [dafny-lang/setup-dafny-action](https://github.com/dafny-lang/setup-dafny-action), it does not install .NET, Node.js, or report tools, so existing toolchains on the runner remain unchanged.
Each Dafny release ZIP includes a .NET runtime, and this action runs on the runner's bundled Node.js 24 runtime.

## Usage

```yaml
steps:
  - uses: actions/checkout@v7
  - uses: jsoizo/setup-dafny@v1
    with:
      dafny-version: 4.11.0
  - run: dafny verify dfyconfig.toml
```

### Dafny 4.10.0 and earlier

GitHub does not provide a SHA-256 digest for these releases, so unless you set `sha256`, the action skips checksum verification and logs a warning.
To verify the archive, set `sha256` to the expected digest for your runner:

```yaml
- uses: jsoizo/setup-dafny@v1
  with:
    dafny-version: 4.10.0
    sha256: 5405319500f3ceed7ff310c0fca92dec91913bb5a6905ccd51cc43027fb4001d # dafny-4.10.0-x64-ubuntu-20.04.zip
```

CI tests Dafny 4.10.0 on `ubuntu-24.04`. Dafny 3.12.0 and earlier are not supported because their release assets use a different naming scheme (such as `osx`) or include multiple Ubuntu builds.

## Inputs

| Name | Required | Default | Description |
| --- | --- | --- | --- |
| `dafny-version` | Yes | — | Exact release version, such as `4.11.0` or `v4.11.0`. Does not accept `latest`, version ranges, nightly builds, or prereleases. |
| `sha256` | No | `''` | Expected SHA-256 digest of the release ZIP for the runner (64 hexadecimal characters). |
| `token` | No | `${{ github.token }}` | Token for the GitHub API release lookup. Sent only when `GITHUB_SERVER_URL` is `https://github.com`. |

## Outputs

| Name | Description |
| --- | --- |
| `dafny-version` | Installed Dafny version without a leading `v`. |
| `dafny-path` | Absolute path to the `dafny` executable. |

The action installs Dafny under `$RUNNER_TEMP/setup-dafny/<version>/dafny`.

## Verification

Before extracting the archive, the action verifies its SHA-256 digest against the digest returned by the GitHub API (when available) and the `sha256` input (when provided).
If both are present, they must match; otherwise, the action fails before downloading.
Setting `sha256` detects if a release asset is replaced after you record its digest, but neither check is a cryptographic signature.

## Supported platforms

| Runner | Release asset |
| --- | --- |
| Linux x64 | `dafny-<version>-x64-ubuntu-<os-version>.zip` |
| macOS x64 | `dafny-<version>-x64-macos-<os-version>.zip` |
| macOS arm64 | `dafny-<version>-arm64-macos-<os-version>.zip` |

Linux arm64 and Windows are not supported, and self-hosted runners are not tested.
In addition to the runner's Node.js 24 runtime, the action requires `unzip` (and `ldconfig` on Linux when checking for ICU).

On Linux, Dafny requires ICU (`libicu`), which is preinstalled on GitHub-hosted Ubuntu runners.
In a minimal container, install `unzip` and `libicu` first (for example, `apt-get update && apt-get install -y unzip libicu70` on `ubuntu:22.04`).
If ICU is missing, the action fails before downloading unless `DOTNET_SYSTEM_GLOBALIZATION_INVARIANT` is set to `1` or `true` (which skips the `ldconfig` check).

CI tests Dafny 4.11.0 on `ubuntu-22.04`, `ubuntu-24.04`, `ubuntu-26.04`, `macos-15-intel`, `macos-26-intel`, `macos-15`, and `macos-26`, confirming that only the Dafny directory is prepended to `PATH` and that `dotnet` and `node` resolve to the same paths and versions.
CI also tests Dafny 4.11.0 in an `ubuntu:22.04` container with only `unzip` and `libicu70` installed, and Dafny 4.10.0 on `ubuntu-24.04` with and without `sha256`.
Each installation test checks that `dafny verify` accepts a valid program and exits with code `4` for an invalid one.

## Not included

- Toolchains for compiling Dafny to target languages (.NET SDK, Java, Go, Python, Node.js)
- Custom download mirrors or caching
- Running `dafny verify` or other Dafny commands

## License

[MIT](LICENSE)
