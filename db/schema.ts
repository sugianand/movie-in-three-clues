import {sqliteTable,text,integer,primaryKey,index,uniqueIndex} from 'drizzle-orm/sqlite-core';
export const rooms=sqliteTable('rooms',{code:text('code').primaryKey(),state:text('state').notNull(),version:integer('version').notNull().default(0),created:integer('created').notNull()});
export const leaderboardPlayers=sqliteTable('leaderboard_players',{
 id:text('id').primaryKey(),
 nickname:text('nickname').notNull(),
 nicknameKey:text('nickname_key').notNull(),
 tokenHash:text('token_hash').notNull(),
 created:integer('created').notNull(),
 rateWindow:integer('rate_window').notNull().default(0),
 rateCount:integer('rate_count').notNull().default(0),
},t=>[uniqueIndex('leaderboard_players_nickname_key').on(t.nicknameKey),index('leaderboard_players_created').on(t.created)]);
export const leaderboardEntries=sqliteTable('leaderboard_entries',{
 board:text('board').notNull(),
 period:text('period').notNull(),
 playerId:text('player_id').notNull(),
 score:integer('score').notNull(),
 extra:integer('extra').notNull().default(0),
 achievedAt:integer('achieved_at').notNull(),
 proof:text('proof'),
},t=>[primaryKey({columns:[t.board,t.period,t.playerId]}),index('leaderboard_entries_rank').on(t.board,t.period,t.score,t.extra,t.achievedAt),uniqueIndex('leaderboard_entries_proof').on(t.board,t.period,t.proof)]);
