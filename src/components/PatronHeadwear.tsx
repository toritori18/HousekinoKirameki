import type { ReactNode } from 'react';
import type { PatronColors } from '@/components/PatronCostume';
import type { PatronLook } from '@/data/patronPortraits';
import styles from '@/components/PatronPortrait.module.css';

/** PatronHeadwear の引数 */
interface PatronHeadwearProps {
  headwear: PatronLook['headwear'];
  colors: PatronColors;
}

/**
 * 帽子や冠
 * @param props - 種類と条件の色
 * @returns SVG の図形
 */
export default function PatronHeadwear({ headwear, colors }: PatronHeadwearProps) {
  const shapes: Record<PatronLook['headwear'], ReactNode> = {
    crown: (
      <>
        <path className={styles.gold} d="M34 23L32 5L41 13L48 2L55 13L64 5L62 23Q48 18 34 23Z" />
        <circle className={colors.hat} cx="48" cy="15" r="3.2" />
        <circle className={colors.accent} cx="39" cy="17" r="2" />
        <circle className={colors.accent} cx="57" cy="17" r="2" />
      </>
    ),
    topHat: (
      <>
        <path className={colors.hat} d="M35 25L33 3Q48 -1 63 3L61 25Z" />
        <path className={colors.body} d="M34.5 18Q48 15 61.5 18L61 23Q48 20 35 23Z" />
        <ellipse className={colors.hat} cx="48" cy="25" rx="22" ry="3.5" />
        <path className={styles.shine} d="M38 4h5l1 13h-5Z" />
      </>
    ),
    wizardHat: (
      <>
        <path
          className={colors.hat}
          d="M30 26Q42 16 44 2Q56 -2 70 8Q58 6 57 11L66 26Q48 20 30 26Z"
        />
        <path
          className={styles.gold}
          d="M48 10l1.5 3.4 3.7.4-2.8 2.5.8 3.7-3.2-2-3.2 2 .8-3.7-2.8-2.5 3.7-.4Z"
        />
        <path className={colors.body} d="M29 27Q48 18 67 27Q48 24 29 27Z" />
      </>
    ),
    bandana: (
      <>
        <path className={colors.hat} d="M32 29C30 12 66 12 64 29Q48 21 32 29Z" />
        <path className={colors.hat} d="M63 24L74 20L70 28L76 34L63 30Z" />
        <circle className={styles.glint} cx="42" cy="20" r="1" />
        <circle className={styles.glint} cx="52" cy="18" r="1" />
      </>
    ),
    captainCap: (
      <>
        <path className={styles.white} d="M30 17Q48 -1 66 17L62 23H34Z" />
        <path className={colors.hat} d="M33 20H63V27Q48 23 33 27Z" />
        <path className={styles.ink} d="M34 27Q48 22 62 27Q48 30 34 27Z" />
        <path
          className={styles.gold}
          d="M46 12h4v3h3v2h-3v6q3-1 4-3l2 1q-2 5-8 5t-8-5l2-1q1 2 4 3v-6h-3v-2h3Z"
        />
      </>
    ),
    beret: (
      <>
        <path
          className={colors.hat}
          d="M30 26C20 10 54 2 68 16C74 24 62 26 56 23C48 20 38 22 30 26Z"
        />
        <path className={styles.shine} d="M34 17Q42 9 54 11Q44 13 37 20Z" />
        <circle className={colors.hat} cx="50" cy="8" r="2" />
      </>
    ),
    tiara: (
      <>
        <path
          className={styles.steel}
          d="M36 24L39 16L43 20L48 11L53 20L57 16L60 24Q48 19 36 24Z"
        />
        <circle className={colors.hat} cx="48" cy="18" r="2.6" />
        <circle className={colors.accent} cx="41" cy="21" r="1.4" />
        <circle className={colors.accent} cx="55" cy="21" r="1.4" />
      </>
    ),
    featherCap: (
      <>
        <path className={styles.white} d="M58 18Q66 0 84 2Q78 16 62 22Z" />
        <path className={styles.line} d="M60 20Q68 10 80 5" />
        <path className={colors.hat} d="M28 28Q34 6 56 11Q68 15 64 26Q48 21 28 28Z" />
        <circle className={styles.gold} cx="59" cy="19" r="2.5" />
      </>
    ),
    mortarboard: (
      <>
        <path className={colors.hat} d="M34 18H62V26Q48 21 34 26Z" />
        <path className={colors.hat} d="M48 4L76 14L48 23L20 14Z" />
        <path className={styles.tassel} d="M48 13L68 17V30" />
        <path className={styles.gold} d="M65 29h6l1 7h-8Z" />
      </>
    ),
    helmet: (
      <>
        <path className={colors.hat} d="M48 12C46 -2 66 -2 76 14C66 8 58 10 52 14Z" />
        <path className={styles.steel} d="M30 42C24 2 72 2 66 42L61 40V28Q48 22 35 28V40Z" />
        <path className={styles.shine} d="M34 24Q37 13 47 11Q40 16 38 24Z" />
        <circle className={colors.accent} cx="48" cy="18" r="2.6" />
      </>
    ),
  };
  return <g>{shapes[headwear]}</g>;
}
