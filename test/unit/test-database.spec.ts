import { describe, expect, it } from 'vitest';
import { testDatabaseName } from '../setup/test-database.js';

describe('testDatabaseName', () => {
  it('accepts a database whose name ends in _test', () => {
    expect(testDatabaseName('postgres://u:p@localhost:5432/app_test')).toBe('app_test');
  });

  it.each(['app', 'app_test_backup', ''])('refuses to run against "%s"', (name) => {
    expect(() => testDatabaseName(`postgres://u:p@localhost:5432/${name}`)).toThrow(/_test/);
  });
});
