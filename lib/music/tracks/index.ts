import type {TrackDef,TrackId} from '../types.ts';
import {goldenAge} from './golden-age.ts';
import {lofiLobby} from './lofi-lobby.ts';
import {massEntry} from './mass-entry.ts';
import {redLight} from './red-light.ts';
import {upsideDown} from './upside-down.ts';
import {vibeShift} from './vibe-shift.ts';

/** Every track, by id. */
export const tracks:Partial<Record<TrackId,TrackDef>>={'lofi-lobby':lofiLobby,'vibe-shift':vibeShift,'red-light':redLight,'upside-down':upsideDown,'mass-entry':massEntry,'golden-age':goldenAge};
