import { CARDS } from '@/data/cards';
import { PATRONS } from '@/data/patrons';
import type { LogEntryView, Patron } from '@/types/game';
import { GEM_NAMES, playerName } from '@/utils/labels';

/**
 * パトロンの条件を文章にする
 * @param patron - パトロン
 * @returns 例: 紅玉4・翠玉4
 */
export function describeRequirement(patron: Patron): string {
  return Object.entries(patron.requirement)
    .filter(([, count]) => count > 0)
    .map(([color, count]) => `${GEM_NAMES[color as keyof Patron['requirement']]}${count}`)
    .join('・');
}

/**
 * 買ったカードを文章にする。買ったカードは全員に見える情報なので、データの一覧から引く
 * @param cardId - カードの ID
 * @returns 例: 1段の紅玉カード（1点）
 */
function describeCard(cardId: string | undefined): string {
  const card = CARDS.find((candidate) => candidate.id === cardId);
  return card ? `${card.tier}段の${GEM_NAMES[card.color]}カード（${card.points}点）` : 'カード';
}

/**
 * 手そのものを文章にする（主語は含まない）
 * @param entry - 行動の記録
 * @returns 文章
 */
function describeAction(entry: LogEntryView): string {
  const { action } = entry;
  // 手の種類ごとに文章が異なる
  switch (action.type) {
    case 'takeDifferent':
      return `${action.colors.map((color) => GEM_NAMES[color]).join('・')}を取りました`;
    case 'takeSame':
      return `${GEM_NAMES[action.color]}を2個取りました`;
    case 'reserveBoard':
      // 他人の予約は枠が伏せられているので、段だけを書く
      return action.slot === undefined
        ? `${action.tier}段の場のカードを予約しました`
        : `${action.tier}段の場の左から${action.slot + 1}枚目を予約しました`;
    case 'reserveDeck':
      return `${action.tier}段の山札から予約しました`;
    case 'buy': {
      const from = action.source === 'reserved' ? '予約していた' : '';
      return `${from}${describeCard(entry.boughtCardId)}を買いました`;
    }
    case 'pass':
      return 'パスしました';
    case 'discard':
      return `${GEM_NAMES[action.token]}を1個戻しました`;
    case 'choosePatron':
      return 'パトロンを選びました';
  }
}

/**
 * 行動の記録を日本語の文章にする
 * @param entry - 見える状態の行動の記録
 * @returns 文章
 */
export function describeLogEntry(entry: LogEntryView): string {
  const text = `${playerName(entry.player)}: ${describeAction(entry)}`;
  const patron = PATRONS.find((candidate) => candidate.id === entry.patronId);
  return patron ? `${text}（パトロン「${describeRequirement(patron)}」を獲得）` : text;
}
