/** 宝石5色（紅玉・蒼玉・翠玉・紫玉・黒玉） */
export const COLORS = ['ruby', 'sapphire', 'emerald', 'amethyst', 'jet'] as const;

/** 宝石の色 */
export type Color = (typeof COLORS)[number];

/** トークン = 宝石5色 + 虹石 */
export type TokenType = Color | 'rainbow';

/** 色ごとの数 */
export type GemCounts = Record<Color, number>;

/** トークンの種類ごとの数 */
export type TokenCounts = Record<TokenType, number>;

/** カードの段 */
export type Tier = 1 | 2 | 3;

/** カード */
export interface Card {
  id: string;
  tier: Tier;
  color: Color;
  points: number;
  cost: GemCounts;
}

/** パトロン */
export interface Patron {
  id: string;
  points: number;
  requirement: GemCounts;
}

/** プレイヤー1人の持ち物 */
export interface PlayerState {
  tokens: TokenCounts;
  /** 買ったカード（ボーナスと点数の元） */
  cards: Card[];
  /** 予約中のカード（最大3枚） */
  reserved: Card[];
  patrons: Patron[];
}

/** 手番の中の段階 */
export type Phase = 'action' | 'discard' | 'choosePatron' | 'ended';

/** プレイヤーが選ぶ1手 */
export type Action =
  | { type: 'takeDifferent'; colors: Color[] }
  | { type: 'takeSame'; color: Color }
  | { type: 'reserveBoard'; tier: Tier; slot: number }
  | { type: 'reserveDeck'; tier: Tier }
  | { type: 'buy'; source: 'board'; tier: Tier; slot: number }
  | { type: 'buy'; source: 'reserved'; index: number }
  | { type: 'pass' }
  | { type: 'discard'; token: TokenType }
  | { type: 'choosePatron'; patronId: string };

/** 行動の記録 */
export interface LogEntry {
  player: number;
  action: Action;
  /** 買ったカードの ID */
  boughtCardId?: string;
  /** 買ったときに支払ったトークン（ボーナスで割り引いた後の数） */
  payment?: TokenCounts;
  /** 受け取ったパトロンの ID */
  patronId?: string;
}

/** ほかのプレイヤーにも見せられる手。他人の場からの予約は、枠を落として段だけにする */
export type ViewAction = Action | { type: 'reserveBoard'; tier: Tier; slot?: never };

/** あるプレイヤーから見える行動の記録 */
export interface LogEntryView extends Omit<LogEntry, 'action'> {
  action: ViewAction;
}

/** 対局の状態 */
export interface GameState {
  playerCount: number;
  players: PlayerState[];
  /** 宝石置き場 */
  supply: TokenCounts;
  /** [段-1][枠]。山札が尽きた枠は null（位置を保つため） */
  board: (Card | null)[][];
  /** [段-1]。先頭が山札の一番上 */
  decks: Card[][];
  /** 公開中で、まだ誰も受け取っていないパトロン */
  patrons: Patron[];
  firstPlayer: number;
  currentPlayer: number;
  phase: Phase;
  /** phase が choosePatron のときの候補 */
  patronChoices: string[];
  /** 誰かが15点に届いたら true */
  finalRound: boolean;
  /** 終わった手番の数 */
  turnCount: number;
  log: LogEntry[];
}

/** ほかのプレイヤーからも見える持ち物 */
export interface PlayerViewPlayer {
  tokens: TokenCounts;
  cards: Card[];
  patrons: Patron[];
  /** 予約中のカードの枚数 */
  reservedCount: number;
  /** 予約中のカードの中身。自分以外は null */
  reserved: Card[] | null;
}

/** あるプレイヤーから見える状態 */
export interface PlayerView extends Omit<GameState, 'players' | 'decks' | 'log'> {
  /** 自分の席の番号 */
  me: number;
  players: PlayerViewPlayer[];
  /** [段-1] の山札の残り枚数 */
  deckCounts: number[];
  log: LogEntryView[];
}

/** 1人分の順位 */
export interface Ranking {
  /** 席の番号 */
  player: number;
  score: number;
  /** 買ったカードの枚数 */
  cardCount: number;
  /** 順位（1 始まり。同じ順位があると次の順位は飛ぶ） */
  rank: number;
}
