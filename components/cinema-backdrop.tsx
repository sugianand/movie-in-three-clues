'use client';
import {useEffect, useState} from 'react';
import {posterWall} from '@/lib/poster-wall';

// How many posters one visit shows. Divisible by 3 so all three rows stay full and the loop has no hole.
export const WALL_SIZE = 36;
// Posters in the first screenful (about 8 columns x 3 rows at desktop widths, plus margin) that load eagerly.
const EAGER_POSTERS = 24;

// Pick a fresh random set on every page load, so each visit shows different movies.
export function pickPosters(pool: readonly string[], count = WALL_SIZE, random = Math.random): string[] {
  const deck = [...pool];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck.slice(0, Math.min(count, deck.length - deck.length % 3));
}

export function CinemaBackdrop({subdued}: {subdued: boolean}) {
  // Chosen after mount so the server render and first client render match.
  const [posters, setPosters] = useState<string[]>([]);
  useEffect(() => setPosters(pickPosters(posterWall)), []);
  return <div className={`cinema-backdrop${subdued ? ' cinema-backdrop-subdued' : ''}`} aria-hidden="true">
    {/* Three flush rows; the set renders twice so the reel loops seamlessly. */}
    <div className={`cinema-backdrop-reel${posters.length ? ' is-ready' : ''}`}>
      {[0, 1].map(copy => posters.map((poster, i) => <img key={`${copy}-${poster}`} src={`/posters/${poster}.webp`} width={400} height={600} alt="" decoding="async" draggable={false}
        // The reel drifts ~20px/s, so lazy images are fetched minutes before they scroll into view. The first screenful loads eagerly at low priority (the hero text is the LCP); the second copy reuses the cached URLs.
        loading={copy === 0 && i < EAGER_POSTERS ? 'eager' : 'lazy'} fetchPriority="low"
        onLoad={e => e.currentTarget.classList.add('is-loaded')} ref={img => { if (img?.complete) img.classList.add('is-loaded'); }} />))}
    </div>
    <div className="cinema-backdrop-shade" />
  </div>;
}
