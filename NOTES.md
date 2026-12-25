# Notes for picking this up again

Started 2026-12-24 from ZannaFella's "BuyThis concept v2" and the HTML prototype. The prototype sets the look and wording; the concept doc sets the rules.

## Decisions

- **Cuisine is its own field** (`CUISINES` in `types.ts`), separate from the style tags, so "American" and "Comfort" can be combined. Searching "asian" finds all the Asian ones.

- **One code base:** Vite + Preact + TypeScript. Capacitor 7 wraps `dist/` for Android. 7, not newer, because it matches SDK platform 35 and JDK 21.
- **Prices are shown** (the doc's TL;DR and step 4), not only the three tiers its MVP list mentions. Cards show the cost of the amount used, the list shows whole packs. All from `buyAs` in `ingredients.json`.
- **Calories** are computed from `kcalPerUnit`; a test keeps `caloriesPerServing` in line. Change an ingredient amount, update the calories.
- **The plan is keyed by date**, so "Next week" turns into "Rest of week" by itself on Monday and last week can be repeated. Ticks belong to a shopping week. A tick remembers the amount: if the week later needs more, the item comes back.
- **Reminders sit on the Week screen**, as the concept asks (the prototype had them on the list).
- **Swipe-to-clear** became the prototype's X button plus Undo.
- `targetSdk 34`: 35 forces drawing under the system bars. Play Store would need 35+, a real signing key, and that layout work.
- The release APK is signed with the PC's Android debug key. Another PC's key can't update an installed app: uninstall first (save a backup).
- `USE_EXACT_ALARM` is allowed for alarm and calendar apps; Play review could question it.

- **Logo:** ZannaFella's mockup, redrawn in `src/art/mark.svg`. The screens read that file directly; after changing it run `node tools/make-icons.mjs` for the app icons and README logo, and copy the paths into `ic_stat_buythis.xml` (notification icon).

- **More recipes come from agents** the user runs with `docs/RECIPE-MISSION.md` (since 2026-12-24). They write to `recipes-inbox/` (git-ignored: unreviewed). `src/engine/rules.ts` decides what passes and works out calories, "quick" and "vegetarian"; `tools/recipes.mjs` checks and merges. The rules can't judge taste, copied wording, or whether a link is real: read the batches before merging. After a merge: `npm test`, read `git diff`, then raise the version and release.
- No ready-made recipe database was used: RecipeNLG is for non-commercial research only, and TheMealDB's terms were not confirmed.
- **Releases:** `npm run apk`, `npm run package`, then `../General Tools/gh_release.py` with `--zip` for the APK and for the website zip.

## Traps

- **Bars and notches:** `MainActivity` pads the page by the size of the status bar, gesture bar, notch and keyboard; `BarsPlugin` colours those strips. The official status bar plugin was removed: by default it drew the page behind the bar, which cut off every header on a real phone (first phone test, 2026-12-24).
- **MuMu hides that kind of bug:** it runs apps on a screen without a status bar, and reports the bar as 0 px even on its main screen. To test, move the app to the main screen (`cmd activity display move-stack <task> 0`) and turn on a fake notch (`cmd overlay enable com.android.internal.display.cutout.emulation.tall`, or `.double` for both ends).
- `src/engine` runs in Node's test runner without a build, so imports need `.ts` and only erasable TypeScript.
- Page-level classes are `on-<screen>`; plain names clash with card and grid classes.
- Over plain http on the network there is no clipboard, share or notification API. `platform.ts` has the fallbacks.
- No recipe photos: the drawings in `bits.tsx` stand in. `image` from the doc's schema is left out until there are real ones.

## Tested (2026-12-24)

Android 12 on the MuMu emulator: install, all screens in light and dark, touch drag, back button, copy, share, saving lists and a backup. A reminder fired on the minute, and reminders survive a reboot. Its Open, Snooze and Make it NIP actions were tested with the same intents the plugin builds, not by tapping the notification. Not tested yet: a real phone, other Android versions, browser notifications.

## Later (from the concept)

Own recipes and URL import, live store prices, Instacart/Walmart, household sync, photos.
