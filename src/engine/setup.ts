import { CARDS } from '@/data/cards';
import { PATRONS } from '@/data/patrons';
import {
  BOARD_SLOTS_PER_TIER,
  GEMS_BY_PLAYER_COUNT,
  RAINBOW_COUNT,
  TIERS,
  patronCount,
} from '@/engine/constants';
import { createRng, shuffle } from '@/engine/rng';
import type { Card, GameState, Patron, PlayerState, TokenCounts } from '@/types/game';

/** createGame の引数 */
export interface CreateGameOptions {
  playerCount: number;
  seed: number;
  /** カードの一覧（省略時は src/data の一覧） */
  cards?: readonly Card[];
  /** パトロンの一覧（省略時は src/data の一覧） */
  patrons?: readonly Patron[];
}

/**
 * 全色が同じ数のトークンを作る
 * @param gems - 宝石1色あたりの数
 * @param rainbow - 虹石の数
 * @returns トークンの数
 */
function uniformTokens(gems: number, rainbow: number): TokenCounts {
  return { ruby: gems, sapphire: gems, emerald: gems, topaz: gems, amethyst: gems, rainbow };
}

/**
 * 対局を始める状態を作る
 * @param options - 人数・シード・カードとパトロンの一覧
 * @returns 最初の状態
 * @throws Error - 人数が 2〜4 でないとき
 */
export function createGame({
  playerCount,
  seed,
  cards = CARDS,
  patrons = PATRONS,
}: CreateGameOptions): GameState {
  const gems = GEMS_BY_PLAYER_COUNT[playerCount];
  // 宝石の数が決まっていない人数は対局できない
  if (gems === undefined) {
    throw new Error(`人数は 2〜4 人です: ${playerCount}`);
  }

  const rng = createRng(seed);
  const decks = TIERS.map((tier) =>
    shuffle(
      cards.filter((card) => card.tier === tier),
      rng
    )
  );
  // 各段の山札の上から場に並べる。足りない枠は null にする
  const board = decks.map((deck) =>
    Array.from({ length: BOARD_SLOTS_PER_TIER }, () => deck.shift() ?? null)
  );
  const openPatrons = shuffle(patrons, rng).slice(0, patronCount(playerCount));
  const firstPlayer = rng.int(playerCount);
  const players = Array.from({ length: playerCount }, (): PlayerState => ({
    tokens: uniformTokens(0, 0),
    cards: [],
    reserved: [],
    patrons: [],
  }));

  return {
    playerCount,
    players,
    supply: uniformTokens(gems, RAINBOW_COUNT),
    board,
    decks,
    patrons: openPatrons,
    firstPlayer,
    currentPlayer: firstPlayer,
    phase: 'action',
    patronChoices: [],
    finalRound: false,
    turnCount: 0,
    log: [],
  };
}
