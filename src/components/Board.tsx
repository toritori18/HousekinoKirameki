import CardView from '@/components/CardView';
import GemToken from '@/components/GemToken';
import PatronPortrait from '@/components/PatronPortrait';
import PatronRequirement from '@/components/PatronRequirement';
import PointsBadge from '@/components/PointsBadge';
import { TIERS } from '@/engine';
import { COLORS, type Color, type PlayerView } from '@/types/game';
import type { CardTarget } from '@/types/ui';
import { GEM_NAMES } from '@/utils/labels';
import styles from '@/components/Board.module.css';

/** Board の引数 */
interface BoardProps {
  view: PlayerView;
  /** 人間が行動を選べるときだけ true */
  interactive: boolean;
  selectedGems: readonly Color[];
  target: CardTarget | null;
  /** クリックするとその場で購入される対象かを調べる関数 */
  isInstantBuy: (target: CardTarget) => boolean;
  onGemClick: (color: Color) => void;
  onSelectTarget: (target: CardTarget) => void;
}

/** 上の段ほど強いカードになるように、3段目から並べる */
const TIERS_TOP_DOWN = [...TIERS].reverse();

/**
 * 場（上に宝石置き場、下の左にパトロン、右に3段のカードと山札）
 * @param props - 見える状態と選択
 * @returns 要素
 */
export default function Board({
  view,
  interactive,
  selectedGems,
  target,
  isInstantBuy,
  onGemClick,
  onSelectTarget,
}: BoardProps) {
  return (
    <section className={styles.board} aria-label="場">
      <div className={styles.supply}>
        <h2 className={styles.heading}>宝石置き場</h2>
        {COLORS.map((color) => {
          const selected = selectedGems.filter((gem) => gem === color).length;
          return (
            <button
              key={color}
              type="button"
              className={selected > 0 ? `${styles.gem} ${styles.selected}` : styles.gem}
              aria-pressed={selected > 0}
              disabled={!interactive || view.supply[color] === 0}
              onClick={() => onGemClick(color)}
            >
              <GemToken type={color} count={view.supply[color]} />
              <span>{GEM_NAMES[color]}</span>
              <span className={styles.picked}>{selected > 0 ? `${selected}個選択` : ''}</span>
            </button>
          );
        })}
        <div className={styles.gem}>
          <GemToken type="rainbow" count={view.supply.rainbow} />
          <span>{GEM_NAMES.rainbow}</span>
          <span className={styles.picked}>予約で獲得</span>
        </div>
      </div>

      <div className={styles.field}>
        <div className={styles.patrons}>
          <h2 className={styles.patronsTitle}>パトロン</h2>
          {view.patrons.map((patron) => (
            <div key={patron.id} className={styles.patron}>
              <PatronPortrait patron={patron} />
              <PointsBadge points={patron.points} className={styles.points} />
              <div className={styles.info}>
                <PatronRequirement patron={patron} />
              </div>
            </div>
          ))}
        </div>

        <div className={styles.tiers}>
          {TIERS_TOP_DOWN.map((tier) => (
            <div key={tier} className={styles.row}>
              <CardView
                card={null}
                faceDownLabel={`${tier}段の山札\n残り${view.deckCounts[tier - 1]}枚`}
                selected={target?.kind === 'deck' && target.tier === tier}
                disabled={!interactive || view.deckCounts[tier - 1] === 0}
                onSelect={() => onSelectTarget({ kind: 'deck', tier })}
              />
              {view.board[tier - 1].map((card, slot) => (
                <CardView
                  key={card?.id ?? `empty-${slot}`}
                  card={card}
                  selected={
                    target?.kind === 'board' && target.tier === tier && target.slot === slot
                  }
                  disabled={!interactive}
                  instantBuy={isInstantBuy({ kind: 'board', tier, slot })}
                  onSelect={card ? () => onSelectTarget({ kind: 'board', tier, slot }) : undefined}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
