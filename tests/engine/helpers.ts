import type {
  Card,
  Color,
  GameState,
  GemCounts,
  Patron,
  PlayerState,
  Tier,
  TokenCounts,
} from '@/types/game';

/**
 * 指定した色以外が 0 の色ごとの数を作る
 * @param counts - 0 でない色
 * @returns 色ごとの数
 */
export function gems(counts: Partial<GemCounts> = {}): GemCounts {
  return { ruby: 0, sapphire: 0, emerald: 0, topaz: 0, amethyst: 0, ...counts };
}

/**
 * 指定した種類以外が 0 のトークンを作る
 * @param counts - 0 でない種類
 * @returns トークンの数
 */
export function tokens(counts: Partial<TokenCounts> = {}): TokenCounts {
  return { ...gems(), rainbow: 0, ...counts };
}

/**
 * テスト用のカードを作る
 * @param id - ID
 * @param values - 変えたい値
 * @returns カード（既定は1段・紅玉・0点・コストは蒼玉3）
 */
export function card(id: string, values: Partial<Card> = {}): Card {
  return {
    id,
    tier: 1,
    color: 'ruby',
    points: 0,
    cost: gems({ sapphire: 3 }),
    ...values,
  };
}

/**
 * 同じ色の買ったカードを並べる（ボーナスを持たせるため）
 * @param color - 色
 * @param count - 枚数
 * @returns カードの一覧
 */
export function bonusCards(color: Color, count: number): Card[] {
  return Array.from({ length: count }, (_, i) => card(`bonus-${color}-${i}`, { color }));
}

/**
 * テスト用のパトロンを作る
 * @param id - ID
 * @param requirement - 必要なボーナス
 * @returns 3点のパトロン
 */
export function patron(id: string, requirement: Partial<GemCounts>): Patron {
  return { id, points: 3, requirement: gems(requirement) };
}

/**
 * プレイヤーを作る
 * @param values - 変えたい値
 * @returns 何も持たないプレイヤー
 */
export function player(values: Partial<PlayerState> = {}): PlayerState {
  return { tokens: tokens(), cards: [], reserved: [], patrons: [], ...values };
}

/**
 * 2人対戦の小さな状態を作る。場は各段4枚、山札は各段2枚、先手は席 0
 * @param values - 変えたい値
 * @returns 状態
 */
export function makeState(values: Partial<GameState> = {}): GameState {
  const tiers: Tier[] = [1, 2, 3];
  return {
    playerCount: 2,
    players: [player(), player()],
    supply: tokens({ ruby: 4, sapphire: 4, emerald: 4, topaz: 4, amethyst: 4, rainbow: 5 }),
    board: tiers.map((tier) => [0, 1, 2, 3].map((i) => card(`b${tier}-${i}`, { tier }))),
    decks: tiers.map((tier) => [0, 1].map((i) => card(`d${tier}-${i}`, { tier }))),
    patrons: [],
    firstPlayer: 0,
    currentPlayer: 0,
    phase: 'action',
    patronChoices: [],
    finalRound: false,
    turnCount: 0,
    log: [],
    ...values,
  };
}
