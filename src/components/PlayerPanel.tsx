import AcquiredCardsButton from '@/components/AcquiredCardsButton';
import CardView from '@/components/CardView';
import GemToken from '@/components/GemToken';
import PatronPortrait from '@/components/PatronPortrait';
import PatronRequirement from '@/components/PatronRequirement';
import PointsBadge from '@/components/PointsBadge';
import { MAX_RESERVED, MAX_TOKENS, TOKEN_TYPES, bonusOf, countTokens, scoreOf } from '@/engine';
import { COLORS, type PlayerViewPlayer } from '@/types/game';
import { HUMAN_SEAT, type CardTarget } from '@/types/ui';
import { playerName } from '@/utils/labels';
import styles from '@/components/PlayerPanel.module.css';

/** PlayerPanel の引数 */
interface PlayerPanelProps {
  player: PlayerViewPlayer;
  interactive: boolean;
  target: CardTarget | null;
  /** クリックするとその場で購入される対象かを調べる関数 */
  isInstantBuy: (target: CardTarget) => boolean;
  onSelectTarget: (target: CardTarget) => void;
  /** 取得カードの窓を開く */
  onShowCards: (opener: HTMLButtonElement) => void;
}

/**
 * 自分のトークン・ボーナス・予約・点数
 * @param props - 自分の持ち物と選択
 * @returns 要素
 */
export default function PlayerPanel({
  player,
  interactive,
  target,
  isInstantBuy,
  onSelectTarget,
  onShowCards,
}: PlayerPanelProps) {
  const bonus = bonusOf(player);
  const tokenTotal = countTokens(player.tokens);
  const reserved = player.reserved ?? [];

  return (
    <section className={styles.panel} aria-label="あなたの持ち物">
      <div className={styles.header}>
        <h2 className={styles.title}>あなた: {scoreOf(player)}点</h2>
        <span className={styles.label}>
          予約 {reserved.length}/{MAX_RESERVED}
        </span>
        <AcquiredCardsButton
          owner={playerName(HUMAN_SEAT)}
          count={player.cards.length}
          onOpen={onShowCards}
        />
      </div>
      <div className={styles.holdings}>
        <div className={styles.row}>
          <span className={styles.label}>
            トークン {tokenTotal}/{MAX_TOKENS}
          </span>
          {TOKEN_TYPES.map((token) => (
            <GemToken key={token} type={token} count={player.tokens[token]} small />
          ))}
        </div>
        <div className={styles.row}>
          <span className={styles.label}>ボーナス</span>
          {COLORS.map((color) => (
            <GemToken key={color} type={color} count={bonus[color]} small />
          ))}
        </div>
      </div>
      <div className={styles.group}>
        <div className={styles.row}>
          <span className={styles.label}>パトロン</span>
          {player.patrons.length === 0 && <span>なし</span>}
          {player.patrons.map((patron) => (
            <span key={patron.id} className={styles.patron}>
              <PatronPortrait patron={patron} small />
              <PointsBadge points={patron.points} />
              <PatronRequirement patron={patron} />
            </span>
          ))}
        </div>
        {/* 予約が無いときは出さず、高さを詰める */}
        {reserved.length > 0 && (
          <div className={styles.row}>
            {reserved.map((card, index) => (
              <CardView
                key={card.id}
                card={card}
                selected={target?.kind === 'reserved' && target.index === index}
                disabled={!interactive}
                instantBuy={isInstantBuy({ kind: 'reserved', index })}
                onSelect={() => onSelectTarget({ kind: 'reserved', index })}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
