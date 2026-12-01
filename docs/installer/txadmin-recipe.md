---
title: txAdmin recipe or installer
sidebar_position: 2.5
---

# txAdmin recipe or installer

There are two ways to set up a Kora server. Choose by how you run your server.

| | Kora installer | txAdmin recipe |
| --- | --- | --- |
| Needs | The `kora` program on the machine | A txAdmin you already run; no account needed |
| Production or development | You choose | No choice: recipes from the website pin releases; the [official `recipe.yaml`](#the-official-recipe-file) follows `main` |
| Result | A guided, resumable install that also sets up database, service and firewall, then [Kora Panel](./panel.md) to manage and update the server | txAdmin downloads the resources and writes your `server.cfg` |

If you are not sure, the installer is the guided way. The recipe is for people who already run txAdmin. For the plain recipe with every default resource, see [Installation](../installation.md).

## Getting the installer

Linux:

```sh
curl -fsSL https://github.com/KoraFiveM/kora-installer/releases/download/v0.5.0/install.sh | sh
```

Windows (PowerShell):

```powershell
irm https://github.com/KoraFiveM/kora-installer/releases/download/v0.5.0/install.ps1 | iex
```

The scripts check the download's SHA-256, keep the previous version as `kora.previous` (`kora.exe.previous` on Windows) and then open Kora Panel. Each [release](https://github.com/KoraFiveM/kora-installer/releases) has its own scripts; use an explicit version number. Details in [Install on Linux](./install-linux.md) and [Install on Windows](./install-windows.md).

Setup codes from the website no longer exist (removed in installer v0.4.0).

## Getting the recipe

On [koraframe.work/installer](https://koraframe.work/installer), pick your resources (compat, bridges and creator resources are never selected by default, see [Resources and folders](./resources.md)). Then use any of:

- **Remote URL.** Copy the link and paste it into txAdmin's **Deploy server**, **Remote URL**. The link carries your selection, so it works without an account.
- **Download.** Download `recipe.yaml` and use it in txAdmin.
- **Paste import.** Paste a Kora `recipe.yaml` into the **Import a recipe.yaml** box to load its selection back into the picker. Only downloads of resources in the recipe are accepted; anything else rejects the paste, and the YAML is only read, never run.

The recipe writes the same [folder layout](./resources.md#folder-layout-of-a-new-server) as the installer, with one `ensure [folder]` line per folder in `server.cfg`.

## The official recipe file

The recipe the installer and txAdmin share is [`recipe.yaml`](https://raw.githubusercontent.com/KoraFiveM/txAdminRecipe/main/recipe.yaml) in the `txAdminRecipe` repository. It is written by hand and is the one list of what a Kora server consists of. It always installs the current `main` of every Kora resource; production installs of the installer instead pin released versions.

It has no pauses between downloads and uses the same folders as the installer: `[cfx-default]`, `[default-maps]`, `[compat]`, `[kora]` and `[bridges]`. Resources start in the order of their `dependency` entries, and `server.cfg` ensures folders only.

Every resource is one block of `# @kora` comment lines followed by one `download_github` task:

```yaml
# @kora id: kora-lib
# @kora kind: core
# @kora group: framework
# @kora dependsOn: [kora-theme]
# @kora description: Shared utility library for Kora resources.
- action: download_github
  src: https://github.com/KoraFiveM/kora_lib
  ref: main
  dest: ./resources/[kora]/kora_lib
```

| Key | Required | Meaning |
| --- | --- | --- |
| `id` | yes | Unique lower-kebab-case id, the same id the docs site uses. |
| `kind` | yes | `core`: always installed. `default`: installed unless you untick it. `optional`: off by default. `dev`: dev servers only. |
| `group` | yes | `framework`, `gameplay`, `standalone`, `maps`, `compat`, `bridges`, `peds` or `tools`. |
| `dependsOn` | no | Flow list of ids, `[a, b]`. They are installed too, and must appear earlier in the file. |
| `conflictsWith` | no | Flow list of ids that must not be enabled together. |
| `description` | yes | One line shown by the installer. |
| `requires` | no | A hint such as `third-party, may need its own setup`. `private` means the repository is not public. |
| `section` | no | Section title shown above the block. |

`core` and `default` blocks are active. `optional` and `dev` blocks are commented out with `# ` in front of each task line; remove those `# ` prefixes to enable one. Unknown keys are rejected by the recipe's CI, and CI enables every commented block to check that it would still deploy.

### Enable an optional resource in txAdmin

txAdmin cannot ask what you want. Copy `recipe.yaml`, remove the leading `# ` from the task lines of each block you want (and of the blocks it lists in `dependsOn`), and use your copy as the template. Bridge blocks also need `ensure [bridges]` uncommented in `server.cfg`, and the block's `add_filesystem_permission kora_lib write <resource>` line (`qbx_core`, `community_bridge` or `Newb_Bridge`) uncommented in the manifest patch permissions section. Those manifests include `@ox_lib`, which `kora_lib` rewrites at boot; see [Legacy resource compatibility](https://github.com/KoraFiveM/kora_lib/blob/main/.workspace/docs/legacy-compat.md). The recipe no longer installs `ox_lib`, `qb-core` or `PolyZone`. The Kora installer does this for you with a picker.

Optional blocks today: `kora-peds`, `coffee-banking` (example), the third-party bridges `community-bridge`, `loaf-lib` and `newb-bridge`, and `kora-bridge` (**experimental** ESX Legacy / Qbox compatibility, in a private repository for now). `dev` blocks (unreleased resources and test tools) live in the same file for dev servers only; several are in private repositories.

## Pauses in recipes from the website

Recipes generated on the website wait 5 seconds (`waste_time`) between downloads. This keeps txAdmin from hitting GitHub's rate limits, so a deployment with many resources takes a few minutes.

## The installer reads this recipe

Kora Installer reads the same `recipe.yaml` to know what it can install (the `# @kora` lines: id, kind, group, `dependsOn`, `conflictsWith`). See [Resources and folders](./resources.md#where-the-list-comes-from). The installer downloads `recipe.yaml`, `server.cfg`, `permissions.cfg` and `kora.sql` at a pinned commit and uses a bundled copy only when GitHub cannot be reached.
