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

/** 画面に出す記録の1行 */
export interface LogRow {
  /** まとめた最初の記録の番号。後ろに記録が足されても変わらないので、key にする */
  key: number;
  parts: LogPart[];
}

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
 * トークンの数を、宝石の並びにする。数の多い順、同じ数は色の順で、虹石は数にかかわらず最後
 * @param counts - 種類ごとの数
 * @returns 1以上の種類の、宝石と数の並び
 */
function describeTokens(counts: TokenCounts): LogPart[] {
  const order = [...costColors(counts), ...(counts.rainbow > 0 ? (['rainbow'] as const) : [])];
  return order.map((token) => ({ token, count: counts[token] }));
}

/**
 * 続けて戻したトークンを、種類ごとに数える
 * @param entries - 記録。戻した記録だけを数える
 * @returns 種類ごとの戻した数
 */
function countDiscarded(entries: readonly LogEntryView[]): TokenCounts {
  const counts: TokenCounts = {
    ruby: 0,
    sapphire: 0,
    emerald: 0,
    amethyst: 0,
    jet: 0,
    rainbow: 0,
  };
  // 1件の記録で1個戻している
  for (const { action } of entries) {
    // 型を絞り込むために、戻した記録かを確かめる
    if (action.type === 'discard') {
      counts[action.token] += 1;
    }
  }
  return counts;
}

/**
 * 支払いを、買った文の「を」の後ろに続く並びにする
 * @param payment - 支払ったトークン
 * @returns 例: [紅玉]2[虹石]1で。何も支払っていなければ「ボーナスだけで」
 */
function describePayment(payment: TokenCounts): LogPart[] {
  const paid = describeTokens(payment);
  return paid.length > 0 ? [...paid, 'で'] : ['ボーナスだけで'];
}

/**
 * 手そのものを並びにする（主語は含まない）
 * @param entry - 行動の記録
 * @param entries - この行にまとめる記録（戻した数を数える）
 * @returns 文字と宝石の並び
 */
function describeAction(entry: LogEntryView, entries: readonly LogEntryView[]): LogPart[] {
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
      return [...describeTokens(countDiscarded(entries)), 'を戻しました'];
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
 * 1行ぶんの記録を、日本語の文字と宝石の並びにする
 * @param entries - 1件の記録か、同じプレイヤーが続けて戻した記録
 * @returns 文字と宝石の並び
 */
function describeEntries(entries: readonly LogEntryView[]): LogPart[] {
  // パトロンの獲得は、まとめた最後の記録に付く
  const last = entries[entries.length - 1];
  return joinText([
    `${playerName(last.player)}: `,
    ...describeAction(last, entries),
    ...describePatron(last.patronId),
  ]);
}

/**
 * 行動の記録1件を、日本語の文字と宝石の並びにする
 * @param entry - 見える状態の行動の記録
 * @returns 文字と宝石の並び
 */
export function describeLogEntry(entry: LogEntryView): LogPart[] {
  return describeEntries([entry]);
}

/**
 * 画面に出す行を、新しい順に作る。同じプレイヤーが続けて戻した記録は1行にまとめる。
 * 対局の記録そのものは変えない（手を打つときに記録の件数を使うため）
 * @param log - 見える状態の行動の記録（古い順）
 * @param limit - まとめた後の行の上限
 * @returns 新しい順の行
 */
export function recentLogRows(log: readonly LogEntryView[], limit: number): LogRow[] {
  const groups: { key: number; entries: LogEntryView[] }[] = [];
  log.forEach((entry, index) => {
    const previous = groups[groups.length - 1];
    const head = previous?.entries[0];
    // 直前の行が同じプレイヤーの戻した記録なら、足し込む
    if (
      entry.action.type === 'discard' &&
      head?.action.type === 'discard' &&
      head.player === entry.player
    ) {
      previous.entries.push(entry);
    } else {
      groups.push({ key: index, entries: [entry] });
    }
  });
  return groups
    .slice(-limit)
    .reverse()
    .map(({ key, entries }) => ({ key, parts: describeEntries(entries) }));
}
