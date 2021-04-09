import { fnv1a32 } from './hash';

export class BloomFilter {
  private _bits: Uint8Array;
  private _hashCount: number;
  private _size: number;
  private _insertCount: number;

  constructor(size = 1024, hashCount = 3) {
    this._size = size;
    this._hashCount = hashCount;
    this._bits = new Uint8Array(size);
    this._insertCount = 0;
  }

  get size(): number {
    return this._size;
  }

  get insertCount(): number {
    return this._insertCount;
  }

  add(item: string): void {
    for (let i = 0; i < this._hashCount; i++) {
      this._bits[fnv1a32(`${i}:${item}`) % this._size] = 1;
    }
    this._insertCount++;
  }

  mayContain(item: string): boolean {
    for (let i = 0; i < this._hashCount; i++) {
      if (this._bits[fnv1a32(`${i}:${item}`) % this._size] === 0) return false;
    }
    return true;
  }

  fillRatio(): number {
    let set = 0;
    for (const b of this._bits) if (b) set++;
    return set / this._size;
  }

  falsePositiveRate(): number {
    const ratio = this.fillRatio();
    return Math.pow(ratio, this._hashCount);
  }

  merge(other: BloomFilter): void {
    const minLen = Math.min(this._bits.length, other._bits.length);
    for (let i = 0; i < minLen; i++) {
      this._bits[i] = this._bits[i] | other._bits[i];
    }
  }

  clear(): void {
    this._bits.fill(0);
    this._insertCount = 0;
  }

  private _hashes(item: string): number[] {
    const result: number[] = [];
    for (let i = 0; i < this._hashCount; i++) {
      result.push(fnv1a32(`${i}:${item}`));
    }
    return result;
  }
}