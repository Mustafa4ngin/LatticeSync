import { SchemaMigrator } from '../../src/storage/migration';

describe('SchemaMigrator', () => {
  it('should register and apply migrations', () => {
    const migrator = new SchemaMigrator(3);
    migrator.register({
      fromVersion: 1, toVersion: 2, description: 'Add field',
      migrate: (s) => ({ ...s, newField: true }),
    });
    migrator.register({
      fromVersion: 2, toVersion: 3, description: 'Rename field',
      migrate: (s) => ({ ...s, renamed: true }),
    });
    const result = migrator.migrate({ type: 'test' }, 1);
    expect(result.success).toBe(true);
    expect(result.stepsApplied).toBe(2);
    expect(result.toVersion).toBe(3);
  });

  it('should skip migration if already current', () => {
    const migrator = new SchemaMigrator(2);
    const result = migrator.migrate({ type: 'test' }, 2);
    expect(result.stepsApplied).toBe(0);
    expect(result.success).toBe(true);
  });

  it('should fail if no migration path exists', () => {
    const migrator = new SchemaMigrator(3);
    migrator.register({
      fromVersion: 1, toVersion: 2, description: 'Step 1',
      migrate: (s) => s,
    });
    const result = migrator.migrate({ type: 'test' }, 1);
    expect(result.success).toBe(false);
    expect(result.error).toContain('No migration path');
  });

  it('should check canMigrate', () => {
    const migrator = new SchemaMigrator(3);
    migrator.register({ fromVersion: 1, toVersion: 2, description: '', migrate: s => s });
    migrator.register({ fromVersion: 2, toVersion: 3, description: '', migrate: s => s });
    expect(migrator.canMigrate(1)).toBe(true);
    expect(migrator.canMigrate(2)).toBe(true);
    expect(migrator.canMigrate(3)).toBe(true);
  });

  it('should return migration path', () => {
    const migrator = new SchemaMigrator(4);
    migrator.register({ fromVersion: 1, toVersion: 2, description: 'step1', migrate: s => s });
    migrator.register({ fromVersion: 2, toVersion: 3, description: 'step2', migrate: s => s });
    migrator.register({ fromVersion: 3, toVersion: 4, description: 'step3', migrate: s => s });
    const path = migrator.migrationPath(1);
    expect(path).toHaveLength(3);
    expect(path[0].description).toBe('step1');
  });

  it('should prevent duplicate migration registration', () => {
    const migrator = new SchemaMigrator(2);
    migrator.register({ fromVersion: 1, toVersion: 2, description: '', migrate: s => s });
    expect(() => migrator.register({ fromVersion: 1, toVersion: 2, description: '', migrate: s => s })).toThrow('already registered');
  });

  it('should validate version ordering', () => {
    const migrator = new SchemaMigrator(2);
    expect(() => migrator.register({ fromVersion: 3, toVersion: 2, description: '', migrate: s => s })).toThrow('must be greater');
  });

  it('should report migrationCount', () => {
    const migrator = new SchemaMigrator(3);
    migrator.register({ fromVersion: 1, toVersion: 2, description: '', migrate: s => s });
    migrator.register({ fromVersion: 2, toVersion: 3, description: '', migrate: s => s });
    expect(migrator.migrationCount).toBe(2);
  });
});