// /api/jev が受け取った本文の検査（サーバー専用）。
// 受け取った値は使い回さず、検査した数値と、ID で引いた src/data の内容だけから見える状態を作り直す
import { JEV_PREFERENCES, type JevPreference } from '@/bots/jevTypes';
import { CARDS } from '@/data/cards';
import { PATRONS } from '@/data/patrons';
import {
  BOARD_SLOTS_PER_TIER,
  GEMS_BY_PLAYER_COUNT,
  MAX_RESERVED,
  MAX_TOKENS,
  RAINBOW_COUNT,
  TIERS,
  TOKEN_TYPES,
  patronCount,
} from '@/engine/constants';
import type { Card, Patron, PlayerView, PlayerViewPlayer, TokenCounts } from '@/types/game';

/** 受け付ける手番の数の上限（壊れた値を弾くための上限。出典なし） */
const MAX_TURN_COUNT = 1000;

const CARD_BY_ID = new Map(CARDS.map((card) => [card.id, card]));
const PATRON_BY_ID = new Map(PATRONS.map((patron) => [patron.id, patron]));

/** 検査に失敗した。理由は応答に含めない */
class InvalidRequest extends Error {}

/**
 * 条件が成り立たなければ例外にする
 * @param condition - 成り立つべき条件
 * @throws InvalidRequest - 成り立たないとき
 */
function ensure(condition: boolean): asserts condition {
  // 不正な値はまとめて同じ扱いにする
  if (!condition) {
    throw new InvalidRequest();
  }
}

/**
 * @param value - 調べる値
 * @returns 配列でないオブジェクト
 * @throws InvalidRequest - オブジェクトでないとき
 */
function asObject(value: unknown): Record<string, unknown> {
  ensure(typeof value === 'object' && value !== null && !Array.isArray(value));
  return value as Record<string, unknown>;
}

/**
 * @param value - 調べる値
 * @param max - 長さの上限
 * @returns 配列
 * @throws InvalidRequest - 配列でないか、長すぎるとき
 */
function asArray(value: unknown, max: number): unknown[] {
  ensure(Array.isArray(value) && value.length <= max);
  return value;
}

/**
 * @param value - 調べる値
 * @param min - 下限
 * @param max - 上限
 * @returns 整数
 * @throws InvalidRequest - 範囲内の整数でないとき
 */
function asInt(value: unknown, min: number, max: number): number {
  ensure(typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max);
  return value;
}

/**
 * ID から src/data の内容を引く。同じものは2回使えない
 * @param value - { id } を持つ値
 * @param table - ID ごとの内容
 * @param used - すでに使った ID
 * @returns src/data の内容
 * @throws InvalidRequest - ID が無いか、重複しているとき
 */
function lookup<T>(value: unknown, table: ReadonlyMap<string, T>, used: Set<string>): T {
  const { id } = asObject(value);
  ensure(typeof id === 'string' && !used.has(id));
  const found = table.get(id);
  ensure(found !== undefined);
  used.add(id);
  return found;
}

/**
 * 種類ごとの数を読む
 * @param value - 調べる値
 * @param gemMax - 宝石の上限
 * @returns トークンの数
 * @throws InvalidRequest - 形か範囲が違うとき
 */
function asTokens(value: unknown, gemMax: number): TokenCounts {
  const source = asObject(value);
  return Object.fromEntries(
    TOKEN_TYPES.map((token) => [
      token,
      asInt(source[token], 0, token === 'rainbow' ? RAINBOW_COUNT : gemMax),
    ])
  ) as TokenCounts;
}

/**
 * プレイヤー1人分を読む
 * @param value - 調べる値
 * @param mine - 自分の席なら true
 * @param playerCount - 人数
 * @param usedCards - すでに使ったカードの ID
 * @param usedPatrons - すでに使ったパトロンの ID
 * @returns プレイヤー
 * @throws InvalidRequest - 不正なとき
 */
function asPlayer(
  value: unknown,
  mine: boolean,
  playerCount: number,
  usedCards: Set<string>,
  usedPatrons: Set<string>
): PlayerViewPlayer {
  const source = asObject(value);
  const reservedCount = asInt(source.reservedCount, 0, MAX_RESERVED);
  let reserved: Card[] | null = null;
  // 相手の予約の中身は受け付けない
  if (mine) {
    reserved = asArray(source.reserved, MAX_RESERVED).map((card) =>
      lookup(card, CARD_BY_ID, usedCards)
    );
    ensure(reserved.length === reservedCount);
  } else {
    ensure(source.reserved === null);
  }
  return {
    tokens: asTokens(source.tokens, MAX_TOKENS),
    cards: asArray(source.cards, CARDS.length).map((card) => lookup(card, CARD_BY_ID, usedCards)),
    patrons: asArray(source.patrons, patronCount(playerCount)).map((patron): Patron =>
      lookup(patron, PATRON_BY_ID, usedPatrons)
    ),
    reservedCount,
    reserved,
  };
}

/**
 * 見える状態を検査して作り直す。jev を使うのは、自分の手番の行動を選ぶ段階だけ
 * @param value - 調べる値
 * @returns 見える状態
 * @throws InvalidRequest - 不正なとき
 */
function asView(value: unknown): PlayerView {
  const source = asObject(value);
  const playerCount = asInt(source.playerCount, 2, 4);
  const me = asInt(source.me, 0, playerCount - 1);
  ensure(source.phase === 'action' && source.currentPlayer === me);
  ensure(typeof source.finalRound === 'boolean');
  ensure(asArray(source.patronChoices, 0).length === 0);
  ensure(asArray(source.log, 0).length === 0);

  const usedCards = new Set<string>();
  const usedPatrons = new Set<string>();
  const players = asArray(source.players, playerCount).map((player, i) =>
    asPlayer(player, i === me, playerCount, usedCards, usedPatrons)
  );
  ensure(players.length === playerCount);

  const rows = asArray(source.board, TIERS.length);
  ensure(rows.length === TIERS.length);
  const board = rows.map((row, i) => {
    const slots = asArray(row, BOARD_SLOTS_PER_TIER);
    ensure(slots.length === BOARD_SLOTS_PER_TIER);
    return slots.map((slot) => {
      // 空の枠
      if (slot === null) {
        return null;
      }
      const card = lookup(slot, CARD_BY_ID, usedCards);
      ensure(card.tier === TIERS[i]);
      return card;
    });
  });

  const deckCounts = asArray(source.deckCounts, TIERS.length).map((count, i) =>
    asInt(count, 0, CARDS.filter((card) => card.tier === TIERS[i]).length)
  );
  ensure(deckCounts.length === TIERS.length);

  return {
    playerCount,
    me,
    players,
    supply: asTokens(source.supply, GEMS_BY_PLAYER_COUNT[playerCount] ?? 0),
    board,
    deckCounts,
    patrons: asArray(source.patrons, patronCount(playerCount)).map((patron) =>
      lookup(patron, PATRON_BY_ID, usedPatrons)
    ),
    firstPlayer: asInt(source.firstPlayer, 0, playerCount - 1),
    currentPlayer: me,
    phase: 'action',
    patronChoices: [],
    finalRound: source.finalRound,
    turnCount: asInt(source.turnCount, 0, MAX_TURN_COUNT),
    log: [],
  };
}

/** 検査した依頼 */
export interface JevRequest {
  view: PlayerView;
  preference: JevPreference;
}

/**
 * /api/jev の本文を検査する。view と preference 以外の項目（質問文や候補など）があれば受け付けない
 * @param body - JSON として読んだ本文
 * @returns 依頼。不正なら null
 */
export function parseRequest(body: unknown): JevRequest | null {
  try {
    const source = asObject(body);
    ensure(Object.keys(source).every((key) => key === 'view' || key === 'preference'));
    const preference = JEV_PREFERENCES.find((item) => item === source.preference);
    ensure(preference !== undefined);
    return { view: asView(source.view), preference };
  } catch (error) {
    // 検査の失敗だけを「不正」にする
    if (error instanceof InvalidRequest) {
      return null;
    }
    throw error;
  }
}
