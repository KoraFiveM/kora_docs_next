---
title: QBCore and Qbox compatibility (beta)
sidebar_position: 8
---

# QBCore and Qbox compatibility (beta)

Kora is its own framework. It also runs scripts written for **QBCore** and **Qbox** without edits, so you can bring your existing scripts with you. This support is **compatible (beta)**: the names and shapes scripts call are in place and checked automatically, but behaviour has not yet been verified against a full set of real third-party scripts. Do not read "beta" as "full parity".

## What is covered

| Layer | Status | Where it lives |
|---|---|---|
| QBCore core (`exports['qb-core']`, `QBCore.Functions`, `QBCore.Player`, player object, `QBCore:*` events, stock commands) | Compatible (beta) | `kora_core` |
| QB UI resources: `qb-menu`, `qb-input`, `qb-radialmenu`, `qb-minigames`, `progressbar` | Compatible (beta) | `kora_lib`, under `modules/bridge/compat/qb/ui` |
| `oxmysql`, `mysql-async` placeholders | Compatible (beta) | standalone `compat` resources |
| `ox_lib`, `@qb-core/shared/*` and `@PolyZone/*` includes | Compatible (beta) | `kora_lib` rewrites the include at boot (see below) |
| `qb-inventory` / `ox_inventory`, `qb-target` / `ox_target` exports and events (not covered by the parity report) | Compatible (beta) | `kora_inventory`, `kora_target` |
| Qbox (`qbx_core`, `qbx_vehicles`) | Compatible (beta), opt-in | the optional `kora_bridge` package (not installed by default) |
| ESX | Experimental, opt-in | the optional `kora_bridge` package (not installed by default) |

Native Kora resources do not need any of this. The compatibility code only translates calls from foreign scripts into Kora calls.

## Known differences

- Kora keeps job and gang grades **1-based** internally. The compatibility layer converts to the **0-based** grades QBCore and Qbox scripts expect. Scripts that read Kora's own player data directly see 1-based grades.
- Kora has its own database schema and character system. Scripts that read QB tables such as `players` or `player_vehicles` directly with SQL are not covered yet.
- The Qbox job and gang registry writers (`CreateJob`, `UpsertJobData`, ...) exist but are unsupported: the registry belongs to `kora_core`, so they log a warning and return `false`.
- Real `qb-core` or `qbx_core` resources must not run next to the compatibility layer. Start only one. The same goes for `ox_lib` and `PolyZone`: do not install or ensure them.
- `ox_lib`, `qb-core` and `PolyZone` are not separate resources any more. `kora_lib` hosts them and rewrites a script's `@ox_lib/...`, `@qb-core/shared/*.lua`, `@qb-core/config.lua` and `@PolyZone/...` includes when the server starts. Includes with no `kora_lib` equivalent are left alone and logged.
- A new `kora_core:server:jobUpdate` and `kora_core:server:dutyChange` event exist for native scripts. The `QBCore:*` events are still sent to foreign scripts exactly as before.

## Checklist for trying a script

1. Install the script. For Qbox scripts also install the optional `kora_bridge` package. Do not install `ox_lib`, `qb-core` or `PolyZone`.
2. If the script's `fxmanifest.lua` includes `@ox_lib`, `@qb-core/` or `@PolyZone`, add a grant for it to `server.cfg`, above every `ensure` line:

   ```cfg title="server.cfg"
   add_filesystem_permission kora_lib write <resource_name>
   ```

   Without it FXServer blocks the rewrite and the script fails to start. See [Legacy resource compatibility](https://github.com/KoraFiveM/kora_lib/blob/main/.workspace/docs/legacy-compat.md).
3. Start the script and watch the console for a missing export or a `QBCore` warning.
4. Test the script's menus, input dialogs and progress bars. They run through Kora's own UI.
5. Test anything that changes money, items, jobs or duty, and check the result in game.
6. Test the script's commands, including permissions.
7. Restart the script and `kora_core` while connected and check the script recovers.
8. If something fails, report it with the script name, its version and the console output.

## Parity report

The static checker compares the exact names in pinned upstream releases with Kora's source. It proves a name **exists**. It does **not** prove the name behaves the same way, and names are matched without looking at the table they belong to, so a gap can be hidden by an unrelated name.

Pinned versions: qb-core v1.3.0 and qbx_core v1.24.1.

### qb-core v1.3.0 (`9b3cddc`)

| Surface | Upstream names | Found in Kora | Missing |
|---|---|---|---|
| Functions (server) | 64 | 64 | 0 |
| Functions (client) | 44 | 44 | 0 |
| Player (server) | 15 | 15 | 0 |
| Player object methods | 23 | 23 | 0 |
| Commands | 4 | 4 | 0 |
| Exports (server) | 23 | 23 | 0 |
| Events (QBCore:*) | 47 | 46 | 1 |

**Missing, Events (QBCore:*):** `QBCore:HasItem`

### qbx_core v1.24.1 (`5e43f63`)

| Surface | Upstream names | Found in Kora | Stubs | Missing |
|---|---|---|---|---|
| Exports (server) | 87 | 72 | 11 | 4 |
| Exports (client) | 14 | 14 | 0 | 0 |
| Events (qbx_core:*) | 28 | 9 | 0 | 19 |

**Stubs (the name exists but the export returns `false`, so it is not counted as found):** `CreateGangs`, `CreateJob`, `CreateJobs`, `RemoveGang`, `RemoveGangGrade`, `RemoveJob`, `RemoveJobGrade`, `UpsertGangData`, `UpsertGangGrade`, `UpsertJobData`, `UpsertJobGrade`

**Missing, Exports (server):** `DeleteVehicle`, `GetLocations`, `GetVehiclesByCategory`, `GetWeapons`

**Missing, Events (qbx_core:*):** `qbx_core:client:getVehiclesInRadius`, `qbx_core:client:onGangUpdate`, `qbx_core:client:onJobUpdate`, `qbx_core:client:removeVehZone`, `qbx_core:client:setHealth`, `qbx_core:client:spawnNoApartments`, `qbx_core:server:characterDeleted`, `qbx_core:server:createCharacter`, `qbx_core:server:deleteCharacter`, `qbx_core:server:getCharacters`, `qbx_core:server:getPreviewPedData`, `qbx_core:server:getVehiclesToSpawn`, `qbx_core:server:jobsconverted`, `qbx_core:server:loadCharacter`, `qbx_core:server:onGangUpdate`, `qbx_core:server:onJobUpdate`, `qbx_core:server:spawnVehicle`, `qbx_core:server:vehiclePositionChanged`, `qbx_core:server:vehiclePropsChanged`


### How to read this

- **Verified by the checker:** every pinned QBCore function, player method, command and server export has a definition in Kora. A test fails if one disappears.
- **Not verified:** how any of them behave. Behavioural checks with real QB and Qbox scripts are planned after release.
- **Qbox events:** most missing `qbx_core:*` events belong to Qbox's own character selection, spawn and vehicle persistence. Kora has its own multicharacter, spawn and garage resources, so scripts that listen to these events will not see them.
- **Qbox exports not present:** `DeleteVehicle`, `GetLocations`, `GetVehiclesByCategory`, `GetWeapons`.

Run the checker yourself from the `kora_core` repository:

```bash
lua5.4 .workspace/tools/parity/check.lua --bridge ../kora_bridge
```
