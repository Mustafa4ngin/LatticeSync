export function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

export function mapToObject<V>(map: Map<string, V>): Record<string, V> {
  const obj: Record<string, V> = {};
  for (const [k, v] of map) obj[k] = v;
  return obj;
}

export function objectToMap<V>(obj: Record<string, V>): Map<string, V> {
  return new Map(Object.entries(obj));
}

export function sortedKeys(obj: Record<string, unknown>): string[] {
  return Object.keys(obj).sort();
}

export function arrayEqual<T>(a: T[], b: T[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}