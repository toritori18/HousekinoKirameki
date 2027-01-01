import { jevPreferenceOf, type JevPreference } from '@/bots/jevTypes';
import type { TokenType } from '@/types/game';
import { HUMAN_SEAT, type CpuKind } from '@/types/ui';

/** 宝石・虹石の名前 */
export const GEM_NAMES: Readonly<Record<TokenType, string>> = {
  ruby: '紅玉',
  sapphire: '蒼玉',
  emerald: '翠玉',
  amethyst: '紫玉',
  jet: '黒玉',
  rainbow: '虹石',
};

/** 宝石・虹石の色の名前 */
export const GEM_COLOR_NAMES: Readonly<Record<TokenType, string>> = {
  ruby: '赤',
  sapphire: '青',
  emerald: '緑',
  amethyst: '紫',
  jet: '黒',
  rainbow: '虹',
};

/** CPU の強さの表示名 */
export const BOT_KIND_LABELS: Readonly<Record<CpuKind, string>> = {
  random: '弱い',
  heuristic: '強い',
  jev: 'jev',
};

/** jev の CPU の好みの表示名 */
export const JEV_PREFERENCE_LABELS: Readonly<Record<JevPreference, string>> = {
  points: '点数重視',
  patron: 'パトロン重視',
  disrupt: '妨害重視',
};

/** CPU の強さの説明 */
export const BOT_KIND_DESCRIPTIONS: Readonly<Record<CpuKind, string>> = {
  random: '打てる手の中から、でたらめに1つ選びます。',
  heuristic:
    '決まった手順で考えます。勝てるカードがあれば買い、相手が勝ちそうならそのカードを予約して邪魔し、点数とパトロンにつながるカードをねらいます。',
  jev: '判断専用の AI「jev」に、今は点を取る局面か、どのカードがよいかを聞いて考えます。勝てる購入や邪魔などは「強い」と同じです。席ごとに好みが違います（CPU1 は点数重視、CPU2 はパトロン重視、CPU3 は妨害重視）。対局の状態を外部のサービスに送るので、ネットワーク接続が必要です。「強い」より強いとは、まだ確かめられていません。',
};

/**
 * CPU の種類の表示名。jev は席で決まる好みも付ける
 * @param kind - CPU の種類
 * @param seat - CPU の席の番号
 * @returns 表示名
 */
export function cpuKindLabel(kind: CpuKind, seat: number): string {
  return kind === 'jev'
    ? `${BOT_KIND_LABELS.jev}・${JEV_PREFERENCE_LABELS[jevPreferenceOf(seat)]}`
    : BOT_KIND_LABELS[kind];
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
