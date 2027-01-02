// 終わった対局の記録を logs/games/ に保存する。受け取った手は再現して検証する
import type { NextApiRequest, NextApiResponse } from 'next';
import { parseGameLog, writeGameLog } from '@/server/gameLog';
import { readBody } from '@/server/readBody';

/** 本文の上限（バイト）。手の数の上限まで送っても収まる大きさ（出典なし） */
export const MAX_BODY_BYTES = 256 * 1024;

/** 本文の大きさを自分で数えるので、Next.js の読み取りは使わない（jev.ts と同じ） */
export const config = { api: { bodyParser: false } };

/**
 * POST /api/game-log
 * @param req - 本文は { seed, botKinds, startedAt, moves }
 * @param res - 成功したら { file }、失敗したら { error }
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  // POST 以外は受け付けない
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'method-not-allowed' });
    return;
  }
  // 別のサイトのページから、確認（preflight）なしで送れる形式は受け付けない
  if (!req.headers['content-type']?.startsWith('application/json')) {
    res.status(415).json({ error: 'unsupported-media-type' });
    return;
  }
  const text = await readBody(req, MAX_BODY_BYTES);
  // 大きすぎる本文
  if (text === null) {
    res.status(413).json({ error: 'too-large' });
    return;
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    res.status(400).json({ error: 'invalid-request' });
    return;
  }
  const record = parseGameLog(body);
  // 形が不正か、再現できない対局
  if (!record) {
    res.status(400).json({ error: 'invalid-request' });
    return;
  }
  try {
    res.status(200).json({ file: await writeGameLog(record) });
  } catch (error) {
    console.error('対局の記録を書けませんでした', error);
    res.status(500).json({ error: 'write-failed' });
  }
}
