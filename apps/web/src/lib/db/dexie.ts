/**
 * The only place that imports Dexie. It loads on demand, so Dexie stays out of the
 * initial chunk. A test checks that no other app file imports it.
 */
export const loadDexie = () => import('dexie').then((m) => m.default);
