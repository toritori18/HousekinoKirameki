import type { ReactNode } from 'react';
import type { PatronLook } from '@/data/patronPortraits';
import styles from '@/components/PatronPortrait.module.css';

/** 髪型1つ分の図形 */
interface Hair {
  /** 顔の後ろに描く部分 */
  back: string;
  /** 顔の上に描く部分 */
  front: string;
  /** 毛束を表す線 */
  strands: string;
}

/** 髪型ごとの図形 */
const HAIR: Readonly<Record<PatronLook['hair'], Hair>> = {
  wavy: {
    back: 'M30 32C28 10 68 10 66 32C70 40 64 46 71 54C73 62 66 68 58 66H38C30 68 23 62 25 54C32 46 26 40 30 32Z',
    front: 'M32 36C30 14 66 14 64 36C61 27 54 24 50 20C47 26 39 27 35 29Q33 32 32 36Z',
    strands: 'M29 40Q33 48 28 56M67 40Q63 48 68 56M36 24Q42 22 47 19M54 22Q60 25 62 30',
  },
  swept: {
    back: 'M32 36C30 14 66 14 64 36L62 40H34Z',
    front: 'M33 34C31 16 62 13 64 32C58 22 48 26 40 24Q35 26 33 34Z',
    strands: 'M37 22Q48 18 58 23M36 26Q46 23 54 24',
  },
  flowing: {
    back: 'M31 30C29 10 67 10 65 30C68 46 74 56 70 66Q62 64 60 56H36Q34 64 26 66C22 56 28 46 31 30Z',
    front: 'M33 36C31 18 65 18 63 36C59 24 52 24 48 22C44 24 37 24 33 36Z',
    strands: 'M30 42Q32 52 28 62M66 42Q64 52 68 62',
  },
  bald: {
    back: '',
    front: '',
    strands: '',
  },
  ponytail: {
    back: 'M31 34C29 10 67 10 65 34C76 36 80 50 72 62C72 52 66 48 62 46H34Z',
    front: 'M32 37C30 15 66 15 64 37C60 26 56 24 52 22C46 28 38 27 34 30Z',
    strands: 'M68 40Q74 46 73 54M38 25Q45 24 50 21',
  },
  bob: {
    back: 'M29 34C27 8 69 8 67 34L69 54Q62 58 56 52H40Q34 58 27 54Z',
    front: 'M32 38C28 14 68 14 64 38L60 28Q48 32 36 28Z',
    strands: 'M31 38L30 50M65 38L66 50M42 21L40 29M52 21L54 29',
  },
  bun: {
    back: 'M31 34C29 14 67 14 65 34L62 44H34ZM40 17C36 2 60 2 56 17Z',
    front: 'M33 34C32 16 64 16 63 34C58 22 52 22 48 20C44 22 38 22 33 34Z',
    strands: 'M43 11Q48 7 53 11M37 24Q42 20 48 20Q54 20 59 24',
  },
  medium: {
    back: 'M30 34C28 10 68 10 66 34L68 50L60 48H36L28 50Z',
    front: 'M32 38C28 14 68 12 64 38C62 28 58 26 57 24C50 30 40 28 36 27Q34 32 32 38Z',
    strands: 'M30 40L31 46M66 40L65 46M40 24Q48 26 55 21',
  },
  curly: {
    back: 'M30 24a9 9 0 0 1 9-11a10 10 0 0 1 18 0a9 9 0 0 1 9 11a9 9 0 0 1 3 14a9 9 0 0 1-5 14H32a9 9 0 0 1-5-14a9 9 0 0 1 3-14Z',
    front:
      'M33 34C31 26 36 22 39 23C41 19 46 19 48 22C51 19 56 20 57 23C61 22 65 27 63 34C60 27 54 28 48 27C42 28 36 27 33 34Z',
    strands: 'M30 34q4 2 1 6M65 34q-4 2-1 6M32 46q4 0 4 4M64 46q-4 0-4 4',
  },
  short: {
    back: 'M32 36C30 14 66 14 64 36L61 40H35Z',
    front: 'M33 34C31 16 65 16 63 34L59 27L54 29L50 25L44 29L39 26Z',
    strands: 'M40 21L42 25M49 19L50 23M57 22L55 26',
  },
};

/** ひげの図形（ひげが無ければ空） */
const BEARDS: Readonly<Record<PatronLook['beard'], string>> = {
  none: '',
  mustache: 'M48 46C44 44 40 47 37 50C42 51 46 50 48 48C50 50 54 51 59 50C56 47 52 44 48 46Z',
  full: 'M33 38C35 46 40 47 43 46Q48 43 53 46C56 47 61 46 63 38C66 54 58 64 48 64S30 54 33 38ZM43 49Q48 53 53 49Q48 47 43 49Z',
  long: 'M33 38C36 47 42 47 48 45C54 47 60 47 63 38C66 56 58 66 55 72L51 68L48 80L45 68L41 72C38 66 30 56 33 38Z',
};

/**
 * 首・顔・髪・ひげ・眼鏡
 * @param props - 見た目
 * @returns SVG の図形
 */
export default function PatronHead({ look }: { look: PatronLook }): ReactNode {
  const hair = HAIR[look.hair];
  const hairClass = styles[look.hairColor];
  const skinClass = styles[look.skin];

  return (
    <g>
      <path className={hairClass} d={hair.back} />
      <path className={skinClass} d="M42 46V61Q48 68 54 61V46Z" />
      <path className={styles.shade} d="M42 50Q48 60 54 50V58Q48 63 42 57Z" />
      <ellipse className={skinClass} cx="33" cy="38" rx="3" ry="4.5" />
      <ellipse className={skinClass} cx="63" cy="38" rx="3" ry="4.5" />
      <path
        className={skinClass}
        d="M33 33C33 22 40 18 48 18S63 22 63 33C63 41 61 47 57 51Q52 57 48 57T39 51C35 47 33 41 33 33Z"
      />
      {/* 光は左上から当てる */}
      <path className={styles.shade} d="M58 23C65 31 64 46 55 53Q52 56 49 57C57 48 61 38 58 23Z" />
      <ellipse className={styles.shine} cx="41" cy="27" rx="5" ry="3" />
      <ellipse className={styles.cheek} cx="39" cy="44" rx="3.5" ry="2" />
      <ellipse className={styles.cheek} cx="57" cy="44" rx="3.5" ry="2" />

      <path className={styles.eyeWhite} d="M38 37Q42 33.5 45.5 37Q42 39.5 38 37Z" />
      <path className={styles.eyeWhite} d="M50.5 37Q54 33.5 58 37Q54 39.5 50.5 37Z" />
      <circle className={styles.iris} cx="42" cy="36.8" r="1.8" />
      <circle className={styles.iris} cx="54" cy="36.8" r="1.8" />
      <circle className={styles.glint} cx="41.4" cy="36.2" r="0.6" />
      <circle className={styles.glint} cx="53.4" cy="36.2" r="0.6" />
      <path className={styles.lid} d="M37.5 36.8Q42 32.8 46 36.8M50 36.8Q54 32.8 58.5 36.8" />
      {look.lashes && <path className={styles.lid} d="M37.5 36.8L36 35M58.5 36.8L60 35" />}
      <path className={styles.brow} d="M37 32.5Q41.5 29.5 46 32M50 32Q54.5 29.5 59 32.5" />
      <path className={styles.line} d="M48.5 36Q48 40 46.5 43.5Q48.5 45 51 43.5" />
      {look.lashes ? (
        <path className={styles.lip} d="M43 49Q46 47 48 48.5Q50 47 53 49Q48 54 43 49Z" />
      ) : (
        <path className={styles.line} d="M43.5 49.5Q48 52 52.5 49.5" />
      )}
      {/* 年配の人にはしわを足す */}
      {look.age === 'old' && (
        <path
          className={styles.wrinkle}
          d="M42 25Q48 23 54 25M43 28Q48 27 53 28M39 40Q42 42 45 40.5M51 40.5Q54 42 57 40M43 45L40.5 50M53 45L55.5 50"
        />
      )}

      <path className={hairClass} d={hair.front} />
      {/* 髪が無い人は、頭の照りを足す */}
      {look.hair === 'bald' && <ellipse className={styles.shine} cx="44" cy="23" rx="6" ry="3" />}
      <path className={styles.strand} d={hair.strands} />
      <path className={hairClass} d={BEARDS[look.beard]} />

      {look.eyewear === 'glasses' && (
        <path
          className={styles.frame}
          d="M36.5 37a5.5 5 0 1 0 11 0a5.5 5 0 1 0-11 0M48.5 37a5.5 5 0 1 0 11 0a5.5 5 0 1 0-11 0M47.5 36.5h1M36.5 36l-3-1M59.5 36l3-1"
        />
      )}
      {look.eyewear === 'monocle' && (
        <path
          className={styles.frame}
          d="M48.5 37a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0-11 0M58 41Q64 50 60 62"
        />
      )}
    </g>
  );
}
