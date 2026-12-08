/**
 * Shared primitives for the self-contained 3D geometry modules.
 *
 * Every board3d-*.js used to carry its own copy of these seven helpers.
 * They are kept here so validation semantics stay identical across all
 * primitives (coordinate clamping, id validation, color/opacity parsing).
 *
 * Invariants:
 *  - num / parseCenter return null on any invalid input (atomic rejection).
 *  - clamp bounds coordinates to [-COORD_LIMIT, COORD_LIMIT].
 *  - opacity is clamped to [0.1, 1] and defaults to 1.
 *  - r4 normalizes -0 to 0 for stable serialization.
 */

export const COORD_LIMIT = 10000;

/** Strict finite number: numeric strings are accepted, everything else rejected. */
export function num(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

/** Valid geometry object id: 1-64 chars of [A-Za-z0-9_-]. */
export function isId(v) {
  return typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v);
}

/** Clamp a coordinate into the supported range. */
export function clamp(x) {
  return Math.min(COORD_LIMIT, Math.max(-COORD_LIMIT, x));
}

/** Round to 4 decimals, normalizing -0 to 0. */
export function r4(x) {
  const n = Math.round(x * 1e4) / 1e4;
  return n === 0 ? 0 : n;
}

/** Parse a [x,y,z] center triple; null on any invalid entry. */
export function parseCenter(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** Validate a #rgb / #rrggbb color string, else fall back to def. */
export function color(v, def) {
  return typeof v === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(v.trim()) ? v.trim() : def;
}

/** Parse opacity into [0.1, 1], defaulting to 1. */
export function opacity(v) {
  const n = num(v);
  if (n === null) return 1;
  return Math.min(1, Math.max(0.1, n));
}
