---
title: Inventory artwork and the inventory bridge
sidebar_position: 8
---

# Inventory artwork and the inventory bridge

## One copy of item artwork

`kora_inventory/images/` is the only copy of item art that Kora ships. It is served
as `nui://kora_inventory/images/<file>` and is WebP only; new art is added as WebP.
The old `html/images/` folder (PNG and WebP duplicates) is gone, and so are the
`ox_inventory` and `qb-inventory` image stubs that copied art into other resources.

Every `image` in the item and weapon definitions (`kora_core/shared/items.lua` and
`shared/weapons.lua`) must exist in `images/`. CI in `kora_inventory` runs
`.workspace/tools/check_item_images.lua` and fails if one is missing.

### Choosing image sources

`Config.kora_inventory.ui.images.sources` is an ordered list of `nui://` bases. The
inventory tries each source for an item until one loads and remembers the one that
worked. The default is only kora_inventory's own folder. If you also run another
inventory and want to reuse its art, append its base:

```lua
ui = {
    images = {
        sources = {
            'nui://kora_inventory/images',
            'nui://ox_inventory/web/images', -- or nui://qb-inventory/html/images, nui://qs-inventory/html/images
        },
    },
},
```

At most three sources are used, invalid entries are dropped, and other inventories
are never installed by Kora. `https://` bases are ignored unless
`ui.images.allowRemote = true`. `ui.images.localPath` still works for one release as
the first source and then goes away.

Other resources that show item art in their own NUI should ask the inventory instead
of hardcoding a path: `Kora.bridge.imageUrl(name)` (client).

The `inventory-images` repository stays as the upload and CDN source for now. Runtime
art comes from `kora_inventory/images/`; the two sets are identical.

## The inventory bridge

Resources call `Kora.bridge.hasItem`, `addItem`, `removeItem`, `canAddItem`,
`setItemInfo`, `getFreeWeight` and `createInventory` (server) and `hasItem`,
`imageUrl` (client) instead of `exports['qb-inventory']` or `exports.ox_inventory`.
`Config.Bridge.inventory` in kora_lib selects the provider: `kora_inventory`
(default, qb-inventory-shaped exports) or `ox_inventory`. See `docs/api/bridge.md` in
kora_lib for signatures. Update kora_lib before the resources that use these calls.
