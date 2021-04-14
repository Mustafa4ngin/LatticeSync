import { NodeId, CRDTState, generateId } from '../core/types';
import { VectorClock } from '../clocks/vector-clock';

export interface EWFlagState extends CRDTState {
  type: 'ew-flag';
  enableTokens: Array<{ tag: string; nodeId: NodeId }>;
  disableTokens: string[];
  vectorClock: Record<string, number>;
}

/**
 * Enable-Wins Flag (EW-Flag) CRDT.
 *
 * A boolean flag where concurrent enable/disable operations resolve
 * in favor of enable (add-wins semantics). Uses unique tags similar
 * to OR-Set to track enable operations — disabling removes all known
 * tags, but a concurrent enable on another node introduces a new tag
 * that survives the disable.
 */
export class EWFlag {
  private _nodeId: NodeId;
  private _enableTokens: Map<string, NodeId>;
  private _disableTokens: Set<string>;
  private _clock: VectorClock;
  private _tagCounter: number;

  constructor(nodeId: NodeId) {
    this._nodeId = nodeId;
    this._enableTokens = new Map();
    this._disableTokens = new Set();
    this._clock = new VectorClock(nodeId);
    this._tagCounter = 0;
  }

  get nodeId(): NodeId {
    return this._nodeId;
  }

  get value(): boolean {
    return this._enableTokens.size > 0;
  }

  enable(): string {
    const tag = this._generateTag();
    this._enableTokens.set(tag, this._nodeId);
    this._clock.increment();
    return tag;
  }

  disable(): number {
    const count = this._enableTokens.size;
    for (const tag of this._enableTokens.keys()) {
      this._disableTokens.add(tag);
    }
    this._enableTokens.clear();
    this._clock.increment();
    return count;
  }

  enableCount(): number {
    return this._enableTokens.size;
  }

  disableCount(): number {
    return this._disableTokens.size;
  }

  merge(remote: EWFlagState): void {
    for (const tag of remote.disableTokens) {
      this._disableTokens.add(tag);
      this._enableTokens.delete(tag);
    }
    for (const entry of remote.enableTokens) {
      if (!this._disableTokens.has(entry.tag)) {
        this._enableTokens.set(entry.tag, entry.nodeId);
      }
    }
    const remoteClock = VectorClock.fromState(this._nodeId, {
      entries: remote.vectorClock,
    });
    this._clock.mergeInPlace(remoteClock);
  }

  state(): EWFlagState {
    const tokens: Array<{ tag: string; nodeId: NodeId }> = [];
    for (const [tag, nodeId] of this._enableTokens) {
      tokens.push({ tag, nodeId });
    }
    return {
      type: 'ew-flag',
      enableTokens: tokens,
      disableTokens: [...this._disableTokens],
      vectorClock: this._clock.state().entries,
    };
  }

  clone(): EWFlag {
    const cloned = new EWFlag(this._nodeId);
    cloned._enableTokens = new Map(this._enableTokens);
    cloned._disableTokens = new Set(this._disableTokens);
    cloned._clock = this._clock.clone();
    cloned._tagCounter = this._tagCounter;
    return cloned;
  }

  compact(): number {
    const count = this._disableTokens.size;
    this._disableTokens.clear();
    return count;
  }

  serialize(): string {
    return JSON.stringify(this.state());
  }

  static deserialize(nodeId: NodeId, data: string): EWFlag {
    const state: EWFlagState = JSON.parse(data);
    const flag = new EWFlag(nodeId);
    flag.merge(state);
    return flag;
  }

  private _generateTag(): string {
    this._tagCounter++;
    return `${this._nodeId}:ew:${this._tagCounter}:${generateId().slice(0, 4)}`;
  }
}