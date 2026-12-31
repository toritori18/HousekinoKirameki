import type { ReactNode } from 'react';
import type { PatronLook } from '@/data/patronPortraits';
import styles from '@/components/PatronPortrait.module.css';

/** 衣装と小物を塗る色のクラス名 */
export interface PatronColors {
  body: string;
  hat: string;
  accent: string;
}

/**
 * 衣装の襟や飾り
 * @param outfit - 種類
 * @param colors - 条件の色
 * @returns 図形
 */
function outfitShape(outfit: PatronLook['outfit'], colors: PatronColors): ReactNode {
  const shapes: Record<PatronLook['outfit'], ReactNode> = {
    royal: (
      <>
        <path
          className={styles.white}
          d="M27 65Q34 58 42 59Q48 68 54 59Q62 58 69 65L64 73Q55 66 48 78Q41 66 32 73Z"
        />
        <path
          className={styles.ink}
          d="M33 67l1 3M39 63l1 3M57 63l-1 3M63 67l-1 3M44 70l1 3M52 70l-1 3"
        />
      </>
    ),
    coat: (
      <>
        <path className={styles.white} d="M40 60L48 80L56 60L52 58L48 64L44 58Z" />
        <path className={colors.hat} d="M40 60L33 66L44 82L48 80ZM56 60L63 66L52 82L48 80Z" />
        <path className={colors.accent} d="M42 62L48 65L54 62V70L48 67L42 70Z" />
        <circle className={styles.gold} cx="48" cy="85" r="2" />
        <circle className={styles.gold} cx="48" cy="92" r="2" />
      </>
    ),
    robe: (
      <>
        <path className={colors.hat} d="M38 58L48 96L58 58L54 57L48 70L42 57Z" />
        <path
          className={styles.gold}
          d="M28 76l1.5 3 3 .5-2.2 2 .5 3-2.8-1.5-2.8 1.5.5-3-2.2-2 3-.5ZM68 82l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4Z"
        />
      </>
    ),
    apron: (
      <>
        <path className={styles.leather} d="M35 74H61L65 96H31Z" />
        <path className={styles.strap} d="M36 75L32 63M60 75L64 63" />
        <circle className={styles.gold} cx="37" cy="77" r="1.6" />
        <circle className={styles.gold} cx="59" cy="77" r="1.6" />
      </>
    ),
    uniform: (
      <>
        <path className={colors.hat} d="M40 59L48 72L56 59L53 57L48 63L43 57Z" />
        <path
          className={styles.gold}
          d="M17 72Q24 62 34 64L31 71Q24 69 19 76ZM79 72Q72 62 62 64L65 71Q72 69 77 76Z"
        />
        <circle className={styles.gold} cx="43" cy="80" r="2" />
        <circle className={styles.gold} cx="53" cy="80" r="2" />
        <circle className={styles.gold} cx="43" cy="90" r="2" />
        <circle className={styles.gold} cx="53" cy="90" r="2" />
      </>
    ),
    smock: (
      <>
        <path className={styles.white} d="M37 59Q48 70 59 59L57 57Q48 66 39 57Z" />
        <path className={colors.hat} d="M42 64L54 64L58 78L50 72L46 80Z" />
        <circle className={colors.accent} cx="30" cy="82" r="3" />
        <circle className={colors.hat} cx="36" cy="90" r="2" />
      </>
    ),
    gown: (
      <>
        <path className={styles.white} d="M33 63Q48 84 63 63L58 60Q48 70 38 60Z" />
        <path className={styles.pearl} d="M40 60Q48 74 56 60" />
      </>
    ),
    tunic: (
      <>
        <path className={colors.hat} d="M36 60L48 74L60 60L55 57L48 65L41 57Z" />
        <path className={styles.strap} d="M64 63L34 96" />
      </>
    ),
    academic: (
      <>
        <path className={styles.white} d="M42 60L46 76L49 62ZM54 60L50 76L47 62Z" />
        <path className={colors.hat} d="M35 61L31 96H39L43 63ZM61 61L65 96H57L53 63Z" />
      </>
    ),
    armor: (
      <>
        <path
          className={styles.steel}
          d="M16 80C16 62 30 60 40 62L38 74ZM80 80C80 62 66 60 56 62L58 74Z"
        />
        <path className={styles.steel} d="M38 58Q48 68 58 58L60 64Q48 76 36 64Z" />
        <path className={styles.shine} d="M20 72Q24 64 34 64L33 67Q25 68 22 75Z" />
        <path className={colors.hat} d="M42 74H54V96H42Z" />
      </>
    ),
  };
  return shapes[outfit];
}

/**
 * 手元の持ち物
 * @param prop - 種類
 * @param colors - 条件の色
 * @returns 図形
 */
function propShape(prop: PatronLook['prop'], colors: PatronColors): ReactNode {
  const shapes: Record<PatronLook['prop'], ReactNode> = {
    scepter: (
      <>
        <path className={styles.gold} d="M80 46h4v50h-4ZM76 46h12v4H76Z" />
        <circle className={colors.hat} cx="82" cy="40" r="6" />
        <circle className={styles.glint} cx="80" cy="38" r="1.8" />
      </>
    ),
    coin: (
      <>
        <circle className={styles.gold} cx="79" cy="82" r="9" />
        <circle className={styles.line} cx="79" cy="82" r="5.5" />
        <circle className={styles.gold} cx="71" cy="89" r="6" />
      </>
    ),
    staff: (
      <>
        <path className={styles.wood} d="M81 34h4v62h-4Z" />
        <circle className={colors.hat} cx="83" cy="30" r="7" />
        <circle className={styles.glint} cx="80.5" cy="27.5" r="2" />
        <path className={styles.gold} d="M76 34q7 9 14 0l-3-1q-4 5-8 0Z" />
      </>
    ),
    hammer: (
      <>
        <path className={styles.wood} d="M78 60l5 1-7 35h-5Z" />
        <path className={styles.steel} d="M68 50l24 5-3 12-24-5Z" />
      </>
    ),
    spyglass: (
      <>
        <path className={styles.gold} d="M66 90L82 70l8 6-16 20Z" />
        <path className={styles.leather} d="M72 82.5l6-7.5 8 6-6 7.5Z" />
      </>
    ),
    brush: (
      <>
        <path className={styles.wood} d="M80 58h3l-4 38h-4Z" />
        <path className={styles.steel} d="M79.5 52h5l-.8 8h-4.6Z" />
        <path className={colors.hat} d="M79.5 52Q78 44 84 40Q87 46 84.5 52Z" />
      </>
    ),
    fan: (
      <>
        <path className={colors.accent} d="M76 92L60 74Q74 60 92 72Z" />
        <path className={styles.line} d="M76 92L66 70M76 92L75 66M76 92L85 68" />
      </>
    ),
    lute: (
      <>
        <path className={styles.wood} d="M82 58l5 3-14 22-5-3ZM80 54l10 6-3 4-10-6Z" />
        <ellipse
          className={styles.wood}
          cx="66"
          cy="87"
          rx="11"
          ry="13"
          transform="rotate(35 66 87)"
        />
        <circle className={styles.ink} cx="68" cy="84" r="3" />
        <path className={styles.line} d="M83 60L62 93" />
      </>
    ),
    book: (
      <>
        <path className={colors.hat} d="M64 74h24v22H64Z" />
        <path className={styles.white} d="M68 74h20v4H68Z" />
        <path className={styles.gold} d="M72 83h12v3H72Z" />
      </>
    ),
    sword: (
      <>
        <path className={styles.steel} d="M80 16l4 6v52h-8V22Z" />
        <path className={styles.gold} d="M70 72h20v5H70ZM77 77h6v12h-6Z" />
        <circle className={colors.hat} cx="80" cy="91" r="4" />
      </>
    ),
  };
  return shapes[prop];
}

/**
 * 胴・衣装・持ち物・宝石のブローチ
 * @param props - 見た目と条件の色
 * @returns SVG の図形
 */
export default function PatronCostume({
  look,
  colors,
}: {
  look: PatronLook;
  colors: PatronColors;
}) {
  return (
    <g>
      <path className={colors.body} d="M10 96C11 70 24 62 42 58Q48 68 54 58C72 62 85 70 86 96Z" />
      <path className={styles.shade} d="M62 61C78 67 85 76 86 96H68Q72 76 62 61Z" />
      <path className={styles.shine} d="M16 84C19 72 27 66 36 63C27 72 23 80 22 92Z" />
      {outfitShape(look.outfit, colors)}
      {propShape(look.prop, colors)}
      {/* 条件の色の宝石のブローチ */}
      <circle className={styles.gold} cx="35" cy="76" r="5" />
      <path className={colors.accent} d="M35 72.5L38.5 76L35 79.5L31.5 76Z" />
      <circle className={styles.glint} cx="34" cy="74.8" r="0.9" />
    </g>
  );
}
