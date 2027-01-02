import { describe, expect, it, vi } from 'vitest';
import type { GameLogRequest } from '@/types/gameLog';
import { gameLogNotice, saveGameLog } from '@/utils/gameLog';

const request: GameLogRequest = { seed: 1, botKinds: [], startedAt: 0, moves: [] };

describe('saveGameLog', () => {
  it('JSON で1回送り、保存したファイルの名前を返す', async () => {
    const fetcher = vi.fn(async () => new Response('{"file":"logs/games/a.json"}'));

    expect(await saveGameLog(request, fetcher)).toBe('logs/games/a.json');
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith('/api/game-log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
  });

  it.each<[string, typeof fetch]>([
    ['失敗の応答', async () => new Response('{"error":"write-failed"}', { status: 500 })],
    ['通信の失敗', async () => Promise.reject(new TypeError('x'))],
    ['JSON でない', async () => new Response('x')],
    ['名前が無い', async () => new Response('{}')],
  ])('%sは null', async (_name, fetcher) => {
    expect(await saveGameLog(request, fetcher)).toBeNull();
  });
});

describe('gameLogNotice', () => {
  it('保存の成否を文にする', () => {
    expect(gameLogNotice('logs/games/a.json')).toBe(
      '対局の記録を logs/games/a.json に保存しました。'
    );
    expect(gameLogNotice(null)).toBe('対局の記録を保存できませんでした。');
  });
});
