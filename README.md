<h1 align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.png"><img src="docs/logo-light.png" alt="BuyThis" width="320"></picture></h1>

Pick your meals. Get one grocery list. Get pinged when it's time to cook.

Runs as a website you host yourself and as an Android app, from the same code. No account, no ads, and the Android app works offline.

- **173 recipes** with scaled ingredients, gear, steps, and calories and prices worked out from the ingredients
- **An honest week:** recipes, leftovers (which cook extra the meal before), eating out, or NIP: Nothing In Particular
- **One list:** the same ingredient from different recipes is merged across units, sorted by aisle and turned into what you actually buy ("buy 1 dozen · 4 left over")
- **Gear you're missing**, and only that
- **Reminders** counted back from dinner, plus "thaw the chicken" the night before

## Download

The [latest release](https://github.com/zannafella/BuyThis/releases/latest) has:

- **BuyThis.apk:** the Android app (Android 6 or newer)
- **BuyThis-website.zip:** the website, ready to run. Unzip it and double-click `Start BuyThis.bat`. It needs [Node.js](https://nodejs.org) 22 or newer, nothing else.

## Website from source

Needs [Node.js](https://nodejs.org) 22 or newer.

On Windows, double-click `Start BuyThis.bat`. To have it start with Windows and run without a window, double-click `Start with Windows.bat`; do it again to turn that off. Anywhere else:

```
npm install
npm run build
npm run serve
```

It prints the address for this PC and for phones on the same Wi-Fi; on this PC, Settings shows the phone one too. `localhost` only works on the PC itself. Add `-- --port 8081` for another port, or `-- --local` to keep it to this PC. It only serves the built site, so nothing you type is sent to it: each browser keeps its own data, and Settings has a backup to move it.

Browsers only allow notifications on HTTPS or on the PC itself, and only while the page is open. For real reminders use the Android app, or add them to your calendar from the Week screen.

## Android app from source

Build the APK with JDK 21 and an Android SDK (platform 35):

```
npm run apk
```

This makes `release/BuyThis.apk`. The website then offers it as a download too, at `/BuyThis.apk`.

## Working on it

```
npm run dev         # live preview on http://localhost:5178
npm test            # units, merging, packs, dates, reminders, recipe data, server
npm run typecheck
```

| Where | What |
| --- | --- |
| `src/data/*.json` | Recipes, ingredient catalog (conversions, packs, prices, calories), gear |
| `src/engine/` | All the logic, without any UI |
| `src/store.ts` | Saved state and every action |
| `src/ui/` | Screens |
| `src/platform.ts` | Everything that differs between Android and a browser |
| `server/server.mjs` | The web server, no dependencies |

To add recipes in bulk, hand [the recipe mission](docs/RECIPE-MISSION.md) to a person or an AI agent and put the JSON files they return in `recipes-inbox/`. Then (Node.js 24):

```
node tools/recipes.mjs check    # what is wrong with them, changes nothing
node tools/recipes.mjs merge    # add the ones that pass, leave out the rest
npm test
```

To add one by hand, add an object to `src/data/recipes.json` that uses ingredient and gear ids from the other two files, then run `npm test`. The tests catch unknown ids, units that can't be merged, absurd amounts, wrong calories and meat in vegetarian recipes.

Prices are rough US averages, not live. Staples like eggs, milk, chicken and beef follow 2026 averages that price trackers publish from Bureau of Labor Statistics data; the rest are estimates of store-brand prices.
