// Units per second.
export const PLAYER_SPEED = 4.5;
// Higher = velocity reaches the target speed (or zero) faster.
export const PLAYER_ACCELERATION = 12;
// Higher = character turns toward its movement direction faster.
export const PLAYER_TURN_SHARPNESS = 14;
// Clearance kept between the player's centre and walls or furniture.
export const PLAYER_RADIUS = 0.25;
// Click-to-move: the player eases down to a stop over this distance.
export const PLAYER_ARRIVE_DISTANCE = 0.6;
// Spawn point in the open walkway, [x, z].
export const PLAYER_START = [0, 2.2] as const;

// An NPC can be talked to when the player is within this distance of it.
export const INTERACTION_DISTANCE = 2.5;
// KeyboardEvent.code that starts and advances a conversation.
export const INTERACT_KEY = "KeyE";

export const KEYBOARD_MAP = [
  { name: "up", keys: ["KeyW", "ArrowUp"] },
  { name: "down", keys: ["KeyS", "ArrowDown"] },
  { name: "left", keys: ["KeyA", "ArrowLeft"] },
  { name: "right", keys: ["KeyD", "ArrowRight"] },
];

export type MoveControl = "up" | "down" | "left" | "right";
