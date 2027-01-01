import { CARDS } from '@/data/cards';
import { PATRONS } from '@/data/patrons';
import {
  COLORS,
  type Color,
  type LogEntryView,
  type Patron,
  type Tier,
  type TokenCounts,
  type TokenType,
} from '@/types/game';
import { costColors } from '@/utils/cost';
import { GEM_NAMES, playerName } from '@/utils/labels';

/**
 * 行動の記録の1かけら。文字列はそのまま出し、token は宝石の絵（count があれば個数も）、
 * card は段・宝石の絵・点数を囲んだ枠で出す
 */
export type LogPart =
  | string
  | { token: TokenType; count?: number }
  | { card: { tier: Tier; color: Color; points: number } };

/**
 * パトロンの条件を文章にする
 * @param patron - パトロン
 * @returns 例: 紅玉4・翠玉4
 */
export function describeRequirement(patron: Patron): string {
  return COLORS.filter((color) => patron.requirement[color] > 0)
    .map((color) => `${GEM_NAMES[color]}${patron.requirement[color]}`)
    .join('・');
}

/**
 * 買ったカードを並びにする。買ったカードは全員に見える情報なので、データの一覧から引く
 * @param cardId - カードの ID
 * @returns 段・色・点数を持つかけら。見つからなければ文字の「カード」
 */
function describeCard(cardId: string | undefined): LogPart {
  const card = CARDS.find((candidate) => candidate.id === cardId);
  return card ? { card: { tier: card.tier, color: card.color, points: card.points } } : 'カード';
}

/**
 * 支払いを、買った文の「を」の後ろに続く並びにする
 * @param payment - 支払ったトークン
 * @returns 例: [紅玉]2[虹石]1で。何も支払っていなければ「ボーナスだけで」
 */
function describePayment(payment: TokenCounts): LogPart[] {
  // 虹石は数にかかわらず最後に出す
  const paid = [...costColors(payment), ...(payment.rainbow > 0 ? (['rainbow'] as const) : [])];
  return paid.length > 0
    ? [...paid.map((token) => ({ token, count: payment[token] })), 'で']
    : ['ボーナスだけで'];
}

/**
 * 手そのものを並びにする（主語は含まない）
 * @param entry - 行動の記録
 * @returns 文字と宝石の並び
 */
function describeAction(entry: LogEntryView): LogPart[] {
  const { action } = entry;
  // 手の種類ごとに文章が異なる
  switch (action.type) {
    case 'takeDifferent':
      return [...action.colors.map((color) => ({ token: color })), 'を取りました'];
    case 'takeSame':
      return [{ token: action.color, count: 2 }, 'を取りました'];
    case 'reserveBoard':
      // 他人の予約は枠が伏せられているので、段だけを書く
      return action.slot === undefined
        ? [`${action.tier}段の場のカードを予約しました`]
        : [`${action.tier}段の場の左から${action.slot + 1}枚目を予約しました`];
    case 'reserveDeck':
      return [`${action.tier}段の山札から予約しました`];
    case 'buy': {
      const from = action.source === 'reserved' ? ['予約していた'] : [];
      const paid = entry.payment ? describePayment(entry.payment) : [];
      return [...from, describeCard(entry.boughtCardId), 'を', ...paid, '買いました'];
    }
    case 'pass':
      return ['パスしました'];
    case 'discard':
      return [{ token: action.token, count: 1 }, 'を戻しました'];
    case 'choosePatron':
      return ['パトロンを選びました'];
  }
}

/**
 * 受け取ったパトロンを、記録の後ろに付ける並びにする
 * @param patronId - パトロンの ID
 * @returns 例: （パトロン[紅玉]4[翠玉]4を獲得）。受け取っていなければ空
 */
function describePatron(patronId: string | undefined): LogPart[] {
  const patron = PATRONS.find((candidate) => candidate.id === patronId);
  // パトロンを受け取っていない手には何も付けない
  if (!patron) {
    return [];
  }
  const requirement = COLORS.filter((color) => patron.requirement[color] > 0).map((color) => ({
    token: color,
    count: patron.requirement[color],
  }));
  return ['（パトロン', ...requirement, 'を獲得）'];
}

/**
 * 隣り合う文字列を1つにつなぐ
 * @param parts - 文字と宝石の並び
 * @returns 文字列が続かない並び
 */
function joinText(parts: readonly LogPart[]): LogPart[] {
  const joined: LogPart[] = [];
  // 直前も今回も文字列なら、直前に足し込む
  for (const part of parts) {
    const last = joined[joined.length - 1];
    if (typeof part === 'string' && typeof last === 'string') {
      joined[joined.length - 1] = last + part;
    } else {
      joined.push(part);
    }
  }
  return joined;
}

/**
 * 行動の記録を、日本語の文字と宝石の並びにする
 * @param entry - 見える状態の行動の記録
 * @returns 文字と宝石の並び
 */
export function describeLogEntry(entry: LogEntryView): LogPart[] {
  return joinText([
    `${playerName(entry.player)}: `,
    ...describeAction(entry),
    ...describePatron(entry.patronId),
  ]);
}
