import GemToken from '@/components/GemToken';
import { COLORS, type Card } from '@/types/game';
import { GEM_NAMES } from '@/utils/labels';
import styles from '@/components/CardView.module.css';

/** CardView の引数 */
interface CardViewProps {
  /** 表向きに出すカード。null は空の枠（faceDownLabel があれば裏向き） */
  card: Card | null;
  faceDownLabel?: string;
  small?: boolean;
  selected?: boolean;
  disabled?: boolean;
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
  small = false,
  selected = false,
  disabled = false,
  onSelect,
}: CardViewProps) {
  const classNames = [styles.card];
  // 状態に応じて見た目を足す
  if (small) {
    classNames.push(styles.small);
  }
  if (selected) {
    classNames.push(styles.selected);
  }

  let content;
  // 表向き・裏向き・空の枠で中身が異なる
  if (card) {
    classNames.push(styles[card.color]);
    content = (
      <>
        <span className={styles.header}>
          <span>{GEM_NAMES[card.color]}</span>
          <span className={styles.points}>{card.points > 0 ? `${card.points}点` : ''}</span>
        </span>
        <span className={styles.bonus}>
          <GemToken type={card.color} small />
        </span>
        <span className={styles.cost}>
          {COLORS.filter((color) => card.cost[color] > 0).map((color) => (
            <GemToken key={color} type={color} count={card.cost[color]} small />
          ))}
        </span>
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
