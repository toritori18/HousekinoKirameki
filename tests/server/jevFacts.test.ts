// jev に送る事実の文が、エンジンで実際に手を適用した結果と一致するかを、多くの局面で調べる
import { spreadSeed } from '@tests/bots/seeds';
import { describe, expect, it } from 'vitest';
import { heuristicBot, randomBot } from '@/bots';
import { applyAction, bonusOf, createGame, createRng, getPlayerView, scoreOf } from '@/engine';
import { getPayment, legalActions } from '@/engine/actions';
import { buildFacts } from '@/server/jev/prompt';
import { COLORS, type Card, type GameState, type PlayerState, type Tier } from '@/types/game';

/**
 * 対局の途中の、行動を選ぶ局面を集める。RandomBot は予約が多く、虹石を持つ局面が出やすい
 * @returns 局面
 */
function positions(): GameState[] {
  const states: GameState[] = [];
  // HeuristicBot と RandomBot を混ぜた対局を、数手おきに抜き出す
  for (let game = 0; game < 30; game++) {
    let state = createGame({ playerCount: 4, seed: spreadSeed(game + 50) });
    const rng = createRng(game + 1);
    let step = 0;
    // 終わらない対局は打ち切る
    while (state.phase !== 'ended' && state.turnCount < 200) {
      // 行動を選ぶ局面だけを使う
      if (state.phase === 'action' && step % 5 === 0) {
        states.push(state);
      }
      const bot = (state.currentPlayer + game) % 2 === 0 ? heuristicBot : randomBot;
      const view = getPlayerView(state, state.currentPlayer);
      state = applyAction(state, bot.chooseAction(view, legalActions(state), rng));
      step++;
    }
  }
  return states;
}

/**
 * 虹石を何個足せば支払えるかを、エンジンの支払いの判定で数える
 * @param player - プレイヤー
 * @param card - カード
 * @returns 足りない数
 */
function extraRainbowNeeded(player: PlayerState, card: Card): number {
  let extra = 0;
  // 支払えるようになるまで、虹石を1つずつ足す
  while (
    getPayment(
      { ...player, tokens: { ...player.tokens, rainbow: player.tokens.rainbow + extra } },
      card
    ) === null
  ) {
    extra++;
  }
  return extra;
}

/**
 * そのプレイヤーがカードを買った直後の点数を、実際に手を適用して求める
 * @param state - 局面
 * @param seat - 買うプレイヤー
 * @param card - 買うカード
 * @returns 点数
 */
function scoreByEngine(state: GameState, seat: number, card: Card): number {
  // そのプレイヤーの手番にして、払えるだけの虹石を持たせる
  const players = state.players.map((player, i) =>
    i === seat
      ? {
          ...player,
          tokens: { ...player.tokens, rainbow: 20 },
          reserved: [card],
        }
      : player
  );
  let next = applyAction(
    { ...state, players, currentPlayer: seat },
    { type: 'buy', source: 'reserved', index: 0 }
  );
  // 虹石を増やした分で上限を超えても、点数は変わらない。パトロンはすべて同じ点数なので、どれを選んでも点数は同じ
  if (next.phase === 'choosePatron') {
    next = applyAction(next, { type: 'choosePatron', patronId: next.patronChoices[0] });
  }
  // 上限の超過で手番が終わらないときは、パトロンを受け取る前なので戻してから調べる
  while (next.phase === 'discard') {
    next = applyAction(next, { type: 'discard', token: 'rainbow' });
  }
  // 戻したあとに、パトロンの選択になることがある
  if (next.phase === 'choosePatron') {
    next = applyAction(next, { type: 'choosePatron', patronId: next.patronChoices[0] });
  }
  return scoreOf(next.players[seat]);
}

describe('事実の文とエンジンの計算', () => {
  it('不足数・集められない数・買える相手・15点・パトロンまでの枚数が一致する', () => {
    const states = positions();
    /** 調べた内容が、実際に局面に現れたかを数える */
    const seen = { rainbowCovers: 0, blocked: 0, rivalReaches: 0, meReaches: 0 };

    for (const state of states) {
      const seat = state.currentPlayer;
      const view = getPlayerView(state, seat);
      const facts = buildFacts(view);
      const me = state.players[seat];
      const seats = view.players.map((_, k) => (seat + k) % view.playerCount);

      view.patrons.forEach((patron, i) => {
        const line = facts.find((fact) => fact.startsWith(`Patron N${i + 1}:`));
        const written = [...(line ?? '').matchAll(/needs (\d+) more/g)].map((m) => Number(m[1]));
        const expected = seats.map((s) => {
          const bonus = bonusOf(state.players[s]);
          return COLORS.reduce((n, c) => n + Math.max(0, patron.requirement[c] - bonus[c]), 0);
        });
        expect(written).toEqual(expected);
      });

      const board = view.board.flatMap((row, t) =>
        row.flatMap((card, slot) => (card ? [{ card, tier: (t + 1) as Tier, slot }] : []))
      );
      const labeled = [
        ...board.map((item, i) => ({ label: `C${i + 1}`, card: item.card, source: item })),
        ...me.reserved.map((card, i) => ({ label: `R${i + 1}`, card, source: null })),
      ];
      const legal = legalActions(state);

      for (const { label, card, source } of labeled) {
        const line = facts.find((fact) => fact.startsWith(`Card ${label} (`)) ?? '';
        const short = extraRainbowNeeded(me, card);
        expect(line).toContain(short === 0 ? 'me can buy it right now' : `(${short} gems short)`);
        // 場のカードは、合法手とも一致する
        if (source) {
          const canBuy = legal.some(
            (action) =>
              action.type === 'buy' &&
              action.source === 'board' &&
              action.tier === source.tier &&
              action.slot === source.slot
          );
          expect(canBuy).toBe(short === 0);
        }

        // 置き場の宝石をすべて取れたとしても足りない数
        const all = { ...me.tokens };
        // 置き場の分を足す
        for (const color of COLORS) {
          all[color] += state.supply[color];
        }
        const blocked = extraRainbowNeeded({ ...me, tokens: all }, card);
        const written = line.match(/\((\d+) missing gems cannot be collected now\)/);
        expect(Number(written?.[1] ?? 0)).toBe(blocked);
        const shortColors = COLORS.filter(
          (c) => card.cost[c] - bonusOf(me)[c] - me.tokens[c] > state.supply[c]
        );
        seen.blocked += blocked > 0 ? 1 : 0;
        seen.rainbowCovers += shortColors.length > 0 && blocked === 0 ? 1 : 0;

        const mine = scoreByEngine(state, seat, card);
        const reach = line.match(/buying it would take me to (\d+) points/);
        expect(reach ? Number(reach[1]) : null).toBe(mine >= 15 ? mine : null);
        seen.meReaches += reach ? 1 : 0;

        // 自分の予約には、相手の記述を書かない
        if (!source) {
          expect(line).not.toContain('opponent');
          continue;
        }
        const rivals = seats.flatMap((s, k) => {
          // 自分と、支払えない相手は除く
          if (k === 0 || getPayment(state.players[s], card) === null) {
            return [];
          }
          const score = scoreByEngine(state, s, card);
          seen.rivalReaches += score >= 15 ? 1 : 0;
          return [
            score >= 15
              ? `opp${k} (which would take opp${k} to ${score} points and reach 15)`
              : `opp${k}`,
          ];
        });
        expect(
          line.endsWith(
            rivals.length
              ? `; opponents who can buy it right now: ${rivals.join(', ')}.`
              : '; no opponent can buy it right now.'
          )
        ).toBe(true);
      }
    }

    expect(states.length).toBeGreaterThan(300);
    // どの場合も、実際に調べたことを確かめる
    for (const count of Object.values(seen)) {
      expect(count).toBeGreaterThan(0);
    }
  }, 30_000);
});
