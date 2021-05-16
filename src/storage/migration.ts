import { CRDTState } from '../core/types';

export interface MigrationStep {
  fromVersion: number;
  toVersion: number;
  description: string;
  migrate: (state: CRDTState) => CRDTState;
}

export interface MigrationResult {
  fromVersion: number;
  toVersion: number;
  stepsApplied: number;
  success: boolean;
  error?: string;
}

export class SchemaMigrator {
  private _migrations: MigrationStep[];
  private _currentVersion: number;

  constructor(currentVersion = 1) {
    this._migrations = [];
    this._currentVersion = currentVersion;
  }

  get currentVersion(): number {
    return this._currentVersion;
  }

  get migrationCount(): number {
    return this._migrations.length;
  }

  register(step: MigrationStep): void {
    if (step.toVersion <= step.fromVersion) {
      throw new Error(`Migration toVersion (${step.toVersion}) must be greater than fromVersion (${step.fromVersion})`);
    }
    const exists = this._migrations.some(
      m => m.fromVersion === step.fromVersion && m.toVersion === step.toVersion
    );
    if (exists) {
      throw new Error(`Migration from v${step.fromVersion} to v${step.toVersion} already registered`);
    }
    this._migrations.push(step);
    this._migrations.sort((a, b) => a.fromVersion - b.fromVersion);
  }

  migrate(state: CRDTState, fromVersion: number): MigrationResult {
    if (fromVersion >= this._currentVersion) {
      return { fromVersion, toVersion: fromVersion, stepsApplied: 0, success: true };
    }

    let current = state;
    let version = fromVersion;
    let steps = 0;

    while (version < this._currentVersion) {
      const step = this._migrations.find(m => m.fromVersion === version);
      if (!step) {
        return {
          fromVersion,
          toVersion: version,
          stepsApplied: steps,
          success: false,
          error: `No migration path from v${version}`,
        };
      }
      current = step.migrate(current);
      version = step.toVersion;
      steps++;
    }

    return { fromVersion, toVersion: version, stepsApplied: steps, success: true };
  }

  canMigrate(fromVersion: number): boolean {
    let version = fromVersion;
    while (version < this._currentVersion) {
      const step = this._migrations.find(m => m.fromVersion === version);
      if (!step) return false;
      version = step.toVersion;
    }
    return true;
  }

  migrationPath(fromVersion: number): MigrationStep[] {
    const path: MigrationStep[] = [];
    let version = fromVersion;
    while (version < this._currentVersion) {
      const step = this._migrations.find(m => m.fromVersion === version);
      if (!step) break;
      path.push(step);
      version = step.toVersion;
    }
    return path;
  }

  clear(): void {
    this._migrations = [];
  }
}