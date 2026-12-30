import { expect, test } from 'bun:test';
import { GraphPagination } from '../utils/graphPagination';

test('loads 25 then 5, ignoring concurrent clicks and clicks after completion', async () => {
  const graph = new GraphPagination();
  const calls: (string | undefined)[] = [];
  const fetchPage = async (cursor?: string) => {
    calls.push(cursor);
    return cursor ? { nextCursor: null, count: 5 } : { nextCursor: '25', count: 25 };
  };
  const first = graph.load('a', fetchPage);
  expect(await graph.load('a', fetchPage)).toBeUndefined();
  expect((await first)?.result.count).toBe(25);
  expect(await graph.load('a', fetchPage)).toEqual({ pageIndex: 1, result: { nextCursor: null, count: 5 } });
  expect(await graph.load('a', fetchPage)).toBeUndefined();
  expect(calls).toEqual([undefined, '25']);
});

test('retries the failed cursor and discards pending pages on reset', async () => {
  const graph = new GraphPagination();
  await graph.load('a', async () => ({ nextCursor: 'more' }));
  await expect(graph.load('a', async () => { throw Error('offline'); })).rejects.toThrow('offline');
  const pending = graph.load('a', async cursor => {
    expect(cursor).toBe('more');
    return { nextCursor: null };
  });
  graph.reset();
  expect(await pending).toBeUndefined();
  expect((await graph.load('a', async () => ({ nextCursor: null })))?.pageIndex).toBe(0);
});

test('switching graphs cancels the old request even when the same node is reopened', async () => {
  const graph = new GraphPagination();
  const oldSignal = graph.signal;
  let finish!: (page: { nextCursor: string }) => void;
  const oldPage = graph.load('a', () => new Promise<{ nextCursor: string }>(resolve => {
    finish = resolve;
  }));
  graph.reset();
  expect(oldSignal.aborted).toBe(true);
  expect(graph.signal.aborted).toBe(false);
  await graph.load('a', async () => ({ nextCursor: 'current' }));
  finish({ nextCursor: 'stale' });
  expect(await oldPage).toBeUndefined();
  await graph.load('a', async cursor => {
    expect(cursor).toBe('current');
    return { nextCursor: null };
  });
});

test('a cancelled graph request cannot surface an error in the next graph', async () => {
  const graph = new GraphPagination();
  const pending = graph.load('a', async () => { throw Error('cancelled'); });
  graph.reset();
  expect(await pending).toBeUndefined();
});
