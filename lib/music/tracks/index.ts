import type {TrackDef,TrackId} from '../types.ts';
import {goldenAge} from './golden-age.ts';
import {lofiLobby} from './lofi-lobby.ts';

/** Every track, by id. */
export const tracks:Partial<Record<TrackId,TrackDef>>={'lofi-lobby':lofiLobby,'golden-age':goldenAge};
