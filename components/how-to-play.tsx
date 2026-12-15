'use client';
import {Dialog} from 'radix-ui';
import {Coins, Flame, Layers, Pin, Rewind, Smartphone, Swords, Timer, Users, X, Zap} from 'lucide-react';

/** Header "How to play" button that opens the rules in a modal instead of scrolling to the footer. */
export function HowToPlay() {
  return <Dialog.Root>
    <Dialog.Trigger asChild>
      <button type="button" className="tc-nav-link htp-trigger">How to play</button>
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="htp-overlay"/>
      <Dialog.Content className="htp-sheet" aria-describedby="htp-desc">
        <div className="htp-head">
          <Dialog.Title className="htp-title">How to <span>play</span></Dialog.Title>
          <Dialog.Close asChild><button type="button" className="htp-close" aria-label="Close how to play"><X size={20} aria-hidden="true"/></button></Dialog.Close>
        </div>
        <Dialog.Description id="htp-desc" className="htp-lede">Three clues, one movie. The sooner you name it, the more you score.</Dialog.Description>

        <ol className="htp-steps">
          <li><span className="htp-num">01</span><strong>Get the squad in</strong><p>2–8 players join with a room code. The host picks the movie collection, era and 3, 5 or 10 rounds.</p></li>
          <li><span className="htp-num">02</span><strong>Clues drop</strong><p>A new clue every 30, 15 or 10 seconds (Easy, Normal, Hard): story, cast, director, then a partial title.</p></li>
          <li><span className="htp-num">03</span><strong>Guess fast</strong><p>One guess per clue. Small typos still count. Pick a suggestion, then hit Guess.</p></li>
        </ol>

        <h3 className="htp-h">Scoring</h3>
        <div className="htp-points">
          <div><b>300</b><span>Clue 1</span></div>
          <div><b>200</b><span>Clue 2</span></div>
          <div><b>100</b><span>Clue 3</span></div>
        </div>
        <ul className="htp-extras">
          <li><Zap size={18} aria-hidden="true"/><p><strong>Speed Bonus</strong> (host option): time left on the clue adds 5–50 points.</p></li>
          <li><Flame size={18} aria-hidden="true"/><p><strong>Double Down</strong>, once per match: arm it before guessing for double clue points, or lose 100 if you’re wrong.</p></li>
          <li><Timer size={18} aria-hidden="true"/><p>Answers stay hidden until everyone gets it or the round timer runs out (90, 45 or 30 seconds).</p></li>
        </ul>

        <h3 className="htp-h">Modes</h3>
        <div className="htp-modes">
          <div><Users size={18} aria-hidden="true"/><strong>Classic &amp; Teams</strong><p>Highest total wins. In Teams, everyone guesses on their own and points add to the team.</p></div>
          <div><Swords size={18} aria-hidden="true"/><strong>Elimination</strong><p>3–8 players. Lowest round score is out each round. Last one standing wins.</p></div>
          <div><Smartphone size={18} aria-hidden="true"/><strong>Face-Off</strong><p>Two players, one screen, no room needed. First to tap the right title takes the round. A wrong tap locks you out.</p></div>
          <div><Pin size={18} aria-hidden="true"/><strong>Red String</strong><p>Solo. Sixteen posters, four groups of four. Pin the ones that share a star or a director and pull the string. A new Daily String every day.</p></div>
          <div><Coins size={18} aria-hidden="true"/><strong>Scratch Off</strong><p>Solo. Scratch the foil off a poster and name it. The less you scratch, the more the ticket pays. A new Daily Scratch every day.</p></div>
          <div><Layers size={18} aria-hidden="true"/><strong>Cap or No Cap</strong><p>Solo, 60 seconds. Swipe left if the clue is a lie, right if it really belongs to the poster.</p></div>
          <div><Rewind size={18} aria-hidden="true"/><strong>Rewind</strong><p>Solo. Drop each poster in the right spot on the timeline. A new Daily Reel every day.</p></div>
        </div>

        <details className="htp-more">
          <summary>Rooms, reconnecting &amp; more</summary>
          <p>Play again in the same room for unseen movies; the pool reshuffles once it’s used up. Friends who arrive mid-match watch live, then join the next game. Refresh to reconnect, or use Recent Room within six hours to get your seat back. Rooms last 24 hours. If the host leaves, another player becomes host.</p>
          <p>Movie facts include data from <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer">TMDB</a>; this game is not endorsed or certified by TMDB.</p>
        </details>

        <Dialog.Close asChild><button type="button" className="htp-go">Got it, let’s play</button></Dialog.Close>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
