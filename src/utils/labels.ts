import type { BotKind } from '@/bots';
import type { TokenType } from '@/types/game';
import { HUMAN_SEAT } from '@/types/ui';

/** 宝石・虹石の名前 */
export const GEM_NAMES: Readonly<Record<TokenType, string>> = {
  ruby: '紅玉',
  sapphire: '蒼玉',
  emerald: '翠玉',
  topaz: '黄玉',
  amethyst: '紫水晶',
  rainbow: '虹石',
};

/** 宝石・虹石の色の名前 */
export const GEM_COLOR_NAMES: Readonly<Record<TokenType, string>> = {
  ruby: '赤',
  sapphire: '青',
  emerald: '緑',
  topaz: '黄',
  amethyst: '紫',
  rainbow: '虹',
};

/** CPU の強さの表示名 */
export const BOT_KIND_LABELS: Readonly<Record<BotKind, string>> = {
  random: 'Random',
  heuristic: 'Heuristic',
};

/**
 * 図形の中に添える1文字。色だけに頼らず区別できるようにする
 * @param type - 宝石・虹石の種類
 * @returns 名前の頭文字
 */
export function gemInitial(type: TokenType): string {
  return GEM_NAMES[type].slice(0, 1);
}

/**
 * 席の番号を表示名にする
 * @param seat - 席の番号
 * @returns 表示名
 */
export function playerName(seat: number): string {
  return seat === HUMAN_SEAT ? 'あなた' : `CPU${seat}`;
}

/**
 * 先手から順に並べた席の番号を返す
 * @param firstPlayer - 先手の席の番号
 * @param playerCount - 対局の人数
 * @returns 手番の順の席の番号
 */
export function turnOrder(firstPlayer: number, playerCount: number): number[] {
  return Array.from({ length: playerCount }, (_, i) => (firstPlayer + i) % playerCount);
}
