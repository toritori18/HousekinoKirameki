import { useId } from 'react';
import PatronCostume from '@/components/PatronCostume';
import PatronHead from '@/components/PatronHead';
import PatronHeadwear from '@/components/PatronHeadwear';
import { PATRON_LOOKS } from '@/data/patronPortraits';
import { COLORS, type Patron } from '@/types/game';
import styles from '@/components/PatronPortrait.module.css';

/** PatronPortrait の引数 */
interface PatronPortraitProps {
  patron: Patron;
  /** 持ち物の欄に並べる小さい表示 */
  small?: boolean;
}

/**
 * パトロンの胸像。背景・服・小物は条件の色で塗る
 * @param props - パトロンと大きさ
 * @returns 要素。見た目の定義が無ければ null
 */
export default function PatronPortrait({ patron, small = false }: PatronPortraitProps) {
  // 同じ画面に複数の絵があっても、グラデーションの ID が重ならないようにする
  const gradientId = useId();

  // 見た目の定義が無いパトロンは描かない
  if (!Object.hasOwn(PATRON_LOOKS, patron.id)) {
    return null;
  }
  const look = PATRON_LOOKS[patron.id];
  const required = COLORS.filter((color) => patron.requirement[color] > 0);
  // 2色の条件では、飾りにも2色目を使う
  const [body, hat, accent = hat] = required;
  const colors = { body: styles[body], hat: styles[hat], accent: styles[accent] };

  return (
    <svg
      className={small ? `${styles.portrait} ${styles.small}` : styles.portrait}
      viewBox="0 0 96 96"
      aria-hidden="true"
    >
      <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
        {required.map((color, i) => (
          <stop key={color} className={styles[`${color}Stop`]} offset={i / (required.length - 1)} />
        ))}
      </linearGradient>
      <rect className={styles.paper} width="96" height="96" rx="10" />
      <rect
        className={styles.backdrop}
        width="96"
        height="96"
        rx="10"
        fill={`url(#${gradientId})`}
      />
      <path className={styles.shine} d="M16 96V40C16 -4 80 -4 80 40V96Z" />
      <PatronCostume look={look} colors={colors} />
      <PatronHead look={look} />
      <PatronHeadwear headwear={look.headwear} colors={colors} />
      <rect className={styles.border} x="1" y="1" width="94" height="94" rx="9" />
    </svg>
  );
}
