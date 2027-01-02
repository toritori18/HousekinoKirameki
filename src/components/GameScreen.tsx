import { useRef, useState } from 'react';
import AcquiredCardsDialog from '@/components/AcquiredCardsDialog';
import ActionLog from '@/components/ActionLog';
import Board from '@/components/Board';
import DiscardDialog from '@/components/DiscardDialog';
import OpponentPanel from '@/components/OpponentPanel';
import PatronDialog from '@/components/PatronDialog';
import PlayerPanel from '@/components/PlayerPanel';
import ResultDialog from '@/components/ResultDialog';
import { useGame } from '@/components/useGame';
import { TIERS, actionKey } from '@/engine';
import type { Action, Color } from '@/types/game';
import { HUMAN_SEAT, type CardTarget, type GameConfig } from '@/types/ui';
import { BOT_KIND_LABELS, playerName } from '@/utils/labels';
import {
  buyAction,
  clickAction,
  isSelectionComplete,
  reserveAction,
  reservesWithoutRainbow,
  selectionToAction,
  toggleGem,
} from '@/utils/selection';
import styles from '@/components/GameScreen.module.css';

/** GameScreen の引数 */
interface GameScreenProps {
  config: GameConfig;
  /** 同じ設定で新しい対局を始める */
  onRetry: () => void;
  onBackToStart: () => void;
}

/**
 * 対戦画面。表示には、人間の席から見える状態だけを使う
 * @param props - 対局の設定と、対局が終わった後の操作
 * @returns 要素
 */
export default function GameScreen({ config, onRetry, onBackToStart }: GameScreenProps) {
  const { view, legalKeys, result, act, canUndo, undo, fallbackSeats, logNotice } = useGame(config);
  const [selectedGems, setSelectedGems] = useState<Color[]>([]);
  const [target, setTarget] = useState<CardTarget | null>(null);
  /** 「予約する」を先に押して、予約するカードを選んでいる最中か */
  const [reserving, setReserving] = useState(false);
  /** 結果の窓を閉じて、最後の盤面を見ているか */
  const [resultClosed, setResultClosed] = useState(false);
  /** 取得カードの窓を開いている席。閉じていれば null */
  const [cardsSeat, setCardsSeat] = useState<number | null>(null);
  /** 取得カードの窓を開いたボタン。閉じたときにフォーカスを戻す */
  const cardsOpener = useRef<HTMLButtonElement | null>(null);

  const me = view.players[HUMAN_SEAT];
  const myTurn = view.currentPlayer === HUMAN_SEAT && view.phase !== 'ended';
  const canAct = myTurn && view.phase === 'action';
  const showResultDialog = result !== null && !resultClosed;
  const showDiscardDialog = myTurn && view.phase === 'discard';
  const showPatronDialog = myTurn && view.phase === 'choosePatron';

  // ほかの窓が出るときは、重ならないように取得カードの窓を閉じる。
  // 隠すだけにすると、その窓を閉じた後にまた現れるので、状態ごと戻す
  if (cardsSeat !== null && (showResultDialog || showDiscardDialog || showPatronDialog)) {
    setCardsSeat(null);
  }

  /**
   * 取得カードの窓を開く
   * @param seat - 見る席
   * @param opener - 押したボタン
   */
  const openCards = (seat: number, opener: HTMLButtonElement): void => {
    cardsOpener.current = opener;
    setCardsSeat(seat);
  };

  /** 取得カードの窓を閉じて、開いたボタンへフォーカスを戻す */
  const closeCards = (): void => {
    setCardsSeat(null);
    cardsOpener.current?.focus();
  };

  /**
   * 手が今の合法手に含まれるかを調べる
   * @param action - 手（形にならない選択は null）
   * @returns 行えれば true
   */
  const isLegal = (action: Action | null): action is Action =>
    action !== null && legalKeys.has(actionKey(action));

  /** 宝石・カードの選択と、予約するカードを選ぶ状態を終える */
  const clearSelection = (): void => {
    setSelectedGems([]);
    setTarget(null);
    setReserving(false);
  };

  /**
   * 人間の手を適用して、選択を解除する
   * @param action - 手（行えない手は無視する）
   */
  const perform = (action: Action | null): void => {
    // ボタンの無効化をすり抜けても、合法手以外は適用しない
    if (!isLegal(action)) {
      return;
    }
    act(action);
    clearSelection();
  };

  /**
   * 宝石置き場の宝石を押す。選択が完成したら、そのまま獲得する
   * @param color - 押した色
   */
  const pickGem = (color: Color): void => {
    const next = toggleGem(selectedGems, color, isLegal({ type: 'takeSame', color }));
    setTarget(null);
    setReserving(false);
    // まだ宝石を足せる間は、選び直せるように選択にとどめる
    if (isSelectionComplete(next, isLegal)) {
      perform(selectionToAction(next));
    } else {
      setSelectedGems(next);
    }
  };

  /**
   * カードや山札をクリックしたときに、すぐ行う手を調べる
   * @param next - クリックする対象
   * @returns すぐ行う手。選択するだけなら null
   */
  const clickActionFor = (next: CardTarget): Action | null => {
    // 対象の種類ごとにカードを取り出す（山札は null）
    const card =
      next.kind === 'board'
        ? view.board[next.tier - 1][next.slot]
        : next.kind === 'reserved'
          ? (me.reserved?.[next.index] ?? null)
          : null;
    return clickAction({ target: next, card, player: me, reserving, isLegal });
  };

  /**
   * クリックするとその場で購入される対象かを調べる
   * @param next - 調べる対象
   * @returns 購入されれば true
   */
  const isInstantBuy = (next: CardTarget): boolean =>
    // CPU の手番の合法手で判定しないように、人間が行動を選べるときに限る
    canAct && clickActionFor(next)?.type === 'buy';

  /**
   * カードや山札を押す。すぐ行える手があれば行い、無ければ選択する
   * @param next - 押した対象
   */
  const pickTarget = (next: CardTarget): void => {
    const action = clickActionFor(next);
    // 手が決まらないときは、ボタンで決められるように選択する
    if (action) {
      perform(action);
      return;
    }
    clearSelection();
    setTarget(next);
  };

  /** 宝石を取る前に戻して、選択を解除する */
  const undoTake = (): void => {
    undo();
    clearSelection();
  };

  const takeAction = selectionToAction(selectedGems);
  const buy = target && buyAction(target);
  const reserve = target && reserveAction(target);
  const canStartReserve = TIERS.some(
    (tier) =>
      isLegal({ type: 'reserveDeck', tier }) ||
      view.board[tier - 1].some((_, slot) => isLegal({ type: 'reserveBoard', tier, slot }))
  );

  /** 対象を選んでいればすぐ予約し、選んでいなければ予約するカードを選ぶ状態を切り替える */
  const pressReserve = (): void => {
    // 場のカードや山札を選んでいるとき
    if (target) {
      perform(reserve);
      return;
    }
    clearSelection();
    setReserving(!reserving);
  };

  return (
    <div className={styles.screen}>
      <div className={styles.opponents}>
        {view.players.map((player, seat) =>
          seat === HUMAN_SEAT ? null : (
            <OpponentPanel
              key={seat}
              seat={seat}
              botKind={config.botKinds[seat - 1]}
              player={player}
              active={view.currentPlayer === seat && view.phase !== 'ended'}
              onShowCards={(opener) => openCards(seat, opener)}
            />
          )
        )}
      </div>

      <div className={styles.main}>
        <Board
          view={view}
          interactive={canAct}
          selectedGems={selectedGems}
          target={target}
          isInstantBuy={isInstantBuy}
          onGemClick={pickGem}
          onSelectTarget={pickTarget}
        />

        <div className={styles.side}>
          <ActionLog view={view} />

          {/* 読み上げられるように、空でも要素は残す */}
          <div className={styles.fallback} role="status">
            {fallbackSeats.map((seat) => (
              <p key={seat}>
                {playerName(seat)}（{BOT_KIND_LABELS[config.botKinds[seat - 1]]}
                ）は jev の判断を使わずに打ちました。
              </p>
            ))}
          </div>

          <div className={styles.actions}>
            <div className={styles.controls}>
              {result && resultClosed && (
                // 閉じた直後もキーボードで開き直せるように、フォーカスを移す
                <button
                  type="button"
                  className={styles.showResult}
                  autoFocus
                  onClick={() => setResultClosed(false)}
                >
                  結果を見る
                </button>
              )}
              {/* 完成した選択はすぐ獲得するので、出るのは置き場の色が足りず、少なく取れる場面だけ */}
              {isLegal(takeAction) && (
                <button type="button" onClick={() => perform(takeAction)}>
                  取る
                </button>
              )}
              <button type="button" disabled={!isLegal(buy)} onClick={() => perform(buy)}>
                買う
              </button>
              <button
                type="button"
                aria-pressed={target ? undefined : reserving}
                disabled={target ? !isLegal(reserve) : !canStartReserve}
                onClick={pressReserve}
              >
                {reserving ? '予約するカードを選択中' : '予約する'}
              </button>
              <button
                type="button"
                disabled={selectedGems.length === 0 && target === null && !reserving}
                onClick={clearSelection}
              >
                選択を解除
              </button>
              {isLegal({ type: 'pass' }) && (
                <button type="button" onClick={() => perform({ type: 'pass' })}>
                  パス
                </button>
              )}
            </div>

            {/* 読み上げられるように、空でも要素は残す */}
            <div className={styles.notice} role="status">
              {reservesWithoutRainbow(canAct && canStartReserve, view.supply.rainbow) && (
                <p>虹石が残っていないため、予約しても虹石はもらえません。</p>
              )}
            </div>
          </div>

          <PlayerPanel
            player={me}
            interactive={canAct}
            target={target}
            isInstantBuy={isInstantBuy}
            onSelectTarget={pickTarget}
            onShowCards={(opener) => openCards(HUMAN_SEAT, opener)}
          />
        </div>
      </div>

      {cardsSeat !== null && (
        <AcquiredCardsDialog
          owner={playerName(cardsSeat)}
          cards={view.players[cardsSeat].cards}
          onClose={closeCards}
        />
      )}
      {result && !resultClosed && (
        <ResultDialog
          ranking={result}
          players={view.players}
          botKinds={config.botKinds}
          logNotice={logNotice}
          onRetry={onRetry}
          onBackToStart={onBackToStart}
          onClose={() => setResultClosed(true)}
        />
      )}
      {showDiscardDialog && (
        <DiscardDialog
          tokens={me.tokens}
          onDiscard={(token) => perform({ type: 'discard', token })}
          onUndo={canUndo ? undoTake : undefined}
        />
      )}
      {showPatronDialog && (
        <PatronDialog
          patrons={view.patrons.filter((patron) => view.patronChoices.includes(patron.id))}
          onChoose={(patronId) => perform({ type: 'choosePatron', patronId })}
        />
      )}
    </div>
  );
}
