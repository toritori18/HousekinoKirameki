import styles from '@/components/PointsBadge.module.css';

/** PointsBadge の引数 */
interface PointsBadgeProps {
  points: number;
  /** 置き場所を調整するクラス名 */
  className?: string;
}

/**
 * 点数を金色の星のメダルで表す
 * @param props - 点数と追加のクラス名
 * @returns 要素
 */
export default function PointsBadge({ points, className }: PointsBadgeProps) {
  const label = `${points}点`;
  return (
    <span
      className={className ? `${styles.badge} ${className}` : styles.badge}
      role="img"
      aria-label={label}
      title={label}
    >
      <svg className={styles.art} viewBox="0 0 40 40" aria-hidden="true">
        {/* 数字が入るように、中央を太らせた星にする */}
        <path
          className={styles.star}
          d="M20 1L26.8 11.6L39 14.8L31 24.6L31.8 37.2L20 32.6L8.2 37.2L9 24.6L1 14.8L13.2 11.6Z"
        />
        {/* 各角の片側を暗くして立体に見せる */}
        <path
          className={styles.shade}
          d="M20 1L26.8 11.6L20 21ZM39 14.8L31 24.6L20 21ZM31.8 37.2L20 32.6V21ZM8.2 37.2L9 24.6L20 21ZM1 14.8L13.2 11.6L20 21Z"
        />
        <text className={styles.number} x="20" y="22">
          {points}
        </text>
      </svg>
    </span>
  );
}
