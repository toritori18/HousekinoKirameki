import type { GameState, LogEntry, LogEntryView, PlayerView } from '@/types/game';

/**
 * 記録を、見るプレイヤーに見せられる形にする。
 * 場の枠が分かると直前の場と突き合わせて予約中のカードが特定できるため、他人の予約は段だけにする
 * @param entry - 行動の記録
 * @param playerIndex - 見るプレイヤーの席の番号
 * @returns 見せる記録
 */
function toLogView(entry: LogEntry, playerIndex: number): LogEntryView {
  const { action } = entry;
  // 自分の手と、場からの予約以外の手はそのまま見せる
  if (entry.player === playerIndex || action.type !== 'reserveBoard') {
    return entry;
  }
  return { ...entry, action: { type: action.type, tier: action.tier } };
}

/**
 * あるプレイヤーから見える状態を作る。山札の中身と、ほかのプレイヤーの予約の中身は含まない
 * @param state - 対局の状態
 * @param playerIndex - 見るプレイヤーの席の番号
 * @returns 見える状態（元の状態とは切り離したコピー）
 * @throws Error - 席の番号が範囲外のとき
 */
export function getPlayerView(state: GameState, playerIndex: number): PlayerView {
  // 存在しない席を渡すと全員の予約が伏せられたまま気付けないため、例外にする
  if (!state.players[playerIndex]) {
    throw new Error(`席の番号が範囲外です: ${playerIndex}`);
  }
  const { players, decks, log, ...visible } = state;
  // 受け取った側が書き換えても対局に影響しないように複製する
  return structuredClone({
    ...visible,
    me: playerIndex,
    deckCounts: decks.map((deck) => deck.length),
    log: log.map((entry) => toLogView(entry, playerIndex)),
    players: players.map(({ tokens, cards, patrons, reserved }, i) => ({
      tokens,
      cards,
      patrons,
      reservedCount: reserved.length,
      reserved: i === playerIndex ? reserved : null,
    })),
  });
}
