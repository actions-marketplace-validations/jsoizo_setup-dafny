# Setup Dafny Lite

Installs an official [Dafny](https://github.com/dafny-lang/dafny) release and puts `dafny` on `PATH`.

Unlike [dafny-lang/setup-dafny-action](https://github.com/dafny-lang/setup-dafny-action), it does not install .NET, Node.js or report tools, so your job's toolchains stay as they are.
Dafny's release ZIPs bundle their own .NET runtime, and the action runs on the Node.js bundled with the Actions runner.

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

GitHub reports no SHA-256 digest for these releases, so the action installs them unchecked and prints a warning.
To check the ZIP, pass its SHA-256 for your runner:

```yaml
- uses: jsoizo/setup-dafny@v1
  with:
    dafny-version: 4.10.0
    sha256: 5405319500f3ceed7ff310c0fca92dec91913bb5a6905ccd51cc43027fb4001d # dafny-4.10.0-x64-ubuntu-20.04.zip
```

CI tests 4.10.0. Dafny 3.12.0 and earlier name their ZIPs differently and are not supported.

## Inputs

| Name | Required | Description |
| --- | --- | --- |
| `dafny-version` | yes | Exact release, such as `4.11.0` or `v4.11.0`. No `latest`, ranges or nightly builds. |
| `sha256` | no | SHA-256 of the release ZIP for this runner, as 64 hex characters. |
| `token` | no | Token for the GitHub API request. Defaults to the workflow token and is sent only on github.com. |

## Outputs

| Name | Description |
| --- | --- |
| `dafny-version` | Installed version, without a leading `v`. |
| `dafny-path` | Absolute path of the `dafny` executable. |

Dafny is installed under `$RUNNER_TEMP/setup-dafny/<version>/dafny`.

## Verification

Before extracting the ZIP, the action checks it against the SHA-256 digest GitHub reports for the release asset, if any, and against `sha256` if given.
A pin also catches a ZIP replaced after you recorded it. Neither is a signature.

## Platforms

| Runner | Release asset |
| --- | --- |
| Linux x64 | `dafny-<version>-x64-ubuntu-*.zip` |
| macOS x64 | `dafny-<version>-x64-macos-*.zip` |
| macOS arm64 | `dafny-<version>-arm64-macos-*.zip` |

Linux arm64 and Windows are not supported, and self-hosted runners are not tested.
Besides the runner's Node.js, the action needs `unzip`, plus `ldconfig` on Linux.

On Linux, Dafny needs ICU (`libicu`).
GitHub-hosted runners have it. In a bare container, install it first, for example `apt-get update && apt-get install -y unzip libicu70` on `ubuntu:22.04`.
The action fails before downloading if ICU is missing, unless `DOTNET_SYSTEM_GLOBALIZATION_INVARIANT` is `1` or `true`.

CI installs Dafny 4.11.0 on `ubuntu-22.04`, `ubuntu-24.04`, `ubuntu-26.04`, `macos-15-intel`, `macos-26-intel`, `macos-15` and `macos-26`, and checks that `dotnet`, `node` and the rest of `PATH` stay the same.
It also installs 4.11.0 in an `ubuntu:22.04` container with only `unzip` and `libicu70` added, and 4.10.0 with and without `sha256` on `ubuntu-24.04`.
Each install verifies a correct program and rejects a broken one.

## Not included

- Toolchains for compiling Dafny to other languages (.NET SDK, Java, Go, Python, Node.js)
- Mirrors and caching
- Running `dafny verify` for you

## License

[MIT](LICENSE)
