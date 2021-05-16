import { BinaryWriter, BinaryReader, encodeCRDTState, decodeCRDTState } from '../../src/encoding/binary-codec';

describe('BinaryCodec', () => {
  describe('BinaryWriter / BinaryReader round-trip', () => {
    it('should encode and decode null', () => {
      const w = new BinaryWriter();
      w.writeNull();
      const r = new BinaryReader(w.finish());
      expect(r.readValue()).toBeNull();
    });

    it('should encode and decode booleans', () => {
      const w = new BinaryWriter();
      w.writeBool(true);
      w.writeBool(false);
      const r = new BinaryReader(w.finish());
      expect(r.readValue()).toBe(true);
      expect(r.readValue()).toBe(false);
    });

    it('should encode uint8 values', () => {
      const w = new BinaryWriter();
      w.writeUint(0);
      w.writeUint(255);
      const r = new BinaryReader(w.finish());
      expect(r.readValue()).toBe(0);
      expect(r.readValue()).toBe(255);
    });

    it('should encode uint16 values', () => {
      const w = new BinaryWriter();
      w.writeUint(256);
      w.writeUint(65535);
      const r = new BinaryReader(w.finish());
      expect(r.readValue()).toBe(256);
      expect(r.readValue()).toBe(65535);
    });

    it('should encode uint32 values', () => {
      const w = new BinaryWriter();
      w.writeUint(70000);
      w.writeUint(4294967295);
      const r = new BinaryReader(w.finish());
      expect(r.readValue()).toBe(70000);
      expect(r.readValue()).toBe(4294967295);
    });

    it('should encode signed integers', () => {
      const w = new BinaryWriter();
      w.writeInt(-1);
      w.writeInt(-128);
      w.writeInt(-500);
      w.writeInt(-100000);
      const r = new BinaryReader(w.finish());
      expect(r.readValue()).toBe(-1);
      expect(r.readValue()).toBe(-128);
      expect(r.readValue()).toBe(-500);
      expect(r.readValue()).toBe(-100000);
    });

    it('should encode float64 values', () => {
      const w = new BinaryWriter();
      w.writeFloat(3.14159);
      w.writeFloat(-0.001);
      const r = new BinaryReader(w.finish());
      expect(r.readValue()).toBeCloseTo(3.14159);
      expect(r.readValue()).toBeCloseTo(-0.001);
    });

    it('should encode strings', () => {
      const w = new BinaryWriter();
      w.writeString('hello world');
      w.writeString('');
      w.writeString('unicode: 日本語');
      const r = new BinaryReader(w.finish());
      expect(r.readValue()).toBe('hello world');
      expect(r.readValue()).toBe('');
      expect(r.readValue()).toBe('unicode: 日本語');
    });

    it('should encode byte arrays', () => {
      const bytes = new Uint8Array([1, 2, 3, 4, 5]);
      const w = new BinaryWriter();
      w.writeBytes(bytes);
      const r = new BinaryReader(w.finish());
      const decoded = r.readValue() as Uint8Array;
      expect(decoded).toEqual(bytes);
    });

    it('should encode arrays', () => {
      const w = new BinaryWriter();
      w.writeArrayHeader(3);
      w.writeUint(1);
      w.writeUint(2);
      w.writeUint(3);
      const r = new BinaryReader(w.finish());
      expect(r.readValue()).toEqual([1, 2, 3]);
    });

    it('should encode maps', () => {
      const w = new BinaryWriter();
      w.writeMapHeader(2);
      w.writeString('key1');
      w.writeUint(42);
      w.writeString('key2');
      w.writeString('value');
      const r = new BinaryReader(w.finish());
      expect(r.readValue()).toEqual({ key1: 42, key2: 'value' });
    });
  });

  describe('writeValue — automatic type detection', () => {
    it('should handle mixed types', () => {
      const w = new BinaryWriter();
      w.writeValue(null);
      w.writeValue(true);
      w.writeValue(42);
      w.writeValue(-10);
      w.writeValue(3.14);
      w.writeValue('test');
      const r = new BinaryReader(w.finish());
      expect(r.readValue()).toBeNull();
      expect(r.readValue()).toBe(true);
      expect(r.readValue()).toBe(42);
      expect(r.readValue()).toBe(-10);
      expect(r.readValue()).toBeCloseTo(3.14);
      expect(r.readValue()).toBe('test');
    });

    it('should handle nested objects', () => {
      const obj = { type: 'g-counter', entries: { 'node-1': 5, 'node-2': 3 } };
      const w = new BinaryWriter();
      w.writeValue(obj);
      const r = new BinaryReader(w.finish());
      expect(r.readValue()).toEqual(obj);
    });

    it('should handle arrays of objects', () => {
      const arr = [{ id: 1, name: 'a' }, { id: 2, name: 'b' }];
      const w = new BinaryWriter();
      w.writeValue(arr);
      const r = new BinaryReader(w.finish());
      expect(r.readValue()).toEqual(arr);
    });
  });

  describe('encodeCRDTState / decodeCRDTState', () => {
    it('should round-trip GCounter state', () => {
      const state = { type: 'g-counter', entries: { 'node-1': 10, 'node-2': 7 } };
      const encoded = encodeCRDTState(state);
      const decoded = decodeCRDTState(encoded);
      expect(decoded).toEqual(state);
    });

    it('should produce compact output comparable to JSON', () => {
      const entries: Record<string, number> = {};
      for (let i = 0; i < 20; i++) entries[`replica-node-${i}`] = i * 100 + 50;
      const state = { type: 'g-counter', entries };
      const json = JSON.stringify(state);
      const binary = encodeCRDTState(state);
      // binary format has per-value type tags but avoids JSON punctuation overhead
      expect(binary.length).toBeLessThan(json.length * 1.5);
    });

    it('should handle complex nested CRDT state', () => {
      const state = {
        type: 'or-set',
        entries: [
          { value: 'hello', tag: 'node-1:1:abc', addedBy: 'node-1' },
          { value: 'world', tag: 'node-2:1:def', addedBy: 'node-2' },
        ],
        tombstones: ['node-1:0:xyz'],
        vectorClock: { 'node-1': 3, 'node-2': 2 },
      };
      const encoded = encodeCRDTState(state);
      const decoded = decodeCRDTState(encoded);
      expect(decoded).toEqual(state);
    });
  });

  describe('buffer growth', () => {
    it('should handle data larger than initial buffer', () => {
      const w = new BinaryWriter(8); // very small initial buffer
      const longString = 'x'.repeat(1000);
      w.writeString(longString);
      const r = new BinaryReader(w.finish());
      expect(r.readValue()).toBe(longString);
    });
  });

  describe('remaining bytes tracking', () => {
    it('should track remaining bytes correctly', () => {
      const w = new BinaryWriter();
      w.writeUint(42);
      const buf = w.finish();
      const r = new BinaryReader(buf);
      expect(r.remaining).toBe(buf.length);
      r.readValue();
      expect(r.remaining).toBe(0);
    });
  });
});