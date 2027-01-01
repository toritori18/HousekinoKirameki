// jev に送る盤面の文章と質問を組み立てる（サーバー専用）。
// 盤面の書き方と質問文は docs/jev-spike.md の4章で検証したもの
import { blockedGems, scoreAfterBuy, shortfall } from '@/bots/heuristicBot';
import type { JevPreference } from '@/bots/jevTypes';
import { WINNING_SCORE } from '@/engine/constants';
import { getPayment } from '@/engine/actions';
import { bonusOf, scoreOf } from '@/engine/result';
import { COLORS, type Card, type GemCounts, type PlayerView, type TokenCounts } from '@/types/game';

/**
 * ルールの説明。人数に合わせて、人数と相手の一覧を変える
 * @param playerCount - 対局の人数
 * @returns 英文
 */
function rulesText(playerCount: number): string {
  const opponents = Array.from({ length: playerCount - 1 }, (_, i) => `opp${i + 1}`).join(', ');
  return (
    `Splendor-like gem card game for ${playerCount} players. On a turn a player does exactly one of: take gems, reserve one card (gets one wild "rainbow" token, max 3 reserved), or buy one card. ` +
    'Each bought card gives its points and a permanent bonus (discount) of one gem of its color. A patron gives 3 points automatically to the first player whose bonuses meet its requirement. ' +
    `Reaching ${WINNING_SCORE} points triggers the end of the game; most points wins. \`me\` is the player being advised; ${opponents} play after \`me\` in that order.`
  );
}

/** 中盤・終盤とみなす、最も高い点数の下限（出典なし） */
const MIDDLE_GAME_SCORE = 5;
const ENDGAME_SCORE = 10;
/** 「近い」「やや遠い」とみなす不足数の上限（出典なし） */
const CLOSE_SHORTFALL = 2;
const SOME_WAY_SHORTFALL = 4;

/** 好みを指定する、fit の質問文の先頭に足す文 */
const STYLE_SENTENCES: Readonly<Record<JevPreference, string>> = {
  points:
    '`me` plays a points-focused style: getting points as fast as possible matters most; patrons and hindering opponents matter little.',
  patron:
    '`me` plays a patron-focused style: collecting the bonuses that attract patrons matters most; card points and hindering opponents matter little.',
  disrupt:
    '`me` plays a disruption-focused style: taking away the cards that opponents want matters most; own points and patrons matter little.',
};

/** fit の段階の説明（0〜3） */
const FIT_LEVELS = [
  'Poor: pursuing this card would not help `me` now',
  'Weak: of little use to `me` now',
  'Good: a sensible target for `me` now',
  'Excellent: one of the very best things `me` can pursue now',
];

const PHASE_QUESTION =
  'Is this a point in the game where `me` should prioritize scoring points now, rather than buying cheap cards to build up bonuses?';

/** 札と、文章の中で使う記号 */
interface Labeled {
  label: string;
  card: Card;
  reserved: boolean;
}

/**
 * 場のカード（C1〜）と自分の予約（R1〜）に記号を付ける
 * @param view - 見える状態
 * @returns 記号を付けた札
 */
function labelCards(view: PlayerView): Labeled[] {
  const board = view.board
    .flat()
    .filter((card): card is Card => card !== null)
    .map((card, i) => ({ label: `C${i + 1}`, card, reserved: false }));
  const reserved = (view.players[view.me].reserved ?? []).map((card, i) => ({
    label: `R${i + 1}`,
    card,
    reserved: true,
  }));
  return [...board, ...reserved];
}

/**
 * 0 の項目を除く（文章を短くする）
 * @param counts - 色やトークンごとの数
 * @returns 0 でない項目
 */
function nonZero(counts: GemCounts | TokenCounts): Record<string, number> {
  return Object.fromEntries(Object.entries(counts).filter(([, value]) => value > 0));
}

/**
 * 自分から手番の順に並べた席の番号
 * @param view - 見える状態
 * @returns 席の番号（先頭が自分）
 */
function seatOrder(view: PlayerView): number[] {
  return view.players.map((_, k) => (view.me + k) % view.playerCount);
}

/**
 * 文章の中で使う名前
 * @param k - 自分から手番の順に数えた番号（0 が自分）
 * @returns me か opp と番号
 */
const nameOf = (k: number): string => (k === 0 ? 'me' : `opp${k}`);

/**
 * 不足数を言葉にする
 * @param short - 不足数
 * @returns 言葉
 */
function reachText(short: number): string {
  // 0 は今買える
  if (short === 0) {
    return 'can buy it right now';
  }
  const word =
    short <= CLOSE_SHORTFALL ? 'close' : short <= SOME_WAY_SHORTFALL ? 'some way off' : 'far';
  return `${word} (${short} gems short)`;
}

/**
 * コードで計算した事実の文
 * @param view - 見える状態
 * @returns 英文の一覧
 */
export function buildFacts(view: PlayerView): string[] {
  const me = view.players[view.me];
  const players = seatOrder(view).map((seat) => view.players[seat]);
  const scores = players.map(scoreOf);
  const best = Math.max(...scores.slice(1));
  const top = Math.max(...scores);
  const difference =
    scores[0] >= best
      ? `ahead of or tied with the best opponent by ${scores[0] - best}`
      : `behind the best opponent by ${best - scores[0]}`;
  const stage =
    top >= ENDGAME_SCORE
      ? `ENDGAME (someone is close to ${WINNING_SCORE})`
      : top >= MIDDLE_GAME_SCORE
        ? 'middle game'
        : 'early game';
  const facts = [
    `Scores: ${scores.map((score, k) => `${nameOf(k)} ${score}`).join(', ')}. ${WINNING_SCORE} ends the game.`,
    `me is ${difference} points; me needs ${Math.max(0, WINNING_SCORE - scores[0])} more points to reach ${WINNING_SCORE}.`,
    `Game stage: ${stage}.`,
    ...players.map((player, k) => {
      const bonus = bonusOf(player);
      return `${nameOf(k)} bonuses: ${COLORS.map((color) => `${color} ${bonus[color]}`).join(', ')}.`;
    }),
    ...view.patrons.map((patron, i) => {
      const parts = players.map((player, k) => {
        const bonus = bonusOf(player);
        const missing = COLORS.reduce(
          (sum, color) => sum + Math.max(0, patron.requirement[color] - bonus[color]),
          0
        );
        return `${nameOf(k)} needs ${missing} more bonus cards`;
      });
      return `Patron N${i + 1}: ${parts.join('; ')}.`;
    }),
  ];

  const bonus = bonusOf(me);
  // 札ごとに、自分との距離・パトロンへの寄与・相手が買えるかを書く
  for (const { label, card, reserved } of labelCards(view)) {
    const after = scoreAfterBuy(view, me, card);
    const helps = view.patrons.flatMap((patron, i) =>
      bonus[card.color] < patron.requirement[card.color] ? [`N${i + 1}`] : []
    );
    const short = COLORS.filter(
      (color) => card.cost[color] - bonus[color] - me.tokens[color] > view.supply[color]
    );
    // 虹石で埋められる分を引いた数。虹石1個は、1色の1個にしか使えない
    const blocked = blockedGems(view, card);
    let text = `Card ${label} (${card.color}, ${card.points} points): me ${reachText(shortfall(me, card))}`;
    // 買うと勝利の点数に届くことを書く
    if (after >= WINNING_SCORE) {
      text += `; buying it would take me to ${after} points and reach ${WINNING_SCORE}`;
    }
    text += `; its bonus helps me toward ${helps.length ? `patron ${helps.join(', ')}` : 'no patron'}`;
    // 虹石を使っても、いまの置き場からは集めきれない
    if (blocked > 0) {
      text += `; not enough ${short.join(', ')} left in the supply (${blocked} missing gems cannot be collected now)`;
    }
    // 自分の予約は、相手に取られない
    if (!reserved) {
      const rivals = players.flatMap((player, k) => {
        // 自分と、支払えない相手は除く
        if (k === 0 || !getPayment(player, card)) {
          return [];
        }
        const score = scoreAfterBuy(view, player, card);
        const reaches =
          score >= WINNING_SCORE
            ? ` (which would take ${nameOf(k)} to ${score} points and reach ${WINNING_SCORE})`
            : '';
        return [`${nameOf(k)}${reaches}`];
      });
      text += rivals.length
        ? `; opponents who can buy it right now: ${rivals.join(', ')}`
        : '; no opponent can buy it right now';
    }
    facts.push(`${text}.`);
  }
  return facts;
}

/**
 * 盤面を、生の一覧と事実の文を持つ JSON の文字列にする。見える状態にある情報だけを使う
 * @param view - 見える状態
 * @returns 文字列
 */
export function buildState(view: PlayerView): string {
  const labeled = labelCards(view);
  /** 札の内容 */
  const describe = ({ label, card }: Labeled) => ({
    label,
    tier: card.tier,
    color: card.color,
    points: card.points,
    cost: nonZero(card.cost),
  });
  return JSON.stringify({
    rules: rulesText(view.playerCount),
    gem_supply: view.supply,
    board_cards: labeled.filter((item) => !item.reserved).map(describe),
    players: seatOrder(view).map((seat, k) => {
      const player = view.players[seat];
      return {
        name: nameOf(k),
        tokens: nonZero(player.tokens),
        bought_cards: player.cards.map((card) => ({ color: card.color, points: card.points })),
        patrons_owned: player.patrons.map((patron) => ({ points: patron.points })),
        // 相手の予約は枚数だけ
        ...(k === 0
          ? { reserved_cards: labeled.filter((item) => item.reserved).map(describe) }
          : { reserved_count: player.reservedCount }),
      };
    }),
    open_patrons: view.patrons.map((patron, i) => ({
      label: `N${i + 1}`,
      points: patron.points,
      required_bonuses: nonZero(patron.requirement),
    })),
    facts_computed_by_code: buildFacts(view),
  });
}

/** jev への質問（System One API の形） */
export type JevQuestion =
  | { type: 'noul'; instructions: string }
  | { type: 'score'; instructions: string; criteria: string[] };

/**
 * phase と、候補ごとの fit の質問を作る
 * @param view - 見える状態
 * @param candidates - 評価させる札
 * @param preference - 好み
 * @returns 質問と、fit の質問名ごとのカード ID
 */
export function buildQuestions(
  view: PlayerView,
  candidates: readonly Card[],
  preference: JevPreference
): { questions: Record<string, JevQuestion>; fitIds: Record<string, string> } {
  const labels = new Map(labelCards(view).map(({ label, card }) => [card.id, label]));
  const questions: Record<string, JevQuestion> = {
    phase: { type: 'noul', instructions: PHASE_QUESTION },
  };
  const fitIds: Record<string, string> = {};
  candidates.forEach((card, i) => {
    const name = `fit${i + 1}`;
    fitIds[name] = card.id;
    questions[name] = {
      type: 'score',
      instructions: `${STYLE_SENTENCES[preference]} How well does pursuing card ${labels.get(card.id)} (buying it now, or collecting gems to buy it soon) fit the best strategy for \`me\` in this position?`,
      criteria: FIT_LEVELS,
    };
  });
  return { questions, fitIds };
}
