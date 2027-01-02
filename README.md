# Movie in Three Clues

A real multiplayer movie guessing game for 2–8 players, with room codes, shared server time, hidden answers, and five-round scoring. No API keys are needed.

## Play locally on Windows

1. Install Node.js 22.13 or newer if it is not already installed.
2. Extract the complete ZIP into a folder.
3. Double-click `START-WINDOWS.cmd`. The first run downloads dependencies, builds the game, and initializes the local database. Internet access is needed for this setup.
4. When the server is ready, open **http://localhost:3000**.
5. Open the same address in an Incognito/private window. Create a room in the first window; join its code using a different name in the second. Both windows connect to the same local server.
6. Keep the launcher window open while playing. Press Ctrl+C to stop.

This local address works only on the computer running the game. It is not an internet sharing link. For players on separate devices over the internet, publish with Sites using the included source and D1 database configuration.

## macOS/Linux or command line

Requires Node.js 22.13+:

```
npx --yes pnpm@11.25.0 install --frozen-lockfile
npm run local
```

Open http://localhost:3000 after startup. Port 3000 must be free.

## Rules

- 2–8 players enter screen names and join a six-character room code or invite link. Repeated names receive a numbered suffix.
- The host starts a five-round game. Movies are randomly selected without repeats within a game from a bank of 200 active titles. The same room remembers used titles across Play again, with no repeats until the pool is exhausted; a new room starts fresh.
- Clues appear every 30 seconds on Easy, 15 on Normal, or 10 on Hard. You may submit one guess per clue.
- Correct guesses score 300, 200, or 100 points, depending on the clue. Punctuation/case and small typos are accepted; very short titles must match exactly.
- Correct answers, new points, and other players' guesses stay hidden until the reveal.
- A round ends after 90/45/30 seconds (Easy/Normal/Hard) or when everyone gets the movie. The host advances to the next round.
- Highest score after five rounds wins; tied leaders share the win. The host can start another game.
- Refresh the same tab to reconnect when browser storage is available. If storage is blocked, joining still works but the tab must stay open. Keep the host tab available to advance rounds. New players can join only in the lobby. Rooms expire after 24 hours.

## Playtest checklist

- Create and join using a normal and private window.
- Submit a wrong guess, wait for the next clue, then submit again.
- Get a correct answer in one window; check that the other cannot see it or the new score.
- Finish a game, check the winner, and replay.
- Refresh during a round and confirm that the player reconnects.

## Validation completed

- Production Worker and frontend build succeeded; TypeScript check passed.
- Rules tests cover timer boundaries, 300/200/100 scoring, five rounds, winner selection, typo matching, host permissions, duplicate guesses, and replay.
- Real compiled Worker tested in Miniflare with D1: two separate sessions, full five-round game, 1500-point shared winners, hidden data, state reconnection, replay, concurrent joins capped at eight, and homepage server rendering.
- Browser visual and interaction QA was unavailable in the authoring environment. Windows launcher is provided but has not been executed on Windows.
- Browser WebMCP registration is feature-detected; supported-browser validation was unavailable.

Developer checks:

```
npm run test:game
npx tsc --noEmit
npm run build
npm run test:worker
```

The included `tests/integration.mjs` can also test a running server with GAME_TEST_URL set to its origin.

## Implementation

React/Vinext frontend, Cloudflare-compatible backend, D1 room state with optimistic versioned writes. Visible clients poll every 800 ms; hidden tabs pause and catch up immediately when reopened. The server controls clue timing and scoring. Room credentials stay in tab-scoped session storage. The answer bank lives only on the server.

Supported mobile and desktop browsers can opt in to keeping the display awake during active multiplayer rounds and reveals. The browser-local preference defaults to off, releases the Screen Wake Lock whenever the match is not active or the tab is hidden, and reacquires it when play resumes. Unsupported browsers omit the control without using a fallback timer or permission workaround.

Optional Cinema Sound cues identify a new round, revealed clue, the player’s own correct answer, the answer reveal, and final results. Sound defaults off, is synthesized locally with Web Audio, waits for browser-approved interaction, and never plays for initial room recovery or unchanged polling snapshots. Spectators receive shared transition cues but never another player’s private correct cue.

Use Leave room to free a seat. If the host leaves explicitly, the earliest remaining player becomes host. Closing a tab alone does not notify the room.

Before a match or between completed matches, the host can pass hosting to any other seated player without leaving. Scores, Series progress, settings, and movie rotation stay unchanged; the new host immediately controls setup and round advancement.

The host can also remove an inactive seat before or between matches, reopening that place without resetting the room’s settings, movie history, completed result, or Series race. Removed players may join again later with the room code.

Lobby invites now use the device’s native share sheet when available, with clipboard and selectable-link fallbacks when sharing permissions are unavailable. Invite URLs retain only the current path and room code, removing unrelated query parameters, fragments, and embedded credentials before sharing.

## Join and design update

Separate Host and Join forms, inline join validation, same-name suffixes, pasted-code cleanup, prefilled invite links, and storage-blocked session fallback. Redesigned entry, lobby, clue cards, timer, standings and winner screens. Cookie-free Worker tests cover full gameplay and the new join paths; real Incognito browser testing remains unverified in the authoring environment.

## Content and rotation update

200 active movies using story, cast, director, character and partial-title clues. 40 complete mixed-pool games in one room before the first pool reset; prior-match titles are avoided at the reset boundary. A host-only postgame table tracks first-, second-, and third-clue solves and misses across games in the room. These counts are descriptive playtest evidence, not calibrated difficulty ratings. Existing room history begins with its current deck when first upgraded.

## Reliability update

Numbered sequels no longer pass as spelling mistakes for the original film. Snapshot ordering prevents delayed responses from hiding newly revealed clues. Game requests time out and recover instead of waiting indefinitely; expired sessions offer a way back to room creation. Tied scores share leaderboard ranks. Playtest notes flag early-solve/miss rates of at least 70% after at least four player-rounds; these are review prompts, not validated difficulty labels.

Multiplayer responses are validated before they can replace the active room state. Partial JSON, malformed players or settings, non-finite timing values, and incomplete create/join responses now trigger safe reconnection instead of crashing the play screen or discarding a valid snapshot; older backends remain compatible when only newer optional fields are absent.

## Movie settings

The host can open Settings in the lobby or after a match. Choose Mixed cinema (200 films), Indian cinema (100 Hindi, Tamil and Telugu films), or American cinema (100 films), then All years, Before 2010, or 2010 onward. Indian cinema is exactly 50 before 2010 and 50 from 2010 onward; American cinema is exactly 50 before 2010 and 50 from 2010 onward. The persisted `hollywood` key remains for compatibility with existing rooms. Settings sync to guests and cannot change during a match. The panel shows the matching pool and unseen count. Room history is retained when filters change; each selected pool resets only after exhaustion, with no duplicate within a match. Release year and language appear at reveal.

Quick Setup offers one-tap Quick Cut, Team Feature and Marathon presets for 3-, 5- and 10-round movie nights. A preset changes the match length, play mode, difficulty and Speed Bonus together while preserving the room's movie collection and release era. Hosts can still customize every setting afterward; guests can see the selected preset but cannot change it.

Tests cover all nine filter combinations through exhaustion, history across changes, host permissions and a complete two-player Indian/modern match through the compiled Worker. Exact movie titles cannot be accepted as typos for other films, including Alien and Aliens.

## Expanded catalog sources and clue design

The first 100 array entries retain their order so saved room decks remain valid. `data/movie-expansion.json` adds 1,000 factual records (60 Indian and 940 English-language) with a source URL for every record. `lib/expanded-movies.ts` turns these facts into original clue text. No external fetch or API key is used at runtime.

English-language additions use title, release year, genre, director, cast and character facts from the [TMDB 5000 metadata and credits snapshot](https://github.com/masiod/TMDb_movie_data). Selection requires English original language, available cast/director/character facts, excludes documentary/TV entries and Indian productions, prioritizes vote count, and fills each era quota independently. This is an older data snapshot (mostly through 2016), supplemented by the existing newer entries; it is not a latest-release feed. English language does not mean US production only.

Indian additions use individually selected Hindi titles and original story clues, with credit facts checked against the [Bollywood Movie Dataset](https://github.com/devensinghbhagtani/Bollywood-Movie-Dataset). The existing Tamil and Telugu films remain. No source plot summaries or taglines are copied. Each new film's clues move from a story or supporting-cast/year hint to director/year and then lead cast/character plus a partially revealed title. These are metadata-based clues, not 1,100 individually playtested plot riddles. Difficulty still needs human playtesting; the existing room report tracks early solves and misses.

Tests assert the four exact era quotas, normalized unique titles, three nonempty clues, all filters through exhaustion, full game scoring and hidden answers.

## Popular 200 collection

The current playable collection is 100 Indian and 100 American films, each split 50 before 2010 / 50 from 2010 onward. American includes major US co-productions. This is a curated recognizable-favorites selection, not a claimed official or live popularity ranking. The American allowlist lives in `data/popular-american.json`; all 100 existing Indian selections remain.

The larger server-side catalog is retained only to resolve numeric movie IDs in existing room decks and histories. New games draw exclusively from `activeMovieIds`, and every displayed pool count uses that active selection. Matches already underway finish with their original deck; replay applies the reduced pool. Tests verify all four exact quotas and 40 mixed matches without a repeat.

## Teams and difficulty

Host Settings now offers Individual or Teams and Easy (30 seconds per clue / 90 per round), Normal (15 / 45) and Hard (10 / 30). Difficulty changes timing only; scoring stays 300/200/100. New and legacy rooms default to Individual/Normal. The server locks settings during a match and controls all deadlines.

Team play uses Team Purple and Team Gold. Players are assigned to the smaller team when entering team mode or joining, and can choose their own team before or between games. With an even active roster, the host can rebalance everyone in join order with one tap; team names, scores, movie rotation, and Series history stay intact while stale ready signals clear. Starting requires equal nonempty teams: 2, 4, 6 or 8 players. Every player has one guess per clue and earns personal points that add to their team's total; team totals hide new points until reveal. Highest team total wins and ties are shared. Discuss on your own voice/chat service; no built-in chat. Completed team results are saved so changing the next match's settings does not rewrite the winner.

Lobby, Settings, and rematch controls preview queued spectator promotion using the same team assignment rules as the server. Invalid Team splits remain blocked with the exact upcoming Purple–Gold count instead of failing only after the host tries to start.

Tests cover all three timer boundaries, team selection/permissions, uneven-team rejection, hidden totals, five rounds, shared and single winners, stable results and replay.

## Intro, room setup and team names

The homepage now introduces the game and offers Play. Play opens the Host/Join screen; the host chooses Solo or Teams before creating the room. Solo remains multiplayer, with individual scoring (2–8 players). Invite links open the Join screen directly with the code filled in, and saved sessions reconnect to their room.

In the lobby, players choose a team and any teammate can set its shared name (1–24 characters). Whitespace is normalized and the two names must differ, ignoring case. Names sync to everyone, appear in standings and winning results, and lock during a match. Names can be changed between matches without changing saved winners from the previous match.

API tests cover create-time mode validation and assignment, guest renaming, duplicate-name rejection, name propagation into final team winners, and midgame locks. Server-render checks verify the intro/Play appears before the room forms. Real browser visual and click-through QA remains unavailable.

## Leaving and visual update

Leave room is available in the shared room header to every player, including the host. A confirmation explains its effect. The server removes only the authenticated player, transfers hosting to the earliest remaining member, and deletes the room when the last member leaves. Concurrent membership changes use the existing optimistic version guard.

Leaving during play/reveal stops the match and returns remaining players to the lobby, resets match scores and preserves movie history/team names/settings. Leaving from finished results also returns the room to the lobby. This avoids continuing with uneven teams or awarding a misleading win. Closing the browser tab does not automatically leave.

The landing, Host/Join forms, lobby, settings, team cards, clue screens, results and leave dialog share improved spacing, contrast, focus rings, readable labels and mobile layouts. Reduced-motion preferences are respected. Unit and Worker tests cover host transfer, unauthorized leaves, replay readiness, reclaimed seats, concurrent departures and last-player room deletion. Actual browser visual QA remains unverified.

## Daily Premiere

The home screen now offers a one-player daily puzzle alongside multiplayer. Everyone gets the same movie for a UTC day. Each wrong guess or skip reveals another clue; a correct answer earns 300, 200, or 100 points. The answer and unrevealed clues stay on the server until completion. No countdown limits an individual guess; the puzzle resets at midnight UTC.

Every skip now opens a confirmation that states the exact points being given up and the score still available. Players can cancel without changing progress; the confirmed action remains guarded while a request is saving or the Daily Premiere has expired.

Daily Premiere rejects exact normalized repeat titles before they can spend another clue. Case, punctuation and accents do not bypass the guard; different sequels and genuinely different titles remain valid guesses. The UI identifies the repeat before submission, while the server enforces the same rule across reloads and tabs without changing marks, points or history.

The reset countdown is anchored to server time and advances with a monotonic browser clock, so incorrect device time or a later wall-clock adjustment cannot end today’s puzzle early or delay tomorrow’s. At midnight UTC, a visible Daily Premiere opens the new puzzle once automatically; hidden tabs wait until they return, and older backends without server time keep their compatible fallback.

Daily Premiere now turns the complete browser history into a private solve breakdown: first-, second- and third-clue solves, unsolved reveals, and average points. The panel counts every completed premiere rather than only the seven recent results, excludes unfinished days, and contains no movie titles, guesses, browser pass or account identity.

The Daily sidebar also shows a spoiler-free seven-day calendar with solved, revealed, unplayed, and today states. It uses UTC dates, handles gaps without inventing results, and never exposes movie titles, clues, or guesses.

Daily Premiere also derives six browser-local Passport milestones for first plays, first wins, first-clue solves, repeat attendance, streaks, and lifetime points. Locked milestones show exact progress, existing records unlock them automatically, and no movie answer data is added to storage or sharing.

A random browser pass in localStorage identifies a D1 profile stored under the `daily:` namespace in the existing rooms table. Progress survives reloads; atomic version checks prevent retries and simultaneous tabs from consuming multiple guesses. Completed attempts cannot be replayed on the same pass. Stats include played, win percentage, consecutive winning days, best streak, total points, and seven recent results. Share results omit the title and clues. These are casual browser stats, not identity-verified rankings; clearing browser data creates a fresh pass and stats do not transfer between devices.

The streak card keeps yesterday’s valid run visible before today is played and now explains exactly what today means: extend an active streak, start a new one, confirm a secured result, or begin fresh tomorrow after a miss.

Returning players also see a spoiler-free Daily Premiere status on the landing page: today ready, the next clue waiting, a streak at stake, or today’s streak secured. The status uses the existing browser pass and fails quietly to the normal call to action when storage or the network is unavailable.

That landing status now uses the same validated, portable request path as the full puzzle instead of relying on newer browser-only timeout APIs. Saved clue progress and streak status retry after connectivity returns or the tab becomes visible, while a single-flight guard prevents overlapping refreshes and cleanup prevents unmounted updates.

Daily Premiere gameplay now uses that transport for opening, guessing, skipping and recovery as well. Gateway HTML, malformed success payloads, offline failures and timeouts become safe recovery messages instead of crashing or trusting incomplete state, and no guess is automatically retried.

Completed results now share an optional Daily Challenge link containing only the score target and public UTC puzzle date. Friends opening it see a match-or-beat goal before playing, live feedback if the target becomes unreachable, and a won, tied, or missed result afterward. Their existing share action adds a spoiler-free reply saying whether they beat, tied, or missed the received target, while still offering their own score as the next challenge. Date-bound links expire visibly when a new Premiere begins instead of comparing scores across different movies. The URL never includes the movie, clues, guesses, browser pass, streak, or history; zero-point results keep the normal spoiler-free Daily link.

Validation: `node --experimental-strip-types tests/daily.test.mjs` and the daily API checks included in `tests/worker.mjs`. No database migration or additional dependency is required.

## Vercel frontend deployment

Import this repository into Vercel with Root Directory `vercel`, enable access to source files outside that directory, and use the included Next.js preset and build configuration. `npm ci --workspaces=false` installs the independent locked dependencies. Each build copies the current shared frontend, so GitHub updates rebuild the Vercel UI without a second copy to maintain.

Vercel serves the frontend and same-origin API forwarding functions. Room state, scoring, timers, and Daily Premiere remain on the existing Cloudflare/D1 deployment at `movie-in-three-clues.sugianand89.chatgpt.site`; that backend must stay deployed. This is not a migration of D1 into Vercel. Forwarding checks the browser origin, limits request size, uses a fixed upstream destination, disables caching, and times out after 15 seconds. No credentials or API keys are required.

Local Vercel build: `npm ci --prefix vercel --workspaces=false && npm run build --prefix vercel`.

## Ready for the next round

During every answer reveal, seated players can signal that they are ready to continue. The room sees a live ready count and each player’s status, while the host keeps final control of when to advance. Signals are tied to one round, reject stale updates, exclude spectators, and clear before the next movie.

When the host has opted into Auto Continue, a unanimous ready check shortens the remaining reveal window to a fresh three-second countdown. Removing a ready signal restores the normal eight-second window, background tabs cannot catch up and skip the reveal, and manual host controls remain available throughout.

## Final-round Double Down reminder

An unused Double Down now gets a final-round strategy reminder while a guess is still available. The cue escalates to “last chance” on the final clue without auto-arming the risk or changing scoring.

## Movie Night Series Championship

Completed result cards snapshot the finished match's difficulty and Speed Bonus setting. Hosts can safely configure the next match before everyone saves or shares a card; older rooms without a snapshot fall back to their current settings.

Completed recaps include a responsive Score Journey table showing cumulative points and round-by-round leaders. Stable player and team IDs keep matching display names on separate lines, while older name-only recaps remain readable.

Each seated player also gets a private, spoiler-free Your Cut debrief after the match. It summarizes personal points, solves, first-clue hits, average solve clue and fastest solve, then offers a short next-match prompt. Spectators do not receive a player debrief, and no new result data is stored.

Your Cut now carries a personalized Encore Mission into the next match: defend a perfect slate, find a first movie, land a first-clue solve, or improve the previous solve rate. The next unique result marks that mission complete or missed, then rolls a fresh goal; solve-rate goals stay fair when players switch between 3, 5 and 10 rounds. Progress lives only in that browser, stores no identity, answers, guesses or room code, and never reaches the server.

Returning players see the active Encore Mission on the landing page with a direct path to start the next movie night. The card restores only the goal text—not the prior match, outcome, identity or room—and disappears cleanly on browsers without saved progress.

Completing consecutive Encore Missions now builds a browser-local mission streak and personal best. A completed goal extends the run, a miss resets only the current streak, and duplicate result views cannot award progress twice. Existing saved missions migrate automatically with their active goal intact.

The landing card can now share or copy a spoiler-free Encore challenge so friends can chase their own next-show goal. Shared text includes only the active target, current and best mission streak, and an anonymous playable mission link; it excludes prior results, match identifiers, identity, room credentials, unrelated URL parameters, and movie data. A recipient can preview the rule, accept it, and head directly into party play. Accepting replaces the active mission and starts a fair new streak while preserving the browser-local personal best. Native sharing falls back to the clipboard and then to a selectable text field.

Accepted friend challenges now close the loop after the next completed match. The result card identifies that the shared mission was finished and offers a spoiler-free reply stating only whether it was cleared or missed, the original rule, and a reusable challenge link. Scores, movies, guesses, identity, room data, match identifiers, and private URL details remain excluded; ordinary self-generated Encore missions do not show the reply action.

Seated players now keep a compact private Encore tracker in the lobby and throughout active rounds. It restores the browser-local target, identifies accepted friend challenges, shows the current and best mission run, and explains when the goal will be checked. Spectators never see it, it disappears from finished results in favor of the full debrief, and no mission data is added to room state or network requests.

During the match, that tracker now fills a mission-specific progress bar from the seated player’s private solve and first-clue totals. Perfect-slate and solve-rate goals adapt to the selected 3-, 5- or 10-round length, reached goals stay visible until the final result confirms them, and other players receive none of those personal totals.

Live Encore coaching also accounts for resolved rounds. It shows the exact number of remaining solves when the mission is still achievable, identifies the final-round chance, and gently marks an unreachable goal while promising the fresh Encore that follows the result. First-clue missions stop counting a round as available as soon as its opening clue has passed.

Encore now keeps a lifetime browser-local record of evaluated missions and clears, including a clear rate on the landing card and private in-match tracker. Tracking begins with the first mission evaluated after this upgrade—older saves migrate without inventing past attempts—and accepting a friend challenge preserves the aggregate record while still resetting the current streak.

The landing card also carries a compact seven-mission form reel, making recent clears and misses visible at a glance. It starts empty for upgraded saves, adds exactly one mark per uniquely evaluated match, keeps the lifetime record independent of the rolling window, and survives accepted friend challenges without exposing movie or room details.

Players may share a display name without sharing results. New recaps bind solves and wins to stable player IDs, keeping each person's clue trail, Passport and Series stats accurate; older saved rooms retain name-based compatibility.

Every seated player can also share or copy a spoiler-free match result containing only their score, solve count, match format, and personal Series record. Native sharing falls back to the clipboard and then a selectable field; movie titles, player names, room codes, tokens, and private URL parameters are excluded.

Completed multiplayer matches now feed a room-level, first-to-three series table. Every solo winner earns one series win; in Teams, every player on a winning team earns one. Ties award all winners. Wins persist across rematches for the life of the room, while match scores still reset normally.

Reaching three crowns the current leader or tied leaders. The host can confirm a fresh series without clearing movie rotation, teams, settings, or the completed match.

A completed first-to-three series now closes rematches at both the UI and server boundary. The host must confirm a fresh series before another match can start, preventing the championship score from running past its finish line while preserving room history and settings.

The Series Match Reel records each completed match in the current race and shows its winner or shared winners to players and spectators. Team matches snapshot the winning team name at the time of the match. Starting a fresh series clears the reel while preserving the defending champion, movie rotation, teams and settings; legacy rooms begin with an empty reel.

The reel also carries a live Series MVP race. Every player's final match score is added to their first-to-three series total, including personal contributions in team games and Double Down penalties. Tied points leaders share the spotlight. Starting a new series resets the points race with the win table, while legacy rooms begin at zero.

When the first-to-three race ends, Series Honors celebrate more than the crown: the points MVP, the player or tied players with the most first-clue solves, and the fastest solve across every match. The honors reset with a new series and safely default for rooms created before the feature.

Repeat champions now build a Dynasty Streak. Winning with the same champion or tied champion set increments the consecutive-title count on the championship and defending-crown banners; a new winner starts a fresh run. Older rooms with an existing defending champion safely begin at one title.

Completed championships now survive roster changes. The server snapshots the winning name or tied names when the crown is clinched, so a champion who leaves cannot strand the room or erase the result. The remaining host still sees the champion card, cannot accidentally start another match from the lobby, and can reset the race while carrying the departed winner into the defending-crown banner.

## Movie Night Passport

Finished multiplayer matches now build a private, browser-local Movie Night Passport with match and win totals, solves, first-clue solves, win streaks, personal bests, perfect matches, Series titles, and the best Dynasty streak. Nine progress stamps include Crown Collector, Dynasty, and Encore Week. Newly earned stamps receive an accessible post-match celebration, including multiple milestones unlocked together, while revisiting a recorded result never repeats it. Returning players can see the saved Passport from the landing page between sessions and share or copy a spoiler-free stats summary that excludes names, room codes, movie titles, and private URL details. No account or server-side profile is required, spectators are excluded, and older saved values migrate safely.

The Passport's Next on the Marquee panel prioritizes the three unfinished stamps with the most progress, shows exact counts and accessible progress bars, and updates after every recorded match. Players who earn every stamp receive a completed-Passport message instead. The guidance is derived entirely from the existing browser-local record.

After the first match establishes a baseline, the Passport celebrates new personal bests for score, fastest solve, win streak, and consecutive Series titles. Multiple records broken together share one accessible announcement, and repeated result views cannot replay it.

The Passport now also tracks Encore Attendance across distinct local calendar days. Playing on consecutive days extends the current run, multiple matches on one day count once, a missed day starts a fresh run without erasing the personal best, and the landing-page Passport says whether to return today or tomorrow. Three straight days earn the Encore Week stamp, attendance records join personal-best celebrations, and spoiler-free sharing includes only the aggregate best—not dates. Older saved Passports migrate safely with no attendance history.

The championship-clinching match is recorded before the Series can reset, so its crown and Dynasty progress reliably reach the trophy cabinet. Match identity uses the server's round timestamp rather than the within-series match number, so starting another first-to-three race in the same room cannot cause its first match or championship to be skipped as a duplicate.
