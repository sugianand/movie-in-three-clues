# Movie in Three Clues

A real-time multiplayer movie guessing game with a daily solo puzzle. Three clues, one movie, and the fewer clues you need, the more you score.

**Live demo: https://movie-in-three-clues.vercel.app/**

![Home page of Movie in Three Clues](docs/screenshots/home.jpg)

## What it is

Players join a room from their own devices with a six-character code. Each round reveals three clues about a hidden movie on a server-controlled timer, and earlier correct guesses earn more points (300, 200, 100). Answers and other players' guesses stay hidden until the reveal. A separate Daily Premiere mode gives every player the same single-player puzzle once per day.

I built it end to end: game rules and scoring, a polling-based real-time protocol on a serverless backend, optimistic concurrency on a SQLite database, content curation, UI, and a large test suite.

| Lobby (room code, invite, settings) | Daily Premiere |
| --- | --- |
| ![Room lobby](docs/screenshots/lobby.jpg) | ![Daily Premiere](docs/screenshots/daily.jpg) |

## Features

### Multiplayer rooms
- 2-8 players per room, joined by room code or invite link; duplicate names get a numbered suffix.
- Individual or Teams mode (Team Purple vs. Team Gold, renamable, one-tap rebalance, equal teams required).
- Host settings: movie collection, release era, 3/5/10 rounds, Easy/Normal/Hard timing, and one-tap presets (Quick Cut, Team Feature, Marathon).
- Double Down (once per match: double points if right, lose 100 if wrong) and optional Speed Bonus for time left on a clue.
- Spectators who watch live and are promoted into the next match when seats open.
- Host handoff, removing inactive seats, leave-room with automatic host transfer, and reconnect after a refresh or via a recent-room list.
- Rematch readiness and per-round "ready for next" signals, with optional Auto Continue.
- Elimination party mode (3-8 players): after every round the lowest scorer is knocked out (ties go out together, and nobody goes if that would be everyone). Eliminated players keep watching from the stands, and the last one standing wins. Hosts enable it in settings; it only appears when the backend advertises support.
- Movie Night Series: a first-to-three race across rematches with a match reel, series MVP, honors, and a Dynasty streak for repeat champions.
- Browser-local Movie Night Passport (stats and stamps), Encore missions and XP progression; no account and no server-side profile.
- Game sound cues (synthesized Web Audio, off by default): a chime when you switch Sound on, plus cues for new clues, right and wrong guesses, streaks and wins.

### Daily Premiere
- One shared puzzle per UTC day; each wrong guess or skip reveals the next clue.
- Win streaks, best streak, win rate, and a solve breakdown, kept per browser with no sign-in.
- Spoiler-free sharing (no title or clues) and Daily Challenge links that carry only a score target and the public date.
- The answer and unrevealed clues stay on the server until the puzzle is complete; repeat guesses are rejected without spending a clue.

### The channel TV (pick a mode)

- Every game has a channel on a TV on the home screen. Flip with the two knobs, swipe the picture on a phone, or point at the guide beside it. Each channel plays its own little scene, with static between them.
- **Surprise me** surfs through the channels, slows down and lands on a game you haven't played yet while there is one. Tap **Stop here** to land it yourself.
- The guide opens any game in one tap, can be narrowed to Solo, With friends or Daily, and marks the game you played last. That comes from the XP log, so nothing extra is stored.
- Each theme has its own set: a neon slab, a marquee with bulbs, a wood-grain eighties TV with rabbit ears, and a pink guard-booth set. With reduced motion there is no static and no surfing, just the landing.
- Playing a channel tunes in: the picture grows to fill the screen while the game loads, then static cuts to it. Any tap or key skips ahead, the second visit is quicker, and reduced motion skips the show. A link straight into a game shows "Tuning in" instead of a flash of the home page, and a game that can't load says "No signal" with a retry.
- With the pointer or the focus on the TV, type a channel number to jump to it. Your best score shows on the channel and in the guide.
- Every game is its own download (`components/game-screens.tsx`), fetched when you open it or rest on its channel. In a local test with a slowed-down phone profile (4x CPU, 1.6 Mbps), the home page went from 587 KB of JavaScript to 295 KB and took taps after about 3.2 seconds instead of 5.2. `tests/tune-in.test.mjs` fails if movie data gets back into the first download.
- Rules are in `lib/channels.ts`, scenes in `components/channel-art.tsx`. A new mode needs one line in the channel list, one scene, one entry in `lib/screens.ts` and one in `components/game-screens.tsx`.

### Quick Five (play on the home screen)
- The hero card is a real game: five rounds, three clues each, four titles to choose from, no sign-up and no page change.
- The title's poster sits blurred behind the clues and sharpens with every one, then the whole card turns into the poster on the reveal.
- Same rule as a match: one guess per clue. A wrong tap crosses that title out and opens the next clue. 300, 200 or 100 points a round, 1,500 for a flawless run.
- The last screen shows your five posters, your best and a Challenge button. The link (`?five=seed.score`) puts the same five rounds on a friend's home screen with your score to beat. Share text shows squares only.
- Works with touch, mouse, keyboard and screen readers. Runs in the browser; no backend needed.

### Poster Packs (rip, collect, chase)
- Every 150 XP earned in any mode is a foil pack, plus a free one each UTC day. A first visit starts with two (and up to ten more for XP earned earlier). Nothing can be bought.
- Drag across the top to tear the foil, then flip five poster cards, best one last. A Holo or Gold glows before you turn it over. A button, the keyboard and reduced motion all work too.
- Four finishes: Matte, Neon, Holo and Gold, with foil that follows the pointer. The odds are printed on the page, the last card is always Neon or better, and five packs without a Holo or Gold make the sixth a sure one.
- 908 cards to collect, and 28 sets by star or director. Chase a set and every pack holds a card you are missing from it; finishing one pays two packs. Doubles turn into stubs (ten buy a pack) and a better finish upgrades your card.
- The binder filters by finish, and any card opens up close and turns over to its credits and first clue. A pull can be shared as an image. Cards are saved the moment the foil tears, in this browser only. No backend needed.

### End Credits (your play, as a film)
- A one-minute, full-screen film made from your own history: games finished, the share you solved on clue one, the hour you play most, your records, and rolling credits with your games in the jobs. Tap to skip, hold to pause, or use the arrow keys.
- A pop quiz in the middle asks which game you played the most, and the film ends by casting you in one of ten roles, each with its own mascot and the number that earned it.
- Share a 1080x1920 poster, with your name on it if you like, or a link that plays your film on a friend's phone. The link holds totals and the rough shape of your day, never titles. A friend with their own history also sees how well you two go together.
- A play diary in this browser counts finished games, hours and days from now on. The first one is rebuilt from the progress log, so earlier play counts too. With fewer than three games, a labelled sample plays instead.
- Scenes with nothing to show are cut. With reduced motion, nothing moves or advances by itself.

### Jump Cut (tiny games, very fast)
- One word fills the screen, you have a few seconds to do it, and then it cuts to something else. Fifteen little games: clap the slate on its mark, pull a poster into focus, hunt with a torch, pop corn, crank the projector, hush phones in the dark, dodge spoilers, catch popcorn, flip the upside-down poster, fill in a cinema sign, or just keep your hands off the big red button.
- It speeds up twice every nine cuts. The ninth is a **boss**: the game's own three clues, four posters, one answer. Three mistakes end the run, and beating a boss gives a life back.
- **Dares.** A link deals the same cuts in the same order, with your score to beat. The share text and image show how each cut went and never name a title.
- The blooper reel at the end shows what got you and what the answer was. Every game you have met lands on a shelf, where you can rehearse it on its own.
- **No clock** plays eighteen cuts with all the time you want and leaves out the four games that are only about timing. It is the default with reduced motion. Every game has keys, the clock stops when the tab is hidden, and orders are read out to screen readers.
- Rules are in `lib/jump-cut.ts`, the stages in `components/jump-cut-scenes.tsx`. All drawings are original SVG and CSS, and the music is synthesized. No backend needed.

### Hot Takes (crown a winner)
- A knockout with no right answers. Two posters, tap the one you'd keep, and the other gets sliced in half. 8, 16 or 32 movies go in and one comes out, with the bracket filling in as you go and the room heating up towards the final.
- **Dare a friend.** The link holds your whole bracket. They name your winner first, then call every match, and see each time whether they know you. Every round is worth the same, so a match in the final counts the most. The result runs from "Have you two met?" to "Same brain", and then they can play the same movies to compare. Or pass the phone and do it in the room.
- Big hits, Indian hits, half and half, 2015 and later, or before 2000. Tap any poster in the line-up to swap out a movie you haven't seen. A line-up never holds two films from one series.
- **Gut call** gives you four seconds a match before a coin picks. The clock stops while the tab is hidden.
- The winner's screen shows who it knocked out, your hardest call and how often you kept the newer movie. The whole bracket can be shared as an image. The share text never names a movie, and nothing in the game claims to know what other people picked.
- Take back any pick, use the arrow keys, or close the tab and carry on later. Rules are in `lib/takes.ts`, the image in `lib/takes-card.ts`. No backend needed.

### Star Hop (race from movie to movie)
- You get two movies, say Jaws and Interstellar. Pick someone in the first one, hop to another movie they made, and keep going until you land on the second. Every link is a billed cast member or a director.
- After each hop you see how many are left, so you know at once if you went the wrong way. Stuck? The navigator lights up a name that leads closer, for 100 points.
- Four kinds of route: Quick hop, Long haul, Indian cinema, and India to Hollywood. Nearly 800 movies with posters are joined up, and the shortest way is always shown at the end.
- Race a friend: the link holds your whole flight, so your ghost flies next to them hop by hop. Or pick both movies yourself and send the puzzle.
- The shortest route pays 1,000, each extra hop costs 100, and speed adds up to half as much again. The clock can be switched off. Runs entirely in the browser.

### Never Seen It (find the faker)
- Three to eight players and one phone. Everyone gets the same secret movie, except one player, who has never seen it and has to bluff. Each player holds the card to look at it; letting go hides it.
- The table answers the same question in turn ("What's the right snack for it?", "Would you survive in it?") while a spotlight moves round the ring. Then everybody points on three, and you tap whoever got the most fingers. A tie buys one more question.
- 300 to a faker who gets away, 100 to everyone else for catching one, and a caught faker has 20 seconds to name the movie from six posters and steal 200.
- Plot twists: after round one, now and then everybody has seen it, or nobody has.
- Movies come from the best known titles on file (or TV shows), and anyone can swap a pick for the whole table without giving themselves away. The faker's hint is the genre and decade, from the stored credits.
- Both kinds of card share one layout, sound and buzz. Finished rounds survive a refresh, the screen stays awake, and there are prizes, XP, share text and a score card. No backend needed.

### Short Fuse (pass the bomb)
- One phone, one lit bomb, two to eight players. The holder sees a question and six posters, taps one that fits and passes the phone on. Whoever has it when it blows loses a life, and the last one standing wins. On your own, play three bots.
- Questions ask for a star, a director, a year, a language, a title or the movie behind a clue. Two posters fit (one for a clue). A wrong tap burns three seconds of fuse.
- Pass inside 3.5 seconds and the next player gets a dirty trick: posters upside down, out of focus, swapping seats, or both answers needed.
- Nobody knows how long the fuse is. The bomb's face and the ticking say how nervous it is, but they stop changing near the end. It never blows while the phone changes hands, and a pass at the last moment always leaves the next player a fair look.
- Well-known appearances beyond the main cast on file are listed in `lib/fuse.ts`, so those posters are never dealt as wrong answers.
- One to three lives, three fuse lengths, four poster pools, prizes such as Closest call and Butterfingers, XP, share text and a score card. Keys 1 to 6 work on a computer. Reduced motion swaps the moving tricks for still ones. No backend needed.

### Beat Drop (play the music)
- A rhythm game with a movie question in every phrase. Notes roll down four lanes, each lane ends at a poster, and a clue sits above them. Tap the notes in time, then call the right poster when the gold bar lands.
- 300, 200 or 100 points by clue. Let the drop pass and the next clue opens for free; a wrong call crosses that poster out and ends your combo. Eight titles to a set, two to three minutes.
- Your combo builds the song. Drums alone at first, then bass, keys and lead come in at 8, 20 and 36 in a row, and each layer raises the multiplier, up to x4. Every note you hit plays part of the chord.
- Four tracks: Late Credits (lo-fi, 84 BPM), Neon Rain (synthwave, 104), Dhol Drop (bhangra, 116) and Final Chase (drum and bass, 138). All of it is original and synthesized in the browser with Web Audio, so there are no audio files.
- Notes follow the audio clock, and the game slowly learns how late your taps land, so Bluetooth headphones work. Pausing freezes the music and counts you back in.
- Tap the lanes or the posters, or use D F J K, 1 to 4 or the arrow keys. **No rhythm** is the same clues and posters with no clock, where right answers add the layers. It is picked for you with reduced motion and keeps its own best.
- Challenge links (`?beat=pool.seed.points&track=neon`) play the same titles and notes, plus XP and a score card. Rules are in `lib/beat.ts`, the band in `lib/beat-music.ts`, the road in `components/beat-highway.ts`. No backend needed.

### Getting Warmer (hot or cold)
- A movie hides behind a heat camera and you have ten guesses. Name any title and it comes back as a temperature, with the reasons: earlier or later, a shared star or director, a shared genre, the language.
- The hidden poster really is on the camera. The warmer your best guess, the more pixels and colour it gets, while ice melts off the glass. The room, the sound and the embers follow the temperature too.
- A notes panel keeps what your guesses have proved: the years left, the people and genres that are in, and the ones that are out. Four posters to try are always on screen, and the answer is never among them.
- A hunt starts at 1,000 points. Each wrong guess costs 80, and three clues wait in blocks of ice: who is in it and the title's first letters (100 each), and a line-up of six posters after four guesses (200).
- **Hide one for a friend:** pick any movie and send the link. It carries a short code, not the title. Challenge links (`?warm=level.code.points`) send the same hidden movie with your score to beat, and share text shows temperatures only.
- Big hits, Indian hits or anything goes. A title the game has no credits for, or one you already tried, never costs a guess. A refresh keeps the hunt. Works by touch, keyboard and screen reader, and holds still with reduced motion.
- Heat is worked out in `lib/warmer.ts` from the stored credits. The 146 best known titles had none, so their main cast, director and genre are in `data/famous-credits.json`. No backend needed.

### Tic Tac Show (three in a row)
- Noughts and crosses on a grid of movie knowledge. Three big names sit across the top; years, title rules or a shared co-star run down the side. Name a title that fits both sides of a square and its poster is yours. Three in a row wins.
- **Text a friend.** The whole game travels inside the link, so two people can play over any chat with no account, no room and no server. Each link carries one more move. A turn already taken on a device stands, so opening an old link again is not a second go. Open games are listed on the setup screen.
- Or play a bot (Intern, Critic or Oracle, who know more and plan better as you go up), or pass one phone between two people.
- Answer from four posters, where the wrong ones each fit one side of the square, or type any title. Typing a title the game holds no credits for costs nothing.
- One steal each: name another title that fits their square and it flips. A miss ends your turn, and a missed steal is spent. Turns have 30 seconds, or no clock at all. After 24 turns the most squares wins.
- Answers come from the 1,000 titles with stored credits: the first four billed names and the director. After a game, tap any square to see everything that fits. Rules are in `lib/tic-tac-show.ts`. No backend needed.

### Claw Machine (grab the movie)
- Nine poster capsules sit in a pit and three clues describe one of them. Steer the claw over it and drop. The screen under the window names whatever the claw would grab: green holds, amber slips.
- The pile is real physics: capsules roll, stack and bury each other. Shake the machine to dig one out, but shake it four times in five seconds and it tilts. If nobody could reach the right capsule, the fans stir the pile for you.
- 300, 200 or 100 points by clue, doubled at three in a row and tripled at six. A gold capsule pays double. A wrong grab or a lost capsule costs one of three coins and ends the streak; a slip costs only time.
- Six machines of four prizes: Warm-up, Lights out (the claw has the only lamp), Butterfingers (dead centre or it slips), On a boat (the pit rocks), Overdrive and Jackpot. Four clean grabs on one machine pay 500 points and a coin back.
- Drag the glass or the stick and tap Drop on a phone; hover and click, or use the arrow keys, Space, S and N, on a computer. Just pick is the same game as a grid of buttons with no clock and no motion. It is chosen for you with reduced motion and keeps its own best.
- No two capsules in the pit can share a clue, so there is only ever one right answer. Challenge links (`?claw=pool.seed.points`) fill a friend's machine with the same capsules and clues, plus XP and a score card. Rules are in `lib/claw.ts`, physics in `lib/claw-physics.ts`. No backend needed.

### Doomscroll (endless feed)
- A full-screen feed of five-second movie puzzles. Tap to answer, swipe up to skip. On a wide screen it plays inside a phone with a night sky behind it, with 1 to 4 and the down arrow as controls.
- Your battery is your only life. It drains all the time and faster with every post. A right answer charges 12%, a wrong one costs 12%, a skip costs 8%, and every tenth post is a charger worth 30%. The clock in the corner starts at 11 PM and moves four minutes a post, so a run ends with "Phone died at 1:12 AM".
- Eight kinds of post: a poster far too close, which came out first, an emoji plot, spot the star, cap or no cap, one clue and four posters, a scrambled poster, and three posters that share a star.
- A right answer is 100 likes, up to 100 more for speed, times 2, 3 or 5 at 5, 10 and 20 in a row.
- The results show your screen time (how you did on each kind of post) and every title that got away. Challenge links (`?scroll=pool.seed.likes`) open the same feed for a friend, plus XP and a score card.
- Star posts come from the checked-in TMDB credits (top four billed), and wrong options are never in that person's films or series. Posters load before the battery starts draining.
- No clock is the same game at your own pace: 30 posts, nothing drains, and only mistakes cost battery. It is picked for you with reduced motion and keeps its own best. No backend needed.

### Director's Cut (swipe to slice)
- The director calls a rule, posters fly up, and you slice only the ones that fit: one-word titles, a language, a decade, everything starring someone, everything by a director. Swipe with a finger, drag with a mouse, or tap to chop.
- Ten scenes in about two minutes. Streaks climb to x4, two or more posters in one swipe pay extra, and a scene with nothing missed and nothing wrong adds 200. A wrong poster costs one of three takes and shows you why (its year, language or stars). The last scene is a free-for-all.
- Three of the ten are clue scenes: one right poster hides in every throw, worth 300, 200 or 100 by clue.
- Rules come from the bank and the checked-in TMDB credits (top four billed, and directors). Wrong posters are kept well clear of the line: years leave a gap, and sequels and other films with the same person never count against you.
- Holding still is the same game with no clock and no motion, for keyboards (Tab and 1 to 9), screen readers and reduced motion. It keeps its own best.
- Challenge links (`?cut=pool.seed.score`) throw a friend the same posters. The results lay every scene out on the cutting room floor, plus XP and a score card. No backend needed.

### Box Office (build a run)
- Every title you name sells tickets: seats times hype. A solve starts at 100 seats and 3, 2 or 1 hype by clue, and your crew cards stack on top one at a time while the sum climbs.
- Six nights of three titles, each with a target to sell. Miss it and the show closes. Make all six and you can cash out or go on tour with rising targets.
- Before each night you sign one of three crew cards (22 in all, three tiers, two shuffles a run). Some add seats or hype, some multiply, and some bend the rules: a free wrong guess, a title crossed out, one missed target forgiven.
- Every third night a critic changes a rule (no clue 1, no clue 3, hype starts at 1, or 40 seats). You see who is coming, so you can build for it.
- Cards that depend on the hidden title (its year, language or length) stay out of the live number, so the sum never gives the answer away.
- A run is stored as its seed and your moves, so a refresh picks up exactly where you left off. Challenge links (`?box=pool.seed.score`) give a friend the same titles, critics and offers. Personal bests, XP and a score card. No backend needed.

### Daily Four (one strip, four puzzles)
- The home screen deals the day's four dailies as a strip of cinema tickets: Premiere, String, Scratch and Reel. A ticket stays dark until you play it, then lights up and gets stamped with your result and up to three stars.
- Every daily's result screen shows where the strip stands, with one tap to the next puzzle. A half-played one is offered first.
- Finish all four on the same UTC day for a clean sweep: bonus XP (100, plus 5 a star), a sweep streak, and a share text and card that show stars only.
- Stars: Premiere 100/200/300 points, String 200/700/900, Scratch 300/1,000/1,800, Reel 3/6/9 posters placed. The strip never changes how a game scores. Kept in the browser; no new backend.

### Red String (find the four)
- Sixteen posters hide four groups of four, and each group shares a star or a director. Pin four posters, a red string joins them, then pull it: a real link files the group away, a wrong one snaps and costs one of four hearts. "So close" means three of the four belong together.
- 200 points a group plus 50 for each heart left, up to 1,000. Up to three clues name a link for 75 points each.
- Every board has exactly one solution, and the generator keeps the fair line-up with the most red herrings. Links come from the billed cast (top four) and directors in the checked-in TMDB snapshot. Sequels never meet on a board.
- Daily String: the same board for everyone, one try per UTC day with a day streak, and guesses survive a refresh. Free boards come in Big names and Deep cuts, with challenge links (`?string=level.seed.score`). Share text and cards show colours only. No backend needed.

### Scratch Off (foil tickets)
- A poster hides under scratch-off foil, with four titles to choose from. Drag the coin to scratch. A ticket starts at 500 points and loses value with every bit of foil you take off, down to 50.
- The title zone at the bottom costs three times as much to scratch. Up to three clues cost 60 points each. One call per ticket: the wrong title voids it.
- Five tickets to a roll, and the last one is golden and pays double.
- Daily Scratch: the same roll for everyone, one try per UTC day with a day streak. Foil and clues are saved as you go, so a refresh never prints a fresh ticket. Free rolls have a choice of pool, and challenge links (`?scratch=pool.seed.score`) print a friend the same five tickets.
- Works with touch, mouse or keyboard (arrow keys move the coin, Space or Shift and an arrow scratches, 1 to 4 picks a title). The foil takes its colours from your theme. No backend needed.

### Left on Read (emoji plots)
- A friend texts you a title in emojis, inside a chat that types, reacts and sends the poster when you get it. Three texts at most, vague to obvious: 300, 200 or 100 points. Miss all three and you get left on read.
- Reply by typing (the same title search and typo rules as the rest of the game), ask for the next text with "huh??", or show four options for half points. A title that isn't in the bank, or the wrong film from the right franchise, is a free try.
- Eight chats a run across four pools, with a personal best, XP, a score card and challenge links (`?read=pool.seed.score`) that open the same eight chats.
- Text your own plot: pick any title in the bank, write three emoji texts and send the link. The whole puzzle travels in the link (`?read=dm...`), which hides the title and can only carry emoji, so there is nothing to store or moderate. Any finished chat can be forwarded the same way.
- The emoji plots are hand-written for this game (`lib/emoji-plots.ts`). No backend needed.

### Main Character (phone on your forehead)
- A party game for one phone. Hold it to your forehead: everyone sees the title except you, and they have to get you there. Tilt down for "got it", up to skip. The clock starts by itself once the phone is up.
- Chaos deals a new rule on every card (act it, noises only, one word each, trailer voice, one-star review and more). Say it and Act it keep one rule all game.
- Each card has a plot line for friends who never saw the film, and up to three names nobody may say, taken from the title's own clues.
- 1 to 8 players, 45, 60 or 90 seconds, up to three turns each. After a turn, tap any title to fix a wrong tilt or count a shout on the buzzer. Titles you had recently wait at the back of the deck.
- Works with rotation lock on (the page turns itself), and on a laptop or TV with two buttons or the down and up arrow keys. iPhones ask once for motion access; saying no switches to buttons. Motion readings never leave the phone. No backend needed.

### Face-Off (two players, one screen)
- No room, no second device. On a phone the screen splits and the far half is flipped, so two people can sit across from each other; on a wide screen player 1 uses Q W A S and player 2 uses I O K L.
- Both read the same three clues (a new one every 6 seconds) while the poster sharpens. The first to tap the right title out of four takes 300, 200 or 100 points. A wrong tap locks you out of that round.
- First to 500, 1,000 or 2,000. The two colours behind the board are a tug of war that moves with the score, and rematches keep a running tally.
- Alone? Play the bot at Chill, Sharp or Brutal. Wrong options are checked so that no clue could also describe them. Runs entirely in the browser.

### Rewind (poster timeline)
- A second way to play: you are dealt a movie poster and drop it on a growing timeline, oldest to newest. Drag it, tap a gap, or use the arrow keys and Enter.
- Daily Reel: 10 posters, the same for everyone, one try per UTC day with a day streak. A refresh resumes where you left off.
- Endless: three hearts and a choice of pool. Reels open with years far apart and tighten as the timeline fills.
- Challenge links (`?rewind=pool.seed.score`) deal a friend the same posters in the same order with your score to beat. Score cards and share text never name a title.
- 100 points a poster, plus 20 for each one in a row up to 200. Runs entirely in the browser from a seeded shuffle, so it needs no backend; progress and bests stay in that browser.

### Cap or No Cap (swipe mode)
- A card shows a poster with a clue as its caption. Swipe left for cap (the clue was borrowed from another title) or right for no cap (it is the real one). Buttons and the left and right arrow keys work too.
- 60 seconds on the clock. Right calls pay 100 points, climbing to x2, x3 and x4 at 3, 6 and 10 in a row; every 5 in a row adds 5 seconds and a miss costs 4.
- Borrowed clues are checked so they are never accidentally true: no sequels, shared characters or same-year cast lists. They are picked to be believable (same language, nearby year).
- The results screen lists the receipts: every card, the truth, and where a borrowed clue came from. Challenge links (`?cap=pool.seed.score`) deal a friend the same deck. No backend needed; bests stay in the browser.

### Global leaderboards
- Four boards: Daily Premiere (today), Practice Blitz (this week), Practice Survival (this week) and all-time XP, opened from a tabbed dialog on the home screen. Practice and Daily results offer a submit prompt.
- Pick a nickname once (unique, validated); the browser keeps a private token, so there is still no sign-in. The server validates scores, ranks the top 50, and rate-limits submissions.
- Needs a one-time backend setup: apply the D1 migration `drizzle/0001_leaderboards.sql` and redeploy the Cloudflare Worker. Until then the leaderboard UI stays hidden (an older backend answers 404 and the frontend simply hides it), and nothing else is affected.

### Content
- 200 active movies: 100 Indian (Hindi, Tamil, Telugu) and 100 Hollywood, each with three hand-written clues, split 50 before 2010 and 50 from 2010 onward.
- A TV shows collection of 107 series.
- Title autocomplete over a larger catalog with aliases, accent/punctuation-insensitive matching, and typo-tolerant grading (an exact title for a different film, such as Alien vs. Aliens, never passes as a typo). Ampersands, Roman numerals and number words all count: Rick & Morty, Iron Man III, Toy Story three.
- No-repeat movie rotation per room across rematches until the pool is exhausted.

### Design
- Gen Z restyle across every screen: big Unbounded/Outfit type, gradient accents, chunky pill buttons, tilted live-round hero card, glassy panels over the rotating poster wall (a wall of 1,100 posters, English-title posters only and including Tamil films such as Ghilli, Mersal, Master and Ponniyin Selvan; each page load draws a random set of 36).
- See-through glass UI: cards, dialogs and the How it plays panels are translucent on every screen, so the poster wall shows through.
- A glitched "3C" monogram logo (cyan/magenta split with a twitching slice) and matching wordmark and favicon.
- Four themes: Original, Premiere, Midnight and Arena, remembered per browser.
- Reduced-motion support, visible focus rings, and layouts checked at 1366px and 360px wide.

### Game feel
- Confetti bursts on correct guesses and wins, a screen shake on a miss, and streak flames that grow with your run.
- Floating score pops (+300) and a countdown for the first clue.
- All effects are dependency-free (CSS and a small canvas) and honour `prefers-reduced-motion`.

### Background music
- A **Music** button in the header (next to Sound) opens *Pick your soundtrack*: an on/off switch, a volume slider, **Match my theme**, and six tracks. Music and sound effects are separate switches. Music is off for new players, never starts before a tap or key press, and is remembered in this browser.
- All six tracks are original. Each one is written in code (`lib/music/tracks/*.ts`) and played live with Web Audio. There are no audio files and no outside services. They take a genre's instruments, rhythm and mood, but no existing melody, riff or hook:

  | Track | Vibe | Key and tempo | What you hear |
  |---|---|---|---|
  | Lo-fi Lobby | Chill lo-fi | E♭ major, 76 BPM, swung | Dusty electric piano on ii–V–I–vi changes, round bass, soft boom-bap, vinyl crackle, tape wobble |
  | Vibe Shift | Tamil indie-pop groove | F♯ minor, 104 BPM | Syncopated octave bass, dance-pop drums with a rim "tak", offbeat plucks, airy pads, bright lead hook, "ooh" chops |
  | Red Light | Creepy playground march | G major turning to G minor, 112 BPM | Recorder lead, marching snare and rolls, pizzicato oom-pah, toy piano, claps, then a detuned music box over a drone |
  | Upside Down | 80s synth dread | F harmonic minor, 84 BPM | Pedal-tone sequencer arpeggio with an opening filter, pulsing bass, detuned analog pads, gated drums, lonely lead, choir |
  | Mass Entry | Tamil mass hero BGM | D Phrygian dominant, 96 BPM | Thappattai-style slaps in a 3+3+2 kuthu pulse, parai strokes, sliding 808, brass stabs, whistle hook, "hey!" shouts, riser and drop |
  | Golden Age | Old Hollywood fanfare | B♭ major with a borrowed minor iv, 92 BPM | Brass fanfare, string ensemble, timpani rolls, harp, glockenspiel, cymbal swells |

- **Match my theme** (the default) picks for you. Original plays Lo-fi Lobby on menus, Vibe Shift in games and Mass Entry on the results. Classic Cinema plays Golden Age, Stranger Things plays Upside Down, and Squid Game plays Red Light. Beat Drop and Jump Cut have their own music, so the background music pauses there.
- The music drops about 40% while you type a guess, when a clue lands and under every sound effect. In a round's last ten seconds a ticking, rising layer plays over the track. The music crossfades between tracks and pauses while the tab is hidden.
- How it works: 35 synthesized voices (`lib/music/instruments.ts`) play into a small mixing desk (`lib/music/engine.ts`). The desk has a generated-impulse reverb, echo, a sidechain pump on the kick, a glue compressor and a limiter. A look-ahead scheduler (`setTimeout` plus the audio clock) plays each track's 32-bar song with its sections (intro, main, variation, breakdown), humanizes timing and velocity, and caps the number of voices. Tracks are levelled to about −15 LUFS at full volume. `tests/music.test.mjs` checks that every note stays in its track's key.

### XP, levels and achievements
- Every round, Daily Premiere, Practice run and multiplayer match earns XP (earlier clues pay more); 25 levels with rank names, shown as a level badge in the header.
- 23 achievements (First Blood, One Take, Daily Habit, Blitz Brain, Host with the Most and more) with level-up and unlock toasts.
- A profile dialog shows your level, lifetime stats and locked or unlocked achievements.
- Stored only in this browser, and awards are idempotent so reloading a result never pays out twice.

### Practice modes and share cards
- Solo Practice has three modes: Classic (5, 10 or endless rounds), Blitz (90 seconds on one clock) and Survival (3 hearts, endless titles that get harder every 5).
- Practice, Daily Premiere and Movie Night results can be turned into a 1080x1350 PNG card (Web Share when available, otherwise Save PNG). Cards are drawn on a canvas in the browser and never include the answer.

## Tech stack and architecture

- **Frontend:** Next.js (React 19), TypeScript, Tailwind CSS; built through Vinext for Cloudflare and as a plain Next.js app on Vercel.
- **Backend:** Cloudflare Worker with D1 (SQLite) accessed through Drizzle ORM.
- **Real time:** clients poll every 800 ms while visible (paused in hidden tabs, immediate catch-up on return). The server owns clue timing, scoring, and deadlines.
- **Consistency:** room state is a versioned row in D1 and writes use optimistic version checks, so concurrent joins, guesses, and tabs cannot overwrite each other.
- **Secrecy:** the answer bank lives only on the server; clients receive hidden data only after reveal.

```
Browser (React UI, session storage for room credentials)
   |  same-origin fetch  /api/game/*  /api/daily/*
   v
Vercel (Next.js frontend + forwarding route handlers)
   |  origin check, size limit, fixed upstream, no cache, 15 s timeout
   v
Cloudflare Worker (game rules, timers, scoring, daily puzzle)
   |  versioned reads/writes
   v
D1 (SQLite): rooms table (room state, plus `daily:` profiles)
```

## Testing

The repo has 106 unit test files (`tests/*.test.mjs`) plus four integration scripts (`tests/worker.mjs`, `tests/integration.mjs`, `tests/daily-integration.mjs`, `tests/double-down-integration.mjs`). They cover:

- Game rules: clue timer boundaries, 300/200/100 scoring, five-round matches, winner and tie selection, Double Down, Speed Bonus, typo matching, host permissions.
- Rooms: join and leave, host handoff, spectators, seat removal, team balance, rematch readiness, session recovery.
- Content: exact era quotas, unique normalized titles, three non-empty clues per movie, no-repeat rotation through pool exhaustion, TV shows, title search.
- Daily Premiere: clock and rollover, streaks, repeat-guess guard, request handling, challenge links.
- End Credits: one diary entry per award, rebuilding from the log, broken saves and links, every role reachable, readable role colours, one quiz answer, mutual chemistry.
- Quick Five: five different titles per seed, one guess per clue, scoring, links, spoiler-free sharing.
- Poster Packs: real credits behind every set, published odds, packs from XP and days, the chased card in every pack, dry-run limit, stubs, broken saves.
- Director's Cut: every poster checked against its rule in all four pools, one right poster per clue throw, streaks and takes, the blade geometry, links.
- Daily Four: star cut-offs, first result stands, one sweep per day, streaks, rollover, spoiler-free sharing.
- Red String: one solution per board (checked by brute force), red herrings, hearts and clues, daily resume and streaks, links, spoiler-free sharing.
- Scratch Off: fair rolls, foil and pricing, voids and golden tickets, daily saves, links.
- Main Character: names to avoid never leak the title, chaos rules never repeat back to back, tilt detection in every grip, corrections, standings, spoiler-free sharing.
- Face-Off: option fairness (no clue fits a wrong option or names the title), lockouts, scoring, bots, saved setup.
- Cap or No Cap: deck fairness (no borrowed clue that could be true, balanced answers), scoring and time, swipe thresholds, links.
- Star Hop: every link checked against the credits, 600 dealt routes of the promised length, shortest routes, scoring, ghosts through links, forged links, resumed flights, spoiler-free sharing and XP.
- Never Seen It: 3,200 dealt rounds (one faker, fair line-ups, no repeated movies or questions), hints that never name the title, every verdict and twist, saved tables, spoiler-free sharing and XP.
- Short Fuse: 1,200 dealt questions checked against the credits, passing, tricks, fuse and last-second time, eliminations, bots that always finish, spoiler-free sharing, saves and XP.
- Beat Drop: full sets from every pool, notes that stay in order and playable, time to read and time to pick on every track, judging and headphone sync, combo layers, calls, spoiler-free sharing, saves and XP.
- Getting Warmer: heat works both ways, every note is true of the answer, ideas never give it away, clues never name it, readable colours, links, resumed hunts, spoiler-free sharing.
- Tic Tac Show: every board fillable and every answer checked against the credits, fair wrong answers, steals, bots, whole games through links, no second goes, spoiler-free sharing.
- Rewind: seeded deals, timeline placement, scoring, daily resume and streaks, challenge links.
- Background music: saved settings (versioned, off by default), theme and screen matching, scheduler timing and looping, and every note of all six tracks in its key.
- Elimination rules, leaderboard validation and ranking, Series, Passport, and Encore logic, plus a compiled Worker running against D1 in Miniflare.

Run one file, or all unit tests:

```
node --experimental-strip-types tests/game.test.mjs

for f in tests/*.test.mjs; do node --experimental-strip-types "$f" || exit 1; done
```

Integration checks:

```
npm run test:game        # core game rules (also test:progression, test:leaderboard)
npm run test:worker      # compiled Worker + D1 in Miniflare
npx tsc --noEmit         # type check
npm run build            # production build
```

`tests/integration.mjs` can also test a running server when `GAME_TEST_URL` is set to its origin.

### Running the checks

```
npm run lint && npm run typecheck
npm test                      # every unit test file; add a word to filter, e.g. npm test -- daily
npm run build && npm run test:worker
npm run test:integration      # needs `npm run local` running in another terminal
```

GitHub Actions (`.github/workflows/ci.yml`) runs all of these, plus the Vercel frontend build, on every push to `main` and every pull request.

### End-to-end smoke test

`tests/e2e/smoke.py` drives a real headless Chromium against the live site: home page (poster wall, no horizontal scroll at 1440 and 390 px), a throwaway Daily Premiere run, a two-player room from create through reveal and leave, and Practice solo. It fails on any page error, same-origin `/api/` 5xx, or missing element.

```
pip install playwright && playwright install chromium
python3 tests/e2e/smoke.py                              # production
E2E_BASE_URL=http://localhost:3000 python3 tests/e2e/smoke.py
```

It takes about two minutes (the multiplayer check waits for a full round to reveal). Screenshots go to `tests/e2e/artifacts/` (gitignored).

## Development

Requires Node.js 22.13 or newer.

### Windows

1. Extract the complete ZIP into a folder.
2. Double-click `START-WINDOWS.cmd`. The first run downloads dependencies, builds the game, and initializes the local database (internet access needed).
3. When the server is ready, open http://localhost:3000.
4. To test multiplayer, open the same address in an Incognito/private window, create a room in one, and join by code in the other.
5. Keep the launcher window open while playing; press Ctrl+C to stop.

The local address works only on the computer running the game. The launcher has not been executed on Windows by the author's tooling.

### macOS / Linux

```
npx --yes pnpm@11.25.0 install --frozen-lockfile
npm run local
```

Open http://localhost:3000 after startup. Port 3000 must be free.

### Gameplay notes

- Clues appear every 30 seconds on Easy, 15 on Normal, or 10 on Hard; rounds end after 90/45/30 seconds or when everyone solves.
- Refresh the same tab to reconnect when browser storage is available. New players can join only in the lobby (later arrivals spectate). Rooms expire after 24 hours.
- Closing a tab does not notify the room; use Leave room to free a seat.
- Quick playtest: create and join in a normal and a private window, submit a wrong guess, solve in one window and confirm the other cannot see it, finish a game and rematch, refresh mid-round and confirm reconnect.

### Deployment

**Backend on Vercel (Turso).** The API runs on Vercel next to the frontend, so every push to `main` deploys both together.

- `vercel/prepare.mjs` ships the real route handlers from `app/api` unchanged (moved to `api-handlers/`) behind thin `app/api` wrappers (`vercel/server/backend.ts`). Only `@/db/rooms` differs from the Cloudflare build: `vercel/server/db.ts` wraps a [Turso](https://turso.tech) libSQL client in the D1 calls the routes use (`lib/libsql-d1.ts`).
- The drizzle migrations in `drizzle/*.sql` are applied automatically on the first query after each cold start (recorded in `_three_clues_migrations`), so a new table never needs a manual step.
- Environment variables (set by the Vercel Marketplace "Turso Cloud" integration): `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`. The switch is made per request: without `TURSO_DATABASE_URL` every API call is forwarded to the old Cloudflare backend at `movie-in-three-clues.sugianand89.chatgpt.site`, exactly as before.
- Moving over: until 2027-03-01 a room code that is not in Turso is passed to the old backend (rooms last 24 hours), and a Daily Premiere pass is imported from the old backend the first time it is seen, with its streak and stats (`lib/daily-import.ts`). Optional: `LEGACY_BACKEND=off` stops this early.
- Functions run in `iad1` (US East, `vercel/vercel.json`); create the Turso database in AWS `us-east-1` to match.
- Run locally with no account: `npm ci --prefix vercel --workspaces=false`, then `TURSO_DATABASE_URL=file:/tmp/three-clues.db npm run build --prefix vercel` and `TURSO_DATABASE_URL=file:/tmp/three-clues.db npx --prefix vercel next start -p 3150`.
- Health check: `BASE_URL=http://127.0.0.1:3150 node scripts/health-check.mjs` plays a short real session (create, join, settings, Elimination start, guess, leave), reads the Daily and every leaderboard, and sends invalid leaderboard writes that must be refused. It never writes scores or nicknames, and exits non-zero on any failure. `.github/workflows/live-health.yml` runs it against production after each production deployment and daily.

**Backend (Cloudflare Worker + D1, legacy).** The original deployment at `movie-in-three-clues.sugianand89.chatgpt.site` still builds from this repo (`pnpm build`), but GitHub pushes do not redeploy it.

**Frontend (Vercel).**

- Import this repository into Vercel with Root Directory `vercel`, enable access to source files outside that directory, and use the included Next.js preset and build configuration.
- `npm ci --workspaces=false` installs the independent locked dependencies.
- Each build copies the current shared frontend and API, so pushes to GitHub rebuild the Vercel site without a second copy to maintain.
- The API checks the browser origin, limits request size and disables caching. The database token lives only in Vercel's environment variables.
- Local Vercel build: `npm ci --prefix vercel --workspaces=false && npm run build --prefix vercel`

Notes: the persisted collection key `hollywood` is kept for compatibility with existing rooms. The larger server-side catalog is retained only to resolve movie IDs in existing room decks and histories; new games draw from the active 200. No database migration or extra dependency is needed for Daily Premiere; the leaderboard tables are created automatically on Turso (see above).

## Credits

Poster images and movie metadata (cast, directors, years) come from TMDB, except the main cast, directors and genres of the 146 titles in `data/famous-credits.json`, which were entered by hand. Clue text is original. Catalog facts were drawn from the TMDB 5000 metadata snapshot and the Bollywood Movie Dataset; no source plot summaries or taglines are copied.

This product uses the TMDB API but is not endorsed or certified by TMDB.
