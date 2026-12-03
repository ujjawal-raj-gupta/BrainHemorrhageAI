/** Restrained springs: quick settle, almost no overshoot. */

export const restrained = { tension: 320, friction: 36, precision: 0.01 } as const;

export const settle = { tension: 260, friction: 32, precision: 0.01 } as const;

/** Loading sweep: steady travel, no bounce. */
export const sweep = { tension: 90, friction: 28, precision: 0.5, clamp: true } as const;
