---
title: Request validation and rate limits
sidebar_position: 8
---

# Request validation and rate limits

Kora Framework validates what clients send on the server. This page covers the
shared `Kora.guard` helpers, the default request limit, and the options that
change them. Every behaviour change listed here has one config option that
restores the previous behaviour.

## Kora.guard

`Kora.guard` lives in `kora_lib` and is available in server scripts. Every
function reports failure through its return values and never raises.

| Function | Purpose |
| --- | --- |
| `Kora.guard.rate(src, key, max, windowMs)` | Allows `max` calls per fixed window for a player and key. Always allows when `Config.guard.rateLimits` is `false`. |
| `Kora.guard.amount(value, opts?)` | Returns a clean number within `min` and `max`, or `nil`. |
| `Kora.guard.string(value, opts?)` | Returns a clean string within a length and pattern, or `nil`. |
| `Kora.guard.player(src, target, opts?)` | Checks that a target is online, is not the caller, and is in range. |
| `Kora.guard.near(src, coords, radius?)` | Non-raising distance check. |
| `Kora.guard.job(src, opts)` | Checks job name, type, duty and grade. |
| `Kora.guard.busy(src, key)` | In-flight lock; returns a release function. |
| `Kora.guard.violation(src, code, detail?)` | Records a rejected request and applies the violation policy. |

Use it at the top of a handler that a client can reach:

```lua
Kora.events.register('shop:buy', function(src, item, count)
    local amount = Kora.guard.amount(count, { min = 1, max = 50 })
    if not amount then
        Kora.guard.violation(src, 'shop.amount')
        return
    end
    -- ...
end)
```

### Violation policy

A rejected request is dropped and logged. A player who repeats violations is
kicked, never banned. Configure the policy in `kora_lib/server/config.lua`:

```lua
Config.guard = {
    kickAfter = 25,              -- violations inside kickWindow before a kick; 0 disables kicking
    kickWindow = 5,              -- minutes
    logFile = 'logs/guard.log',  -- relative to kora_lib; false disables the file log
    discordWebhook = '',         -- optional; leave empty to keep violations out of Discord
}
```

Violations go to the console log and to `logs/guard.log`. Discord reporting
happens only when `discordWebhook` is set.

## Default rate limit

`Kora.events.register` and `Kora.callback.register` limit every registration
that does not pass its own `rateLimit` to 120 requests per 10 seconds per
player. Extra requests are dropped and counted as violations.

```lua
Config.guard.defaultRateLimit = {
    max = 120,
    window = 10000,
    exempt = {},                        -- exact names that stay unlimited
    exemptPrefixes = { 'kora_phone:' }, -- name prefixes that stay unlimited
}
```

- Pass `rateLimit = false` when registering to opt a single handler out.
- Set `Config.guard.defaultRateLimit = false` to turn the default off for the whole server.

### One switch for every rate limit

Set `Config.guard.rateLimits = false` in `kora_lib/server/config.lua` to turn
off every rate limit added in this pass in one step. It disables the default
registration limit and makes `Kora.guard.rate` always allow, so the per-handler
limits in the Kora resources (which go through `Kora.guard.rate`) stop applying
too. Registrations that set their own `rateLimit` keep it. The default is
`true`. Restart `kora_lib` after changing it.

## Options added by the hardening pass

| Resource | Option | Default | Effect |
| --- | --- | --- | --- |
| kora_lib | `Config.guard.defaultRateLimit` | 120 per 10 s | Default limit for client-reachable registrations. `false` disables it. |
| kora_lib | `Config.guard.rateLimits` | `true` | One switch for every guard rate limit. `false` disables the default registration limit and all `Kora.guard.rate` limits. |
| kora_lib | `Config.guard.kickAfter`, `kickWindow` | 25 per 5 min | Violations before a kick. `kickAfter = 0` disables kicking. |
| kora_sound | `Config.allowClientBroadcast` | `false` | Legacy client events that play sounds for other players. `true` restores them. |
| kora_sound | `Config.rateMax`, `Config.rateWindowMs`, `Config.clientMaxDistance` | 4 per 2000 ms, 50.0 | Per-player limit and radius cap for the legacy events. |
| kora_police | `Config.plateFlags.restrictToPolice` | `true` | Only police report or look up flagged plates. `false` restores open access. |
| kora_police | `Config.jail.maxMinutes`, `Config.jail.maxDistance` | 120, 10.0 | Longest sentence and booking distance. `0` and `false` remove them. |
| kora_police | `Config.impound.requireLotProximity` | `true` | Impound retrieval needs the player near a lot. `false` restores the old behaviour. |
| kora_businesses | `Tow.validateRuns`, `Tow.maxPerRun` | `true`, 10 | Travel-time and per-run checks for tow jobs. |
| kora_businesses | `Taxi.validateTrips` | `true` | In-vehicle, travel-time and rate checks for taxi trips. |
| kora_businesses | `Hotdog.PedCooldown` | 30000 | Buyer checks for hotdog sales. `false` restores the old behaviour. |
| kora_taxi | `Config.validateTrips` | `true` | Same checks for the standalone taxi resource. |
| kora_hotdogjob | `Config.PedCooldown` | 30000 | Same buyer checks for the standalone hotdog resource. `false` restores the old behaviour. |
| kora_banking | `Config.requestRateLimit` | 30 per 10 s | Limit on bank requests and `/givecash`. `max = 0` disables it. |
| kora_inventory | `Config.kora_inventory.requestRateLimit` | 300 per 10 s | Limit across every inventory request channel. `max = 0` disables it. |
| kora_core | `Config.identity.requestRateLimit` | 8 per 10 s | Character menu requests. `max = 0` disables it. |
| kora_core | `Config.compat.adminNetEvents` | `false` | Registers the legacy open/close and teleport echo events. |
| kora_ambulance | `Config.compat.rateLimitEvents` | `true` | Per-player limit on legacy `hospital:*` events. `false` removes it. |

Each resource documents its own options in its configuration page.

## Merge and upgrade note

Resources that call `Kora.guard` need a `kora_lib` version that includes it.
Update `kora_lib` first, then the resources.
