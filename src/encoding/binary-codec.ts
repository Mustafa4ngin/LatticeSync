/**
 * Binary codec for compact CRDT state serialization.
 *
 * Uses a custom binary format with type tags, variable-length integers,
 * and length-prefixed strings. Significantly more compact than JSON
 * for CRDT state transfers.
 */

const enum Tag {
  Null = 0x00,
  True = 0x01,
  False = 0x02,
  UInt8 = 0x03,
  UInt16 = 0x04,
  UInt32 = 0x05,
  Int8 = 0x06,
  Int16 = 0x07,
  Int32 = 0x08,
  Float64 = 0x09,
  String = 0x0a,
  Bytes = 0x0b,
  Array = 0x0c,
  Map = 0x0d,
}

export class BinaryWriter {
  private _buffer: Uint8Array;
  private _offset: number;
  private _textEncoder: TextEncoder;

  constructor(initialSize = 256) {
    this._buffer = new Uint8Array(initialSize);
    this._offset = 0;
    this._textEncoder = new TextEncoder();
  }

  get length(): number {
    return this._offset;
  }

  writeNull(): void {
    this._ensure(1);
    this._buffer[this._offset++] = Tag.Null;
  }

  writeBool(value: boolean): void {
    this._ensure(1);
    this._buffer[this._offset++] = value ? Tag.True : Tag.False;
  }

  writeUint(value: number): void {
    if (value <= 0xff) {
      this._ensure(2);
      this._buffer[this._offset++] = Tag.UInt8;
      this._buffer[this._offset++] = value;
    } else if (value <= 0xffff) {
      this._ensure(3);
      this._buffer[this._offset++] = Tag.UInt16;
      this._buffer[this._offset++] = value & 0xff;
      this._buffer[this._offset++] = (value >> 8) & 0xff;
    } else {
      this._ensure(5);
      this._buffer[this._offset++] = Tag.UInt32;
      this._buffer[this._offset++] = value & 0xff;
      this._buffer[this._offset++] = (value >> 8) & 0xff;
      this._buffer[this._offset++] = (value >> 16) & 0xff;
      this._buffer[this._offset++] = (value >> 24) & 0xff;
    }
  }

  writeInt(value: number): void {
    if (value >= -128 && value <= 127) {
      this._ensure(2);
      this._buffer[this._offset++] = Tag.Int8;
      this._buffer[this._offset++] = value & 0xff;
    } else if (value >= -32768 && value <= 32767) {
      this._ensure(3);
      this._buffer[this._offset++] = Tag.Int16;
      this._buffer[this._offset++] = value & 0xff;
      this._buffer[this._offset++] = (value >> 8) & 0xff;
    } else {
      this._ensure(5);
      this._buffer[this._offset++] = Tag.Int32;
      this._buffer[this._offset++] = value & 0xff;
      this._buffer[this._offset++] = (value >> 8) & 0xff;
      this._buffer[this._offset++] = (value >> 16) & 0xff;
      this._buffer[this._offset++] = (value >> 24) & 0xff;
    }
  }

  writeFloat(value: number): void {
    this._ensure(9);
    this._buffer[this._offset++] = Tag.Float64;
    const view = new DataView(this._buffer.buffer, this._offset, 8);
    view.setFloat64(0, value, true);
    this._offset += 8;
  }

  writeString(value: string): void {
    const encoded = this._textEncoder.encode(value);
    this._ensure(1 + 4 + encoded.length);
    this._buffer[this._offset++] = Tag.String;
    this._writeLength(encoded.length);
    this._buffer.set(encoded, this._offset);
    this._offset += encoded.length;
  }

  writeBytes(value: Uint8Array): void {
    this._ensure(1 + 4 + value.length);
    this._buffer[this._offset++] = Tag.Bytes;
    this._writeLength(value.length);
    this._buffer.set(value, this._offset);
    this._offset += value.length;
  }

  writeArrayHeader(length: number): void {
    this._ensure(5);
    this._buffer[this._offset++] = Tag.Array;
    this._writeLength(length);
  }

  writeMapHeader(length: number): void {
    this._ensure(5);
    this._buffer[this._offset++] = Tag.Map;
    this._writeLength(length);
  }

  writeValue(value: unknown): void {
    if (value === null || value === undefined) {
      this.writeNull();
    } else if (typeof value === 'boolean') {
      this.writeBool(value);
    } else if (typeof value === 'number') {
      if (Number.isInteger(value) && value >= 0) {
        this.writeUint(value);
      } else if (Number.isInteger(value)) {
        this.writeInt(value);
      } else {
        this.writeFloat(value);
      }
    } else if (typeof value === 'string') {
      this.writeString(value);
    } else if (value instanceof Uint8Array) {
      this.writeBytes(value);
    } else if (Array.isArray(value)) {
      this.writeArrayHeader(value.length);
      for (const item of value) this.writeValue(item);
    } else if (typeof value === 'object') {
      const entries = Object.entries(value);
      this.writeMapHeader(entries.length);
      for (const [k, v] of entries) {
        this.writeString(k);
        this.writeValue(v);
      }
    }
  }

  finish(): Uint8Array {
    return this._buffer.slice(0, this._offset);
  }

  private _writeLength(length: number): void {
    this._buffer[this._offset++] = length & 0xff;
    this._buffer[this._offset++] = (length >> 8) & 0xff;
    this._buffer[this._offset++] = (length >> 16) & 0xff;
    this._buffer[this._offset++] = (length >> 24) & 0xff;
  }

  private _ensure(needed: number): void {
    while (this._offset + needed > this._buffer.length) {
      const newBuf = new Uint8Array(this._buffer.length * 2);
      newBuf.set(this._buffer);
      this._buffer = newBuf;
    }
  }
}

export class BinaryReader {
  private _buffer: Uint8Array;
  private _offset: number;
  private _textDecoder: TextDecoder;

  constructor(buffer: Uint8Array) {
    this._buffer = buffer;
    this._offset = 0;
    this._textDecoder = new TextDecoder();
  }

  get remaining(): number {
    return this._buffer.length - this._offset;
  }

  get offset(): number {
    return this._offset;
  }

  readValue(): unknown {
    const tag = this._buffer[this._offset++];
    switch (tag) {
      case Tag.Null: return null;
      case Tag.True: return true;
      case Tag.False: return false;
      case Tag.UInt8: return this._buffer[this._offset++];
      case Tag.UInt16: {
        const lo = this._buffer[this._offset++];
        const hi = this._buffer[this._offset++];
        return lo | (hi << 8);
      }
      case Tag.UInt32: {
        const b0 = this._buffer[this._offset++];
        const b1 = this._buffer[this._offset++];
        const b2 = this._buffer[this._offset++];
        const b3 = this._buffer[this._offset++];
        return (b0 | (b1 << 8) | (b2 << 16) | (b3 << 24)) >>> 0;
      }
      case Tag.Int8: {
        const v = this._buffer[this._offset++];
        return v > 127 ? v - 256 : v;
      }
      case Tag.Int16: {
        const lo = this._buffer[this._offset++];
        const hi = this._buffer[this._offset++];
        const v = lo | (hi << 8);
        return v > 32767 ? v - 65536 : v;
      }
      case Tag.Int32: {
        const b0 = this._buffer[this._offset++];
        const b1 = this._buffer[this._offset++];
        const b2 = this._buffer[this._offset++];
        const b3 = this._buffer[this._offset++];
        return b0 | (b1 << 8) | (b2 << 16) | (b3 << 24);
      }
      case Tag.Float64: {
        const view = new DataView(this._buffer.buffer, this._offset, 8);
        const v = view.getFloat64(0, true);
        this._offset += 8;
        return v;
      }
      case Tag.String: {
        const len = this._readLength();
        const bytes = this._buffer.slice(this._offset, this._offset + len);
        this._offset += len;
        return this._textDecoder.decode(bytes);
      }
      case Tag.Bytes: {
        const len = this._readLength();
        const bytes = this._buffer.slice(this._offset, this._offset + len);
        this._offset += len;
        return bytes;
      }
      case Tag.Array: {
        const len = this._readLength();
        const result: unknown[] = [];
        for (let i = 0; i < len; i++) result.push(this.readValue());
        return result;
      }
      case Tag.Map: {
        const len = this._readLength();
        const result: Record<string, unknown> = {};
        for (let i = 0; i < len; i++) {
          this._offset++; // skip string tag
          const keyLen = this._readLength();
          const keyBytes = this._buffer.slice(this._offset, this._offset + keyLen);
          this._offset += keyLen;
          const key = this._textDecoder.decode(keyBytes);
          result[key] = this.readValue();
        }
        return result;
      }
      default:
        throw new Error(`Unknown binary tag: 0x${tag.toString(16)}`);
    }
  }

  private _readLength(): number {
    const b0 = this._buffer[this._offset++];
    const b1 = this._buffer[this._offset++];
    const b2 = this._buffer[this._offset++];
    const b3 = this._buffer[this._offset++];
    return (b0 | (b1 << 8) | (b2 << 16) | (b3 << 24)) >>> 0;
  }
}

export function encodeCRDTState(state: unknown): Uint8Array {
  const writer = new BinaryWriter();
  writer.writeValue(state);
  return writer.finish();
}

export function decodeCRDTState(buffer: Uint8Array): unknown {
  const reader = new BinaryReader(buffer);
  return reader.readValue();
}