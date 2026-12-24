import type { Metadata } from "next";
import "./globals.css";
import "./home.css";
import "./rooms.css";
import "./daily.css";
import "./practice.css";
import "./landing.css";
import "./theme-walls.css";
import "./gz-game.css";
import "./juice.css";
import "./progression.css";
import "./modes.css";
import "./backdrop-boost.css";
import "./leaderboard.css";
import "./elimination.css";
import "./peek.css";
import "./rewind.css";
import "./cap.css";
import "./faceoff.css";
import "./main-character.css";
import "./left-on-read.css";
import './box-office.css';
import "./directors-cut.css";
import "./doomscroll.css";
import "./claw.css";
import "./tic-tac-show.css";
import "./getting-warmer.css";
import "./beat-drop.css";
import "./fuse.css";
import "./never-seen.css";
import "./star-hop.css";
import "./hot-takes.css";
import "./jump-cut.css";
import "./end-credits.css";
import "./scratch.css";
import "./redstring.css";
import "./daily-four.css";
import "./channels.css";
import "./tune-in.css";
import "./quick-five.css";
import "./packs.css";
import "./how-to-play.css";
import "./themes-fx.css";
import "./theme-modal.css";
import "./music.css";
import "./idle.css";
import "./match.css";
import {IdleMode} from "@/components/idle-mode";
import {tuneBootScript} from "@/lib/screens";
import {themeBootScript} from "@/lib/themes";

export const metadata: Metadata = {
  title: "Three Clues · The movie guessing game",
  description: "Three clues, one movie. Guess Hollywood and Indian hits with friends in live rooms, or take on the Daily Premiere.",
  openGraph: {
    title: "Three Clues · The movie guessing game",
    description: "Three clues, one movie. Guess Hollywood and Indian hits with friends in live rooms, or take on the Daily Premiere.",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "Three Clues · The movie guessing game",
    description: "Three clues, one movie. Play with friends or take on the Daily Premiere.",
  },
  icons: {
    icon: "/favicon.svg?v=glitch-3c",
    shortcut: "/favicon.svg?v=glitch-3c",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{__html: themeBootScript + tuneBootScript}} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Unbounded:wght@600..900&family=Outfit:wght@400..800&family=DM+Sans:opsz,wght@9..40,400..800&family=Inter:wght@400..900&display=swap" />
      </head>
      <body className="antialiased">{children}<IdleMode/></body>
    </html>
  );
}
