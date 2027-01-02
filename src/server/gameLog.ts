// 対局の記録の検査と書き込み（サーバー専用）。利用者の情報（IP・User-Agent など）は扱わない
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { JevMove } from '@/bots/jevClient';
import {
  GAME_PLAYER_COUNT,
  actionKey,
  applyAction,
  createGame,
  getResult,
  legalActions,
} from '@/engine';
import type { Action, Ranking } from '@/types/game';
import type { GameLogMove } from '@/types/gameLog';
import type { CpuKind } from '@/types/ui';
import { BOT_KIND_LABELS } from '@/utils/labels';

/** 受け付ける手の数の上限（壊れた値を弾くための上限。出典なし） */
export const MAX_MOVES = 2000;

/** 受け付ける開始の時刻の上限。ファイル名の年が4桁に収まる 9999 年の終わり */
const MAX_STARTED_AT = Date.UTC(9999, 11, 31, 23, 59, 59, 999);

// satisfies により、JevMove の jev の型と過不足があるとコンパイルできない
const JEV_RESULTS = Object.keys({
  used: true,
  failed: true,
  'not-asked': true,
} satisfies Record<JevMove['jev'], true>) as JevMove['jev'][];

/** ファイルに書く1手 */
export interface RecordedMove extends GameLogMove {
  /** 何番目の手番か（1 始まり） */
  turn: number;
  /** 打った席 */
  player: number;
}

/** ファイルに書く内容 */
export interface GameRecord {
  version: 1;
  /** ISO 8601（UTC） */
  startedAt: string;
  seed: number;
  botKinds: CpuKind[];
  moves: RecordedMove[];
  result: Ranking[];
}

/** 検査に失敗した。理由は応答に含めない */
class InvalidGameLog extends Error {}

/**
 * 条件が成り立たなければ例外にする
 * @param condition - 成り立つべき条件
 * @throws InvalidGameLog - 成り立たないとき
 */
function ensure(condition: boolean): asserts condition {
  // 不正な値はまとめて同じ扱いにする
  if (!condition) {
    throw new InvalidGameLog();
  }
}

/**
 * @param value - 調べる値
 * @param keys - 持ってよい項目
 * @returns 配列でないオブジェクト
 * @throws InvalidGameLog - オブジェクトでないか、ほかの項目があるとき
 */
function asObject(value: unknown, keys: readonly string[]): Record<string, unknown> {
  ensure(typeof value === 'object' && value !== null && !Array.isArray(value));
  ensure(Object.keys(value).every((key) => keys.includes(key)));
  return value as Record<string, unknown>;
}

/**
 * @param value - 調べる値
 * @param max - 上限
 * @returns 0 以上 max 以下の整数
 * @throws InvalidGameLog - 範囲内の整数でないとき
 */
function asInt(value: unknown, max: number): number {
  ensure(typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max);
  return value;
}

/**
 * @param value - 調べる値
 * @returns 手を比べる文字列
 * @throws InvalidGameLog - 手の形をしていないとき
 */
function keyOf(value: unknown): string {
  try {
    const key: unknown = actionKey(value as Action);
    // 知らない種類の手では、文字列が返らない
    ensure(typeof key === 'string');
    return key;
  } catch {
    // null や、色が配列でないなどの壊れた値
    throw new InvalidGameLog();
  }
}

/**
 * 対局を最初から再現して、記録を作る。手はエンジンが作った合法手を書き、受け取った値は書かない
 * @param body - JSON として読んだ本文
 * @returns 記録
 * @throws InvalidGameLog - 形が違う・合法手でない・終局していないとき
 */
function replay(body: unknown): GameRecord {
  const source = asObject(body, ['seed', 'botKinds', 'startedAt', 'moves']);
  const seed = asInt(source.seed, 0xffffffff);
  const startedAt = asInt(source.startedAt, MAX_STARTED_AT);
  const { botKinds: kinds, moves } = source;
  ensure(Array.isArray(kinds) && kinds.length === GAME_PLAYER_COUNT - 1);
  const botKinds = kinds.map((kind: unknown) => {
    ensure(typeof kind === 'string' && Object.hasOwn(BOT_KIND_LABELS, kind));
    return kind as CpuKind;
  });
  ensure(Array.isArray(moves) && moves.length <= MAX_MOVES);

  let state = createGame({ playerCount: GAME_PLAYER_COUNT, seed });
  const recorded = moves.map((value: unknown): RecordedMove => {
    const move = asObject(value, ['action', 'at', 'jev']);
    const key = keyOf(move.action);
    // 終局した後は合法手が無いので、続きの手もここで弾かれる
    const action = legalActions(state).find((candidate) => actionKey(candidate) === key);
    ensure(action !== undefined);
    const entry: RecordedMove = {
      turn: state.turnCount + 1,
      player: state.currentPlayer,
      action,
      at: asInt(move.at, Number.MAX_SAFE_INTEGER),
    };
    // jev の値は、jev の CPU の手にだけ付けられる
    if (move.jev !== undefined) {
      const jev = JEV_RESULTS.find((item) => item === move.jev);
      ensure(jev !== undefined && botKinds[state.currentPlayer - 1] === 'jev');
      entry.jev = jev;
    }
    state = applyAction(state, action);
    return entry;
  });
  ensure(state.phase === 'ended');

  return {
    version: 1,
    startedAt: new Date(startedAt).toISOString(),
    seed,
    botKinds,
    moves: recorded,
    result: getResult(state),
  };
}

/**
 * /api/game-log の本文を検査して、記録を作る
 * @param body - JSON として読んだ本文
 * @returns 記録。不正なら null
 */
export function parseGameLog(body: unknown): GameRecord | null {
  try {
    return replay(body);
  } catch (error) {
    // 検査の失敗だけを「不正」にする
    if (error instanceof InvalidGameLog) {
      return null;
    }
    throw error;
  }
}

/**
 * logs/games/<UTC の YYYYMMDD-HHMMSS>-<seed>.json に書く。
 * 名前は検査した数値だけから作り、同じ対局は同じファイルに上書きする
 * @param record - 記録
 * @returns 書いたファイルの、作業フォルダからの相対パス
 * @throws Error - 書けないとき
 */
export async function writeGameLog(record: GameRecord): Promise<string> {
  // 例: 2027-01-02T03:04:05.000Z → 20270102-030405
  const time = record.startedAt.replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const file = `logs/games/${time}-${record.seed}.json`;
  const target = path.join(process.cwd(), file);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, `${JSON.stringify(record, null, 2)}\n`, 'utf8');
  return file;
}
