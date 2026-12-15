# Roadmap

Short running backlog. Tick what ships, add ideas at the bottom, keep it honest.

## Shipped

- [x] Face-Off: two players on one screen (flipped halves on phones, split keyboard on desktop) or a bot, three clues, lockouts and a tug-of-war backdrop (2026-12-15)
- [x] Share cards use the 3C monogram instead of the old "?" logo (2026-12-15)
- [x] Cap or No Cap: 60 second swipe mode (real clue or borrowed one), streak multipliers, receipts, challenge links and a score card (2026-12-15)
- [x] Rewind: poster timeline mode with a Daily Reel, Endless, challenge links and a score card (2026-12-15)

## Next ideas

- [ ] Rewind pass-and-play: two players on one phone, taking turns on the same timeline
- [ ] Practice challenge links: the same seeded deck and a score to beat, like Rewind's
- [ ] Emoji clues: hand-written emoji strings as an optional clue type (original content, reviewed for fairness)
- [ ] Round replay on the Practice results screen: step through each title's clues and your guesses
- [ ] Landing demo card that rotates through several example rounds instead of one
- [ ] Themed share cards: match the card colours to the player's chosen theme
- [ ] Cap or No Cap pass-and-play: hand the phone over, same deck, higher score wins
- [ ] A Daily Cap deck: the same 20 cards for everyone, with a day streak
- [ ] Face-Off power-ups: steal, freeze or double, once per match
- [ ] Face-Off tournament: 4 to 8 names, one phone, a bracket to the final

## Needs the owner

- [ ] Global leaderboards: apply `drizzle/0001_leaderboards.sql` and redeploy the Worker (the UI stays hidden until then)
- [ ] A Rewind leaderboard would need a new server board, so it waits for that redeploy
