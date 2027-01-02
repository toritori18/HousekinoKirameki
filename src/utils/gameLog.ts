// ブラウザから自分のサーバー（/api/game-log）に、対局の記録を送る
import type { GameLogRequest } from '@/types/gameLog';

/**
 * 対局の記録を保存する。画面を離れても送信は中断しない
 * @param request - 対局の記録
 * @param fetcher - テストで差し替える
 * @returns 保存したファイルの名前（logs/ からの相対パスを含む）。保存できなければ null
 */
export async function saveGameLog(
  request: GameLogRequest,
  fetcher: typeof fetch = fetch
): Promise<string | null> {
  try {
    const response = await fetcher('/api/game-log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    // 失敗の応答は、本文を読まずに失敗にする
    if (!response.ok) {
      return null;
    }
    const { file } = (await response.json()) as { file?: unknown };
    return typeof file === 'string' ? file : null;
  } catch {
    // 通信の失敗・JSON でない応答
    return null;
  }
}

/**
 * 保存の結果を知らせる文にする
 * @param file - 保存したファイルの名前。保存できなければ null
 * @returns 知らせる文
 */
export function gameLogNotice(file: string | null): string {
  return file === null
    ? '対局の記録を保存できませんでした。'
    : `対局の記録を ${file} に保存しました。`;
}
