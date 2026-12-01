---
title: Resources and folders
sidebar_position: 1.7
---

# Resources and folders

## Where the list comes from

What Kora can install is read from the [txAdmin recipe](./txadmin-recipe.md) (`recipe.yaml` in the `txAdminRecipe` repository). Each resource there has a few `# @kora` comment lines: its id, its kind, its group, what it depends on and what it conflicts with. A txAdmin deploy and the installer therefore install the same things. If GitHub cannot be reached, Kora uses the copy of the recipe that is built into the installer and says so.

The exact commit of each released version comes from the `# @kora release:` lines in the same recipe, so a released install stays pinned. A resource with no release line is installed from its `main` branch.

| Kind | What it means in the installer |
| --- | --- |
| `core` | Always installed, cannot be unticked. |
| `default` | Installed by default (`--resources all`); you may untick it. |
| `optional` | Off until you pick it (or something you picked needs it). |
| `dev` | Only offered to development servers. |

### Groups

The picker shows resources by group: Framework, Gameplay, Standalone, Maps, Peds, Compatibility, Bridges and Tools. A group only decides where a resource is listed. Where it is installed comes from the recipe (`[kora]`, `[compat]`, `[bridges]` and so on).

### Conflicts

Two resources can replace each other, for example a compatibility copy of a library and the real one. The recipe lists that as `conflictsWith`. Kora refuses to pick both, in the panel ("X and Y replace each other: untick one"), with `--resources` and in the API, and it also counts what you already have installed.

## Resource types

Every resource has a type, which follows its group.

| Type | What it is |
| --- | --- |
| **default** | The Kora resources themselves (including what they need to run). This is what `--resources all` and the default selection mean. |
| **compat** | Compatibility resources, for example the `oxmysql` and `mysql-async` placeholders. `ox_lib`, `qb-core` and `PolyZone` are hosted by `kora_lib` and are not installed. |
| **bridge** | Bridges between Kora and other frameworks. |
| **creator** | Resources by third-party creators, grouped by creator. |

Compat, bridge and creator resources are not selected by default, unless the recipe marks them `default` (the compatibility copies of `oxmysql` and `mysql-async` are). `--resources all` installs the `core` and `default` resources. The rest is installed only when you choose it, or when something you chose needs it.

### Dependencies

A resource can depend on others (`dependsOn`), across types. Choosing a resource selects everything it needs, and those dependencies stay selected for as long as something needs them. On the command line, dependencies are added for you too (see [`--resources`](./commands.md#kora-install) and [Add resources](./add-resources.md)).

### Bridge libraries

The catalog includes these third-party bridge libraries:

- `community_bridge` ([TheOrderFivem/community_bridge](https://github.com/TheOrderFivem/community_bridge)). It needs `oxmysql`, which is selected for you. Its `@ox_lib` include is served by `kora_lib`; it needs `add_filesystem_permission kora_lib write community_bridge` in `server.cfg`.
- `loaf_lib` ([loaf-scripts/loaf_lib](https://github.com/loaf-scripts/loaf_lib)).
- `Newb_Bridge` ([MrNewb/Newb_Bridge](https://github.com/MrNewb/Newb_Bridge)). It needs `oxmysql`, which is selected for you. Its `@ox_lib` include is served by `kora_lib`; it needs `add_filesystem_permission kora_lib write Newb_Bridge` in `server.cfg`.

Kora does not provide support for these libraries; they are included for convenience, and some of them need their own setup.

### Pinned, never forked

Bridge and creator resources are installed at an exact commit, never as a fork, even in [development mode](./dev-mode.md), so they cannot change under you. A release without a tag is pinned by its commit.

## Folder layout of a new server

A new server has these folders under `resources/`:

| Folder | Holds |
| --- | --- |
| `[cfx-default]` | The default Cfx.re resources. |
| `[compat]` | Compatibility resources you chose. |
| `[kora]` | The Kora resources. |
| `[bridges]` | Bridge resources you chose. |
| `[creators]/[<creator>]` | Creator resources, one folder per creator. |
| `[addons]` | Empty, for your own scripts. |
| `[streamedassets]/[cars]`, `[maps]`, `[props]`, `[peds]` | Empty, for your own streamed assets. |
| `[paid]` | [Paid assets](./paid-assets.md) from the Cfx.re Portal, created when you import the first one. Each gets its own `ensure <name>` line. |

`server.cfg` starts whole folders, not single resources. It contains one `ensure [folder]` line per folder, in this order:

```cfg title="server.cfg"
ensure [cfx-default]
ensure [compat]
ensure [kora]
ensure [bridges]
ensure [creators]
ensure [addons]
ensure [streamedassets]
```

A folder that holds no installed resource is left out, so for a default install you get `ensure [kora]`, `ensure [addons]` and `ensure [streamedassets]` (plus `[cfx-default]` if it holds a resource). `[addons]` and `[streamedassets]` are always ensured.

### Where your own scripts and assets go

Put your own scripts in `resources/[addons]`, and your own streamed assets (vehicles, maps, props, peds) in the matching folder under `resources/[streamedassets]`. Because `server.cfg` already ensures those two folders, anything you put there starts with the server and you do not need to edit `server.cfg`. Keep your own work out of `[kora]`, `[compat]`, `[bridges]`, `[creators]` and `[paid]`, which belong to the installer. Install paid assets with Kora rather than copying them into `[addons]` by hand (see [Paid assets](./paid-assets.md)).

### Existing servers

Servers installed by a version before v0.3.0 are **not rearranged**. Their folders and `server.cfg` stay as they are. When you [add resources](./add-resources.md) to such a server, nothing already installed is moved, renamed or removed; only the `ensure` lines that the new resources need are appended.
