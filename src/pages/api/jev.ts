// jev への中継。受け取るのは見える状態と好みだけで、候補・事実・質問文はここで組み立てる
import type { NextApiRequest, NextApiResponse } from 'next';
import { jevCandidates } from '@/bots/jevCandidates';
import { writeJevLog } from '@/server/jev/log';
import { buildQuestions, buildState } from '@/server/jev/prompt';
import { apiKey, askJev } from '@/server/jev/upstream';
import { parseRequest } from '@/server/jev/validate';

/** 本文の上限（バイト）。見える状態は記録を除けば十数KBに収まる（出典なし） */
export const MAX_BODY_BYTES = 32 * 1024;

/**
 * 本文の大きさを自分で数えるので、Next.js の読み取りは使わず、req を Stream として読む。
 * Pages Router の API Routes の Custom config（bodyParser: false）。
 * https://nextjs.org/docs/pages/building-your-application/routing/api-routes
 * （使用中の 16.5.3 に同梱の node_modules/next/dist/docs の同じページで、2027-01-02 に確認）
 */
export const config = { api: { bodyParser: false } };

/**
 * 本文を上限まで読む
 * @param req - リクエスト
 * @returns 本文。上限を超えたら null
 */
async function readBody(req: NextApiRequest): Promise<string | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  // 超えた分は捨てて、最後まで読み切る（途中で切ると応答を返せない）
  for await (const chunk of req) {
    const buffer = Buffer.from(chunk as Buffer | string);
    size += buffer.length;
    // 上限を超えたら、それ以上は持たない
    if (size <= MAX_BODY_BYTES) {
      chunks.push(buffer);
    }
  }
  return size > MAX_BODY_BYTES ? null : Buffer.concat(chunks).toString('utf8');
}

/**
 * POST /api/jev
 * @param req - 本文は { view, preference }
 * @param res - 成功したら { phase, fits }、失敗したら { error }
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
  const text = await readBody(req);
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
  const request = parseRequest(body);
  // 形・範囲・ID が不正
  if (!request) {
    res.status(400).json({ error: 'invalid-request' });
    return;
  }
  const candidates = jevCandidates(request.view);
  // 評価する札が無ければ聞くことがない
  if (candidates.length === 0) {
    res.status(400).json({ error: 'invalid-request' });
    return;
  }
  const key = apiKey();
  // キーが無ければ、何も送らない
  if (key === null) {
    res.status(503).json({ error: 'no-key' });
    return;
  }

  const { questions, fitIds } = buildQuestions(request.view, candidates, request.preference);
  const started = Date.now();
  const result = await askJev(key, buildState(request.view), questions, fitIds);
  await writeJevLog({
    model: result.model,
    questions: Object.keys(questions).length,
    elapsedMs: Date.now() - started,
    usage: result.usage,
    result: result.outcome,
  });
  // 上流の状態やエラーの内容は、そのまま返さない
  if (!result.judgment) {
    res.status(result.outcome === 'timeout' ? 504 : 502).json({ error: 'upstream' });
    return;
  }
  res.status(200).json(result.judgment);
}
