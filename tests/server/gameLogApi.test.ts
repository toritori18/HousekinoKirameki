import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import type { NextApiRequest, NextApiResponse } from 'next';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { spreadSeed } from '@tests/bots/seeds';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { heuristicBot, simulateGame } from '@/bots';
import { applyAction, createGame, getResult } from '@/engine';
import handler, { MAX_BODY_BYTES } from '@/pages/api/game-log';
import { MAX_MOVES, type GameRecord } from '@/server/gameLog';
import type { GameLogMove, GameLogRequest } from '@/types/gameLog';

const SEED = spreadSeed(3);
const STARTED_AT = Date.UTC(2027, 0, 2, 3, 4, 5, 678);
const FILE = `logs/games/20270102-030405-${SEED}.json`;

const moves: GameLogMove[] = [];
const played = simulateGame({
  bots: [heuristicBot, heuristicBot, heuristicBot, heuristicBot],
  seed: SEED,
  onAction: (state, action) => {
    const at = moves.length * 1000;
    // 席1だけを jev の CPU にする
    moves.push(state.currentPlayer === 1 ? { action, at, jev: 'used' } : { action, at });
  },
});

/** 正しい本文 */
const request = (): GameLogRequest =>
  structuredClone({
    seed: SEED,
    botKinds: ['jev', 'heuristic', 'random'],
    startedAt: STARTED_AT,
    moves,
  });

/**
 * API のハンドラーを、本文を流しながら呼ぶ
 * @param body - 本文（文字列でなければ JSON にする）
 * @param method - メソッド
 * @param contentType - Content-Type
 * @returns 状態コード・本文・ヘッダー
 */
async function call(body: unknown, method = 'POST', contentType = 'application/json') {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  const req = Object.assign(Readable.from([Buffer.from(text)]), {
    method,
    headers: { 'content-type': contentType, 'user-agent': 'secret-agent' },
  });
  const result = { status: 0, body: {} as unknown, headers: {} as Record<string, string> };
  const res = {
    setHeader: (name: string, value: string) => {
      result.headers[name] = value;
    },
    status(code: number) {
      result.status = code;
      return this;
    },
    json(value: unknown) {
      result.body = value;
    },
  };
  await handler(req as unknown as NextApiRequest, res as unknown as NextApiResponse);
  return result;
}

let directory: string;

/** 書かれた記録のファイル名 */
const files = (): Promise<string[]> =>
  readdir(path.join(directory, 'logs', 'games')).catch(() => []);

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'game-log-'));
  vi.spyOn(process, 'cwd').mockReturnValue(directory);
});

afterEach(async () => {
  vi.restoreAllMocks();
  await rm(directory, { recursive: true, force: true });
});

describe('POST /api/game-log', () => {
  it('保存した記録から、同じ対局を再現できる', async () => {
    const result = await call(request());

    expect(result).toMatchObject({ status: 200, body: { file: FILE } });
    const text = await readFile(path.join(directory, FILE), 'utf8');
    expect(text).not.toContain('secret-agent');
    const record = JSON.parse(text) as GameRecord;
    expect(record).toMatchObject({
      version: 1,
      startedAt: '2027-01-02T03:04:05.678Z',
      seed: SEED,
      botKinds: ['jev', 'heuristic', 'random'],
    });

    let state = createGame({ playerCount: 4, seed: record.seed });
    for (const move of record.moves) {
      expect(move).toMatchObject({ turn: state.turnCount + 1, player: state.currentPlayer });
      state = applyAction(state, move.action);
    }
    expect(state).toEqual(played.state);
    expect(record.result).toEqual(getResult(played.state));
    expect(
      record.moves.map(({ action, at, jev }) => (jev ? { action, at, jev } : { action, at }))
    ).toEqual(moves);
  });

  it('受け取った手の余分な値は書かない', async () => {
    const body = request();
    body.moves[0].action = {
      ...body.moves[0].action,
      note: 'EXTRA',
    } as unknown as GameLogMove['action'];

    expect((await call(body)).status).toBe(200);
    expect(await readFile(path.join(directory, FILE), 'utf8')).not.toContain('EXTRA');
  });

  it('同じ対局を2回送っても1ファイル', async () => {
    const results = await Promise.all([call(request()), call(request())]);
    results.push(await call(request()));

    expect(results.map(({ status }) => status)).toEqual([200, 200, 200]);
    expect(await files()).toEqual([path.basename(FILE)]);
  });

  it.each<[string, (body: GameLogRequest) => unknown]>([
    ['配列の本文', () => []],
    ['知らない項目', (body) => ({ ...body, file: '../x' })],
    ['負の seed', (body) => ({ ...body, seed: -1 })],
    ['大きすぎる seed', (body) => ({ ...body, seed: 2 ** 32 })],
    ['文字列の seed', (body) => ({ ...body, seed: '../x' })],
    ['足りない botKinds', (body) => ({ ...body, botKinds: ['jev'] })],
    ['知らない CPU', (body) => ({ ...body, botKinds: ['jev', 'jev', 'toString'] })],
    ['整数でない時刻', (body) => ({ ...body, startedAt: 1.5 })],
    ['大きすぎる時刻', (body) => ({ ...body, startedAt: 8e15 })],
    ['手が無い', (body) => ({ ...body, moves: [] })],
    ['終局していない', (body) => ({ ...body, moves: body.moves.slice(0, -1) })],
    ['終局後の手', (body) => ({ ...body, moves: [...body.moves, body.moves[0]] })],
    ['多すぎる手', (body) => ({ ...body, moves: Array(MAX_MOVES + 1).fill(body.moves[0]) })],
    ['別の seed の手', (body) => ({ ...body, seed: spreadSeed(4) })],
    ['null の手', (body) => ({ ...body, moves: [null] })],
    ['null の action', (body) => ({ ...body, moves: [{ action: null, at: 0 }] })],
    [
      '色の無い action',
      (body) => ({ ...body, moves: [{ action: { type: 'takeDifferent' }, at: 0 }] }),
    ],
    ['知らない action', (body) => ({ ...body, moves: [{ action: { type: 'win' }, at: 0 }] })],
    [
      '負の経過時間',
      (body) => ({ ...body, moves: [{ ...body.moves[0], at: -1 }, ...body.moves.slice(1)] }),
    ],
    ['jev でない席の jev', (body) => ({ ...body, botKinds: ['heuristic', 'jev', 'jev'] })],
    [
      '知らない jev の値',
      (body) => ({ ...body, moves: body.moves.map((m) => (m.jev ? { ...m, jev: 'yes' } : m)) }),
    ],
  ])('%sは 400 で、何も書かない', async (_name, change) => {
    expect((await call(change(request()))).status).toBe(400);
    expect(await files()).toEqual([]);
  });

  it('JSON でなければ 400、形式が違えば 415、大きすぎれば 413、POST 以外は 405', async () => {
    expect((await call('{')).status).toBe(400);
    expect((await call(request(), 'POST', 'text/plain')).status).toBe(415);
    expect((await call('x'.repeat(MAX_BODY_BYTES + 1))).status).toBe(413);
    const get = await call('', 'GET');
    expect(get.status).toBe(405);
    expect(get.headers.Allow).toBe('POST');
    expect(await files()).toEqual([]);
  });

  it('書けなければ 500', async () => {
    vi.spyOn(process, 'cwd').mockReturnValue(path.join(directory, '\0'));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await call(request())).toMatchObject({
      status: 500,
      body: { error: 'write-failed' },
    });
  });
});
