const score = new Intl.NumberFormat("en-GB", {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});

const oneDecimal = new Intl.NumberFormat("en-GB", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const twoDecimal = new Intl.NumberFormat("en-GB", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const integer = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });

const stamp = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function formatScore(value: number): string {
  return score.format(value);
}

export function formatMl(value: number, digits: 1 | 2 = 1): string {
  const formatted = digits === 2 ? twoDecimal.format(value) : oneDecimal.format(value);
  return `${formatted}\u00a0mL`;
}

export function formatPercent(value: number): string {
  return `${oneDecimal.format(value)}\u00a0%`;
}

export function formatCount(value: number): string {
  return integer.format(value);
}

/** m:ss from a duration in seconds. */
export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const remainder = total % 60;
  return `${integer.format(minutes)}:${String(remainder).padStart(2, "0")}`;
}

export function formatStamp(date: Date): string {
  return stamp.format(date);
}

export function formatSeconds(value: number): string {
  return `${oneDecimal.format(value)}\u00a0s`;
}

export function formatMegabytes(bytes: number): string {
  return `${oneDecimal.format(bytes / (1024 * 1024))}\u00a0MB`;
}
