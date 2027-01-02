// API Routes の本文を、上限まで読む（サーバー専用）
import type { NextApiRequest } from 'next';

/**
 * 本文を上限まで読む
 * @param req - リクエスト（Next.js の読み取り bodyParser を止めておくこと）
 * @param maxBytes - 本文の上限（バイト）
 * @returns 本文。上限を超えたら null
 */
export async function readBody(req: NextApiRequest, maxBytes: number): Promise<string | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  // 超えた分は捨てて、最後まで読み切る（途中で切ると応答を返せない）
  for await (const chunk of req) {
    const buffer = Buffer.from(chunk as Buffer | string);
    size += buffer.length;
    // 上限を超えたら、それ以上は持たない
    if (size <= maxBytes) {
      chunks.push(buffer);
    }
  }
  return size > maxBytes ? null : Buffer.concat(chunks).toString('utf8');
}
