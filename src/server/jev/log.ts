// jev の呼び出しの記録（サーバー専用）。盤面・質問・キー・接続先は書かない
import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import type { UpstreamOutcome, Usage } from '@/server/jev/upstream';

/** 1回の呼び出しの記録 */
export interface JevLogEntry {
  model: string;
  /** 質問の数 */
  questions: number;
  elapsedMs: number;
  usage: Usage | null;
  result: UpstreamOutcome;
}

/**
 * logs/jev-bot/YYYY-MM-DD.jsonl に1行足す。日付と日時は UTC。書けなくても例外にしない
 * @param entry - 記録
 */
export async function writeJevLog(entry: JevLogEntry): Promise<void> {
  try {
    const time = new Date().toISOString();
    const directory = path.join(process.cwd(), 'logs', 'jev-bot');
    await mkdir(directory, { recursive: true });
    const line = JSON.stringify({ time, ...entry, cost: entry.usage?.cost ?? null });
    await appendFile(path.join(directory, `${time.slice(0, 10)}.jsonl`), `${line}\n`, 'utf8');
  } catch {
    // 記録の失敗で応答を止めない
  }
}
