import { actionKey, getPayment, legalActions } from '@/engine/actions';
import { MAX_TOKENS, TOKEN_TYPES, WINNING_SCORE } from '@/engine/constants';
import { bonusOf, scoreOf } from '@/engine/result';
import {
  COLORS,
  type Action,
  type Card,
  type GameState,
  type LogEntry,
  type PlayerState,
  type Tier,
} from '@/types/game';

/**
 * 変更してよいコピーを作る。カードとパトロン、過去の記録は書き換えないので共有する
 * @param state - 元の状態
 * @returns コピー
 */
function cloneState(state: GameState): GameState {
  return {
    ...state,
    players: state.players.map((player) => ({
      tokens: { ...player.tokens },
      cards: [...player.cards],
      reserved: [...player.reserved],
      patrons: [...player.patrons],
    })),
    supply: { ...state.supply },
    board: state.board.map((row) => [...row]),
    decks: state.decks.map((deck) => [...deck]),
    patrons: [...state.patrons],
    patronChoices: [...state.patronChoices],
    log: [...state.log],
  };
}

/**
 * 場のカードを取り除き、同じ段の山札の一番上で補充する
 * @param state - 書き換える状態
 * @param tier - 段
 * @param slot - 枠
 * @returns 取り除いたカード
 * @throws Error - 枠が空のとき
 */
function takeFromBoard(state: GameState, tier: Tier, slot: number): Card {
  const card = state.board[tier - 1][slot];
  // 合法手の確認後なので通常は起きないが、型を絞り込むために確かめる
  if (!card) {
    throw new Error(`場の枠が空です: ${tier}段 ${slot}`);
  }
  state.board[tier - 1][slot] = state.decks[tier - 1].shift() ?? null;
  return card;
}

/**
 * カードを予約し、置き場に虹石があれば1つ取る
 * @param state - 書き換える状態
 * @param card - 予約するカード
 */
function reserve(state: GameState, card: Card): void {
  const player = state.players[state.currentPlayer];
  player.reserved.push(card);
  // 虹石が残っていなくても予約はできる
  if (state.supply.rainbow > 0) {
    state.supply.rainbow -= 1;
    player.tokens.rainbow += 1;
  }
}

/**
 * カードを買う
 * @param state - 書き換える状態
 * @param action - 買う手
 * @param entry - この手の記録
 * @throws Error - カードが無いか、支払えないとき
 */
function buy(state: GameState, action: Extract<Action, { type: 'buy' }>, entry: LogEntry): void {
  const player = state.players[state.currentPlayer];
  const card =
    action.source === 'board'
      ? takeFromBoard(state, action.tier, action.slot)
      : player.reserved.splice(action.index, 1)[0];
  const payment = card ? getPayment(player, card) : null;
  // 合法手の確認後なので通常は起きないが、型を絞り込むために確かめる
  if (!payment) {
    throw new Error(`カードを買えません: ${actionKey(action)}`);
  }
  // 支払ったトークンは置き場に戻る
  for (const token of TOKEN_TYPES) {
    player.tokens[token] -= payment[token];
    state.supply[token] += payment[token];
  }
  player.cards.push(card);
  entry.boughtCardId = card.id;
}

/**
 * 手そのものの効果を状態に反映する（手番の終わりの処理は含まない）
 * @param state - 書き換える状態
 * @param action - 合法な手
 * @param entry - この手の記録
 * @throws Error - 手が状態と合わないとき
 */
function perform(state: GameState, action: Action, entry: LogEntry): void {
  const player = state.players[state.currentPlayer];
  // 手の種類ごとに効果が異なる
  switch (action.type) {
    case 'takeDifferent':
      // 選んだ色を1つずつ取る
      for (const color of action.colors) {
        state.supply[color] -= 1;
        player.tokens[color] += 1;
      }
      break;
    case 'takeSame':
      state.supply[action.color] -= 2;
      player.tokens[action.color] += 2;
      break;
    case 'reserveBoard':
      reserve(state, takeFromBoard(state, action.tier, action.slot));
      break;
    case 'reserveDeck': {
      const card = state.decks[action.tier - 1].shift();
      // 合法手の確認後なので通常は起きないが、型を絞り込むために確かめる
      if (!card) {
        throw new Error(`山札が空です: ${action.tier}段`);
      }
      reserve(state, card);
      break;
    }
    case 'buy':
      buy(state, action, entry);
      break;
    case 'discard':
      player.tokens[action.token] -= 1;
      state.supply[action.token] += 1;
      break;
    case 'pass':
    case 'choosePatron':
      // pass は何もしない。パトロンの受け取りは手番の終わりの処理で行う
      break;
  }
}

/**
 * 持っているトークンの合計
 * @param player - プレイヤー
 * @returns トークンの数
 */
function countTokens(player: PlayerState): number {
  return TOKEN_TYPES.reduce((sum, token) => sum + player.tokens[token], 0);
}

/**
 * 公開中のパトロンを手番のプレイヤーに渡す
 * @param state - 書き換える状態
 * @param patronId - パトロンの ID
 * @param entry - 受け取りのきっかけになった手の記録
 * @throws Error - パトロンが公開されていないとき
 */
function receivePatron(state: GameState, patronId: string, entry: LogEntry): void {
  const index = state.patrons.findIndex((patron) => patron.id === patronId);
  // 公開されていないパトロンは受け取れない
  if (index < 0) {
    throw new Error(`パトロンがありません: ${patronId}`);
  }
  state.players[state.currentPlayer].patrons.push(...state.patrons.splice(index, 1));
  entry.patronId = patronId;
}

/**
 * 手番を終えて次のプレイヤーに進む。最後の周が一巡したら対局を終える
 * @param state - 書き換える状態
 */
function endTurn(state: GameState): void {
  // 15点に届いたら、全員の手番の回数がそろうまでで終わりにする
  if (scoreOf(state.players[state.currentPlayer]) >= WINNING_SCORE) {
    state.finalRound = true;
  }
  state.turnCount += 1;
  state.currentPlayer = (state.currentPlayer + 1) % state.playerCount;
  state.patronChoices = [];
  // 次が先手なら、全員の手番の回数がそろっている
  state.phase = state.finalRound && state.currentPlayer === state.firstPlayer ? 'ended' : 'action';
}

/**
 * 行動のあとの処理（トークンの上限、パトロン、手番の交代）を行う
 * @param state - 書き換える状態
 * @param entry - 直前の手の記録
 */
function resolveTurnEnd(state: GameState, entry: LogEntry): void {
  const player = state.players[state.currentPlayer];
  // 上限を超えている間は、トークンを戻すまで手番が終わらない
  if (countTokens(player) > MAX_TOKENS) {
    state.phase = 'discard';
    return;
  }

  const bonus = bonusOf(player);
  const eligible = state.patrons.filter((patron) =>
    COLORS.every((color) => bonus[color] >= patron.requirement[color])
  );
  // 複数あるときは、1枚を選んでもらう
  if (eligible.length >= 2) {
    state.phase = 'choosePatron';
    state.patronChoices = eligible.map((patron) => patron.id);
    return;
  }
  // 1枚だけなら自動で受け取る
  if (eligible.length === 1) {
    receivePatron(state, eligible[0].id, entry);
  }
  endTurn(state);
}

/**
 * 手を適用した新しい状態を返す。引数の状態は変更しない
 * @param state - 今の状態
 * @param action - 手番のプレイヤーの手
 * @returns 新しい状態
 * @throws Error - 合法手でないとき
 */
export function applyAction(state: GameState, action: Action): GameState {
  const key = actionKey(action);
  // 記録には、呼び出し側の値ではなくエンジンが作った手を残す
  const legal = legalActions(state).find((candidate) => actionKey(candidate) === key);
  // 合法手の一覧に無い手は受け付けない
  if (!legal) {
    throw new Error(`合法手ではありません: ${key}`);
  }

  const next = cloneState(state);
  const entry: LogEntry = { player: next.currentPlayer, action: legal };
  next.log.push(entry);
  perform(next, legal, entry);

  // パトロンを選んだあとは、上限とパトロンを調べ直さない（1手番に1枚まで）
  if (legal.type === 'choosePatron') {
    receivePatron(next, legal.patronId, entry);
    endTurn(next);
  } else {
    resolveTurnEnd(next, entry);
  }
  return next;
}
