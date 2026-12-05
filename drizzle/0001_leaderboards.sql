CREATE TABLE `leaderboard_entries` (
	`board` text NOT NULL,
	`period` text NOT NULL,
	`player_id` text NOT NULL,
	`score` integer NOT NULL,
	`extra` integer DEFAULT 0 NOT NULL,
	`achieved_at` integer NOT NULL,
	`proof` text,
	PRIMARY KEY(`board`, `period`, `player_id`)
);
--> statement-breakpoint
CREATE INDEX `leaderboard_entries_rank` ON `leaderboard_entries` (`board`,`period`,`score`,`extra`,`achieved_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `leaderboard_entries_proof` ON `leaderboard_entries` (`board`,`period`,`proof`);--> statement-breakpoint
CREATE TABLE `leaderboard_players` (
	`id` text PRIMARY KEY NOT NULL,
	`nickname` text NOT NULL,
	`nickname_key` text NOT NULL,
	`token_hash` text NOT NULL,
	`created` integer NOT NULL,
	`rate_window` integer DEFAULT 0 NOT NULL,
	`rate_count` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `leaderboard_players_nickname_key` ON `leaderboard_players` (`nickname_key`);--> statement-breakpoint
CREATE INDEX `leaderboard_players_created` ON `leaderboard_players` (`created`);