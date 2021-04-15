import { NodeId, CRDTState, generateId } from '../core/types';
import { VectorClock } from '../clocks/vector-clock';

export interface DWFlagState extends CRDTState {
  type: 'dw-flag';
  disableTokens: Array<{ tag: string; nodeId: NodeId }>;
  enableTokens: string[];
  vectorClock: Record<string, number>;
}

/**
 * Disable-Wins Flag (DW-Flag) CRDT.
 *
 * A boolean flag where concurrent enable/disable operations resolve
 * in favor of disable (remove-wins semantics). The dual of EWFlag —
 * uses unique tags on disable operations. Enabling removes all known
 * disable tags, but a concurrent disable introduces a new tag that
 * survives the enable.
 */
export class DWFlag {
  private _nodeId: NodeId;
  private _disableTokens: Map<string, NodeId>;
  private _enableTokens: Set<string>;
  private _clock: VectorClock;
  private _tagCounter: number;
  private _initiallyEnabled: boolean;

  constructor(nodeId: NodeId, initialValue = true) {
    this._nodeId = nodeId;
    this._disableTokens = new Map();
    this._enableTokens = new Set();
    this._clock = new VectorClock(nodeId);
    this._tagCounter = 0;
    this._initiallyEnabled = initialValue;
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  get value(): boolean {
    if (this._disableTokens.size > 0) return false;
    return this._initiallyEnabled || this._enableTokens.size > 0;
  }

  enable(): number {
    const count = this._disableTokens.size;
    for (const tag of this._disableTokens.keys()) {
      this._enableTokens.add(tag);
    }
    this._disableTokens.clear();
    this._clock.increment();
    return count;
  }

  disable(): string {
    const tag = this._generateTag();
    this._disableTokens.set(tag, this._nodeId);
    this._clock.increment();
    return tag;
  }

  enableCount(): number {
    return this._enableTokens.size;
  }

  disableCount(): number {
    return this._disableTokens.size;
  }

  merge(remote: DWFlagState): void {
    for (const tag of remote.enableTokens) {
      this._enableTokens.add(tag);
      this._disableTokens.delete(tag);
    }
    for (const entry of remote.disableTokens) {
      if (!this._enableTokens.has(entry.tag)) {
        this._disableTokens.set(entry.tag, entry.nodeId);
      }
    }
    const remoteClock = VectorClock.fromState(this._nodeId, {
      entries: remote.vectorClock,
    });
    this._clock.mergeInPlace(remoteClock);
  }

  state(): DWFlagState {
    const tokens: Array<{ tag: string; nodeId: NodeId }> = [];
    for (const [tag, nodeId] of this._disableTokens) {
      tokens.push({ tag, nodeId });
    }
    return {
      type: 'dw-flag',
      disableTokens: tokens,
      enableTokens: [...this._enableTokens],
      vectorClock: this._clock.state().entries,
    };
  }

  clone(): DWFlag {
    const cloned = new DWFlag(this._nodeId, this._initiallyEnabled);
    cloned._disableTokens = new Map(this._disableTokens);
    cloned._enableTokens = new Set(this._enableTokens);
    cloned._clock = this._clock.clone();
    cloned._tagCounter = this._tagCounter;
    return cloned;
  }

  compact(): number {
    const count = this._enableTokens.size;
    this._enableTokens.clear();
    return count;
  }

  serialize(): string {
    return JSON.stringify(this.state());
  }

  static deserialize(nodeId: NodeId, data: string): DWFlag {
    const state: DWFlagState = JSON.parse(data);
    const flag = new DWFlag(nodeId, false);
    flag.merge(state);
    return flag;
  }

  private _generateTag(): string {
    this._tagCounter++;
    return `${this._nodeId}:dw:${this._tagCounter}:${generateId().slice(0, 4)}`;
  }
}