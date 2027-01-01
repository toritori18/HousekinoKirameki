// jev を選べるかを返す。キーの有無の真偽値だけで、値や接続先は返さない
import type { NextApiRequest, NextApiResponse } from 'next';
import { apiKey } from '@/server/jev/upstream';

/**
 * GET /api/jev-status
 * @param req - リクエスト
 * @param res - { available: boolean }
 */
export default function handler(req: NextApiRequest, res: NextApiResponse): void {
  // GET 以外は受け付けない
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'method-not-allowed' });
    return;
  }
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ available: apiKey() !== null });
}
