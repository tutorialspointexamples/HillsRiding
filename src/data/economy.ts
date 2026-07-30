export function distanceBonusCoins(meters: number): number {
  return Math.floor(meters * 0.45);
}

export function airTimeBonus(seconds: number, flips: number): number {
  return Math.floor(seconds * 8) + flips * 50;
}

export function formatDistance(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(2)} km`;
  return `${Math.floor(meters)} m`;
}

export function formatCoins(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${(n / 1000).toFixed(1)}K`;
  return `${Math.floor(n)}`;
}
