# Clue review: what still needs a person

`node --experimental-strip-types scripts/lint-clues.mjs` reports no problems. These items need facts the repo does not hold, or a judgement call.

## 1. Popular films with no plot line (40)

These are in the Mixed and Hollywood match pools. Their 300-point clue is only two supporting actors, because the repo has no plot line for them. To fix one, add a `"clues"` array of three strings to its row in `data/movie-expansion.json` (hardest first, no title words), then run the linter.

- [ ] Fight Club (1999)
- [ ] The Lord of the Rings: The Return of the King (2003)
- [ ] Batman Begins (2005)
- [ ] Star Wars (1977)
- [ ] The Empire Strikes Back (1980)
- [ ] Spider-Man (2002)
- [ ] Saving Private Ryan (1998)
- [ ] The Silence of the Lambs (1991)
- [ ] Men in Black (1997)
- [ ] Schindler's List (1993)
- [ ] The Terminator (1984)
- [ ] Transformers (2007)
- [ ] The Avengers (2012)
- [ ] Deadpool (2016)
- [ ] Django Unchained (2012)
- [ ] Guardians of the Galaxy (2014)
- [ ] Mad Max: Fury Road (2015)
- [ ] The Dark Knight Rises (2012)
- [ ] Iron Man 3 (2013)
- [ ] Captain America: Civil War (2016)
- [ ] Captain America: The First Avenger (2011)
- [ ] Avengers: Age of Ultron (2015)
- [ ] The Amazing Spider-Man (2012)
- [ ] The Wolf of Wall Street (2013)
- [ ] Thor (2011)
- [ ] The Hunger Games: Catching Fire (2013)
- [ ] Despicable Me (2010)
- [ ] The Revenant (2015)
- [ ] Man of Steel (2013)
- [ ] Shutter Island (2010)
- [ ] Big Hero 6 (2014)
- [ ] X-Men: Days of Future Past (2014)
- [ ] Ant-Man (2015)
- [ ] Gone Girl (2014)
- [ ] Captain America: The Winter Soldier (2014)
- [ ] Gravity (2013)
- [ ] World War Z (2013)
- [ ] Toy Story 3 (2010)
- [ ] Minions (2015)
- [ ] Wreck-It Ralph (2012)

Another 889 films outside the match pools (used by other modes) are in the same state; `--type=cast-only` lists them all.

## 2. Credits worth checking

The clues repeat these stored director lists as they are. Please confirm them against a source you trust.

- Tumbbad (2018): Rahi Anil Barve, Anand Gandhi, Adesh Prasad
- Talaash (2012): Reema Kagti, Priyamvada Narayanan (the second name may be a writing credit)

## 3. Judgement calls

- Some hand-written third clues name the series outright ("in the first Lord of the Rings film", "in the first Pirates film"). The full title is not spelled out, so the linter allows it.
- These third clues were reworded so they no longer name their own title. Check that they read the way you want: Moana, Aladdin, PK, Barfi!, My Name Is Khan, Enthiran, Sivaji, Anniyan, Baasha, Vikram, Pushpa: The Rise, Arjun Reddy, Rocky, Dune, Barbie, Oppenheimer, Top Gun: Maverick, E.T., The Truman Show, The Incredibles, Kung Fu Panda, Aliens, Harry Potter and the Sorcerer’s Stone.
