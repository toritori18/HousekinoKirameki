import { MAX_RESERVED, TAKE_SAME_MIN_SUPPLY, TIERS, TOKEN_TYPES } from '@/engine/constants';
import { bonusOf } from '@/engine/result';
import {
  COLORS,
  type Action,
  type Card,
  type Color,
  type GameState,
  type PlayerState,
  type TokenCounts,
} from '@/types/game';

/** 異なる色を取るときの、通常の色の数 */
export const TAKE_DIFFERENT_COUNT = 3;

/**
 * カードを買うときの支払いを決める。
 * 色ごとに、ボーナスで割り引いた分をまず宝石で払い、足りない分だけ虹石で払う
 * （払い方を選べないのは本プロジェクトの決定。出典なし）
 * @param player - 買うプレイヤー（見える状態のプレイヤーも渡せる）
 * @param card - 買うカード
 * @returns 支払うトークン。支払えないときは null
 */
export function getPayment(
  player: Pick<PlayerState, 'tokens' | 'cards'>,
  card: Card
): TokenCounts | null {
  const bonus = bonusOf(player);
  const payment: TokenCounts = {
    ruby: 0,
    sapphire: 0,
    emerald: 0,
    amethyst: 0,
    jet: 0,
    rainbow: 0,
  };
  // 色ごとに、宝石で払う分と虹石で埋める分を積み上げる
  for (const color of COLORS) {
    const need = Math.max(0, card.cost[color] - bonus[color]);
    payment[color] = Math.min(need, player.tokens[color]);
    payment.rainbow += need - payment[color];
  }
  return payment.rainbow <= player.tokens.rainbow ? payment : null;
}

/**
 * 順序を考えない組み合わせを、元の並び順で列挙する
 * @param items - 元の要素
 * @param size - 選ぶ数
 * @returns 組み合わせの一覧
 */
function combinations<T>(items: readonly T[], size: number): T[][] {
  // 選び終えたら、空の組を1つ返して再帰を止める
  if (size === 0) {
    return [[]];
  }
  return items.flatMap((item, i) =>
    combinations(items.slice(i + 1), size - 1).map((rest) => [item, ...rest])
  );
}

/**
 * 異なる色を取る手を列挙する
 * @param supply - 宝石置き場
 * @returns 合法な takeDifferent の一覧
 */
function takeDifferentActions(supply: TokenCounts): Action[] {
  const available: Color[] = COLORS.filter((color) => supply[color] > 0);
  // 置き場に3色あれば3色だけ。3色未満のときに限り、少ない数でも取れる
  const sizes =
    available.length >= TAKE_DIFFERENT_COUNT
      ? [TAKE_DIFFERENT_COUNT]
      : available.map((_, i) => available.length - i);
  return sizes.flatMap((size) =>
    combinations(available, size).map((colors): Action => ({ type: 'takeDifferent', colors }))
  );
}

/**
 * phase が action のときの合法手を列挙する（pass は除く）
 * @param state - 対局の状態
 * @returns 合法手の一覧
 */
function turnActions(state: GameState): Action[] {
  const player = state.players[state.currentPlayer];
  const actions = takeDifferentActions(state.supply);

  // 置き場に十分ある色だけ、2つ取れる
  for (const color of COLORS) {
    // 残りが少ない色は2つ取れない
    if (state.supply[color] >= TAKE_SAME_MIN_SUPPLY) {
      actions.push({ type: 'takeSame', color });
    }
  }

  // 予約の上限に達していなければ、場か山札から予約できる
  if (player.reserved.length < MAX_RESERVED) {
    // 場のカードがある枠を予約の対象にする
    for (const tier of TIERS) {
      state.board[tier - 1].forEach((card, slot) => {
        // 空の枠は予約できない
        if (card !== null) {
          actions.push({ type: 'reserveBoard', tier, slot });
        }
      });
    }
    // 山札が残っている段を予約の対象にする
    for (const tier of TIERS) {
      // 引くカードが無い段は予約できない
      if (state.decks[tier - 1].length > 0) {
        actions.push({ type: 'reserveDeck', tier });
      }
    }
  }

  // 場のカードのうち、支払えるものを買える
  for (const tier of TIERS) {
    state.board[tier - 1].forEach((card, slot) => {
      // 空の枠と支払えないカードは除く
      if (card !== null && getPayment(player, card) !== null) {
        actions.push({ type: 'buy', source: 'board', tier, slot });
      }
    });
  }
  player.reserved.forEach((card, index) => {
    // 支払える予約カードだけ買える
    if (getPayment(player, card) !== null) {
      actions.push({ type: 'buy', source: 'reserved', index });
    }
  });

  return actions;
}

/**
 * 手番のプレイヤーの合法手を返す。並び順は状態だけで決まる
 * @param state - 対局の状態
 * @returns 合法手の一覧。対局が終わっていれば空の配列
 */
export function legalActions(state: GameState): Action[] {
  // 段階ごとに行える手が異なる
  switch (state.phase) {
    case 'ended':
      return [];
    case 'discard': {
      const { tokens } = state.players[state.currentPlayer];
      return TOKEN_TYPES.filter((token) => tokens[token] > 0).map((token): Action => ({
        type: 'discard',
        token,
      }));
    }
    case 'choosePatron':
      return state.patronChoices.map((patronId): Action => ({ type: 'choosePatron', patronId }));
    case 'action': {
      const actions = turnActions(state);
      return actions.length > 0 ? actions : [{ type: 'pass' }];
    }
  }
}

/**
 * 手を比べるための文字列を作る。色を選んだ順番が違っても同じ文字列になる
 * @param action - 手
 * @returns 手を表す文字列
 */
export function actionKey(action: Action): string {
  // 手の種類ごとに、手を区別する値だけを並べる
  switch (action.type) {
    case 'takeDifferent': {
      const colors = [...action.colors].sort((a, b) => COLORS.indexOf(a) - COLORS.indexOf(b));
      return `${action.type}:${colors.join(',')}`;
    }
    case 'takeSame':
      return `${action.type}:${action.color}`;
    case 'reserveBoard':
      return `${action.type}:${action.tier}:${action.slot}`;
    case 'reserveDeck':
      return `${action.type}:${action.tier}`;
    case 'buy':
      return action.source === 'board'
        ? `${action.type}:${action.source}:${action.tier}:${action.slot}`
        : `${action.type}:${action.source}:${action.index}`;
    case 'pass':
      return action.type;
    case 'discard':
      return `${action.type}:${action.token}`;
    case 'choosePatron':
      return `${action.type}:${action.patronId}`;
  }
}
