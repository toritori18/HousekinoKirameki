import GemToken from '@/components/GemToken';
import { COLORS, type Patron } from '@/types/game';
import { describeRequirement } from '@/utils/logText';
import styles from '@/components/PatronRequirement.module.css';

/**
 * パトロンの条件を、宝石の絵と数で表す
 * @param props - パトロン
 * @returns 要素
 */
export default function PatronRequirement({ patron }: { patron: Patron }) {
  return (
    // 読み上げは、絵の代わりに条件の文章を1つにまとめて伝える
    <span className={styles.requirement} role="img" aria-label={describeRequirement(patron)}>
      {COLORS.filter((color) => patron.requirement[color] > 0).map((color) => (
        <GemToken key={color} type={color} count={patron.requirement[color]} small times />
      ))}
    </span>
  );
}
