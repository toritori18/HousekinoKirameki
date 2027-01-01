import GemToken from '@/components/GemToken';
import PointsBadge from '@/components/PointsBadge';
import type { Card } from '@/types/game';
import { costColors } from '@/utils/cost';
import styles from '@/components/CardView.module.css';
import a11y from '@/styles/a11y.module.css';

/** CardView の引数 */
interface CardViewProps {
  /** 表向きに出すカード。null は空の枠（faceDownLabel があれば裏向き） */
  card: Card | null;
  faceDownLabel?: string;
  selected?: boolean;
  disabled?: boolean;
  /** クリックするとその場で購入されるカードなら true（表向きのカードだけで使う） */
  instantBuy?: boolean;
  /** 指定すると、選べるボタンになる */
  onSelect?: () => void;
}

/**
 * カード1枚。表向き・裏向き・空の枠を表示する
 * @param props - カードと表示の指定
 * @returns 要素
 */
export default function CardView({
  card,
  faceDownLabel,
  selected = false,
  disabled = false,
  instantBuy = false,
  onSelect,
}: CardViewProps) {
  const classNames = [styles.card];
  // 状態に応じて見た目を足す
  if (selected) {
    classNames.push(styles.selected);
  }

  let content;
  // 表向き・裏向き・空の枠で中身が異なる
  if (card) {
    classNames.push(styles.face, styles[card.color]);
    content = (
      <>
        {/* ボタンの読み上げは中身から作られる。色名は宝石の絵の名前が伝える */}
        <span className={styles.bonus}>
          <GemToken type={card.color} />
          {card.points > 0 && <PointsBadge points={card.points} className={styles.points} />}
        </span>
        <span className={styles.costArea}>
          {/* 画面には出さないが、読み上げでボーナスとコストを区別できるように残す */}
          <span className={a11y.visuallyHidden}>コスト</span>
          <span className={styles.cost}>
            {costColors(card.cost).map((color) => (
              <GemToken key={color} type={color} count={card.cost[color]} countInside />
            ))}
          </span>
        </span>
        {/* 購入は取り消せないので、色だけに頼らず文字で示し、読み上げにも含める */}
        {instantBuy && <span className={styles.instantBuy}>すぐ買える</span>}
      </>
    );
  } else {
    classNames.push(faceDownLabel ? styles.back : styles.empty);
    content = <span className={styles.backLabel}>{faceDownLabel ?? 'なし'}</span>;
  }

  // 選べるカードはキーボードでも操作できるようにボタンにする
  if (onSelect) {
    return (
      <button
        type="button"
        className={classNames.join(' ')}
        aria-pressed={selected}
        disabled={disabled}
        onClick={onSelect}
      >
        {content}
      </button>
    );
  }
  return <div className={classNames.join(' ')}>{content}</div>;
}
