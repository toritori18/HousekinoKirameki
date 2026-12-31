import type { TokenType } from '@/types/game';
import { GEM_COLOR_NAMES, GEM_NAMES, gemInitial } from '@/utils/labels';
import styles from '@/components/GemToken.module.css';

/** GemToken の引数 */
interface GemTokenProps {
  type: TokenType;
  /** 個数（省略時は図形だけ） */
  count?: number;
  small?: boolean;
}

/**
 * 宝石・虹石1種類の図形と個数
 * @param props - 種類・個数・大きさ
 * @returns 要素
 */
export default function GemToken({ type, count, small = false }: GemTokenProps) {
  const label = `${GEM_NAMES[type]}（${GEM_COLOR_NAMES[type]}）`;
  return (
    <span className={small ? `${styles.token} ${styles.small}` : styles.token} title={label}>
      <span className={`${styles.shape} ${styles[type]}`} role="img" aria-label={label}>
        <span className={styles.initial} aria-hidden="true">
          {gemInitial(type)}
        </span>
      </span>
      {count !== undefined && <span className={styles.count}>{count}</span>}
    </span>
  );
}
