/** Tests empty the tables, so they must never point at a database someone cares about. */
export function testDatabaseName(databaseUrl: string): string {
  const name = decodeURIComponent(new URL(databaseUrl).pathname.slice(1));
  if (!name.endsWith('_test')) {
    throw new Error(`Refusing to run tests: database "${name}" does not end in _test`);
  }
  return name;
}
