import { useId, type ReactNode } from 'react';
import type { TokenType } from '@/types/game';
import { GEM_COLOR_NAMES, GEM_NAMES } from '@/utils/labels';
import styles from '@/components/GemToken.module.css';

/** GemToken の引数 */
interface GemTokenProps {
  type: TokenType;
  /** 個数（省略時は絵だけ） */
  count?: number;
  small?: boolean;
  /** 個数の前に × を付ける（必要な数を表すとき） */
  times?: boolean;
  /** 個数を絵の中央に重ねて書く */
  countInside?: boolean;
}

/** 頂点の座標（viewBox は 32 × 32） */
type Point = readonly [number, number];

/** 図形の中心 */
const CENTER = 16;

/** カット面を持つ石の外周。色だけに頼らないよう形を変える。座標は本プロジェクトの決定。出典なし */
const OUTLINES: Readonly<Record<TokenType, readonly Point[]>> = {
  // クッション型
  ruby: [
    [9, 2],
    [23, 2],
    [30, 9],
    [30, 23],
    [23, 30],
    [9, 30],
    [2, 23],
    [2, 9],
  ],
  // オーバル型
  sapphire: [
    [16, 1],
    [23, 3],
    [27, 9],
    [28, 16],
    [27, 23],
    [23, 29],
    [16, 31],
    [9, 29],
    [5, 23],
    [4, 16],
    [5, 9],
    [9, 3],
  ],
  // エメラルドカット
  emerald: [
    [10, 1],
    [22, 1],
    [27, 6],
    [27, 26],
    [22, 31],
    [10, 31],
    [5, 26],
    [5, 6],
  ],
  // ペアシェイプ
  amethyst: [
    [16, 0],
    [22, 8],
    [27, 16],
    [28, 22],
    [24, 29],
    [16, 31],
    [8, 29],
    [4, 22],
    [5, 16],
    [10, 8],
  ],
  // 六角形のステップカット
  jet: [
    [16, 1],
    [29, 8.5],
    [29, 23.5],
    [16, 31],
    [3, 23.5],
    [3, 8.5],
  ],
  // ラウンドブリリアント
  rainbow: [
    [16, 1],
    [26.6, 5.4],
    [31, 16],
    [26.6, 26.6],
    [16, 31],
    [5.4, 26.6],
    [1, 16],
    [5.4, 5.4],
  ],
};

/** 虹石のグラデーションの色（左上から右下へ）。虹の色で、宝石の色ではない */
const RAINBOW_STOPS = ['red', 'yellow', 'green', 'blue'] as const;

/**
 * SVG の points 属性の値にする
 * @param points - 頂点の並び
 * @returns 属性の値
 */
function toPoints(points: readonly Point[]): string {
  return points.map((point) => point.join(',')).join(' ');
}

/**
 * 面の明るさを4段に分ける。左上から光が当たる
 * @param points - 面の頂点
 * @param shift - 隣の面と差を付けるためにずらす量
 * @returns クラス名
 */
function toneOf(points: readonly Point[], shift = 0): string {
  const sum = points.reduce((total, [x, y]) => total + x + y, 0);
  const light = CENTER * 2 - sum / points.length - shift;
  // 左上の面
  if (light > 8) {
    return styles.tone1;
  }
  // 上寄りの面
  if (light > 0) {
    return styles.tone2;
  }
  return light > -8 ? styles.tone3 : styles.tone4;
}

/**
 * 外周と中央のテーブル面の間を、交互の三角形に分けてカット面にする
 * @param outline - 外周の頂点
 * @returns カット面の図形
 */
function facets(outline: readonly Point[]): ReactNode {
  const table = outline.map(([x, y]): Point => [
    CENTER + (x - CENTER) * 0.5,
    CENTER + (y - CENTER) * 0.5,
  ]);

  return (
    <>
      {outline.map((point, i) => {
        const next = (i + 1) % outline.length;
        const crown: Point[] = [point, outline[next], table[i]];
        const star: Point[] = [outline[next], table[next], table[i]];
        return (
          <g key={i} className={styles.facet}>
            <polygon className={toneOf(crown)} points={toPoints(crown)} />
            <polygon className={toneOf(star, 8)} points={toPoints(star)} />
          </g>
        );
      })}
      <polygon className={styles.table} points={toPoints(table)} />
      {/* テーブル面の左上半分に映り込みを入れる */}
      <polygon
        className={styles.reflection}
        points={toPoints(table.filter(([x, y]) => x + y <= CENTER * 2 + 1))}
      />
    </>
  );
}

/**
 * 宝石・虹石の絵
 * @param props - 種類
 * @returns 要素
 */
function GemArt({ type }: { type: TokenType }) {
  // 同じ画面に虹石が複数あっても、グラデーションの ID が重ならないようにする
  const gradientId = useId();

  return (
    <svg className={styles.art} viewBox="-1 -1 34 34" aria-hidden="true">
      {type === 'rainbow' && (
        <linearGradient id={gradientId} x1="0.15" y1="0.15" x2="0.85" y2="0.85">
          {RAINBOW_STOPS.map((color, i) => (
            <stop
              key={color}
              className={styles[`${color}Stop`]}
              offset={i / (RAINBOW_STOPS.length - 1)}
            />
          ))}
        </linearGradient>
      )}
      <polygon
        // 虹石はグラデーションで塗るので、CSS の塗りを指定しない
        className={type === 'rainbow' ? undefined : styles.stone}
        fill={type === 'rainbow' ? `url(#${gradientId})` : undefined}
        points={toPoints(OUTLINES[type])}
      />
      {facets(OUTLINES[type])}
      <polygon className={styles.edge} points={toPoints(OUTLINES[type])} />
      {/* きらめき */}
      <path
        className={styles.spark}
        d="M9 5Q9.8 9.2 14 10Q9.8 10.8 9 15Q8.2 10.8 4 10Q8.2 9.2 9 5Z"
      />
    </svg>
  );
}

/**
 * 宝石・虹石1種類の絵と個数
 * @param props - 種類・個数・大きさ・× の有無と個数の位置
 * @returns 要素
 */
export default function GemToken({
  type,
  count,
  small = false,
  times = false,
  countInside = false,
}: GemTokenProps) {
  const label = `${GEM_NAMES[type]}（${GEM_COLOR_NAMES[type]}）`;
  const classNames = [styles.token];
  // 指定に応じて、大きさと個数の位置を変える
  if (small) {
    classNames.push(styles.small);
  }
  if (countInside) {
    classNames.push(styles.inside);
  }

  return (
    <span className={classNames.join(' ')} title={label}>
      <span className={`${styles.shape} ${styles[type]}`} role="img" aria-label={label}>
        <GemArt type={type} />
      </span>
      {count !== undefined && (
        <span className={styles.count}>
          {times && '×'}
          {count}
        </span>
      )}
    </span>
  );
}
