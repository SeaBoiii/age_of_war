import { GAME_CONFIG } from '../config/resolveConfig';

const meta = GAME_CONFIG.meta;

/** Logical world size. Everything in the simulation is expressed in these pixels. */
export const WORLD_WIDTH = meta.worldWidth;
export const WORLD_HEIGHT = 1080;
/** The camera shows this much of the (longer) world; the battlefield scrolls horizontally. */
export const VIEW_WIDTH = 1920;
export const LANE_Y = meta.laneY;

export const PLAYER_BASE_X = meta.playerBaseX;
export const AI_BASE_X = meta.aiBaseX;

export const FIXED_STEP_MS = 1000 / 60;
/** Never simulate more than this much time in a single rendered frame (prevents catch-up spirals). */
export const MAX_FRAME_CATCHUP_MS = 100;

export const HUD_SYNC_INTERVAL_MS = 100;
