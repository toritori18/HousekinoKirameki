// jev の System One API を呼ぶ（サーバー専用）。公式 SDK は使わず fetch で直接呼ぶ。
// API の仕様: https://docs.typesafe.ai/api 、OpenRouter 経由: https://openrouter.ai/docs/guides/community/typesafe-sdk.md
// キー・接続先・上流のエラー本文は、戻り値にもログにも含めない
import { JEV_UPSTREAM_TIMEOUT_MS } from '@/bots/jevConstants';
import { JEV_FIT_MAX, type JevJudgment } from '@/bots/jevTypes';
import type { JevQuestion } from '@/server/jev/prompt';

const DEFAULT_BASE_URL = 'https://api.typesafe.ai';

/**
 * 版を固定したモデル ID。しきい値は版ごとに測り直す。いずれも 2027-01-02 に確認した。
 * 本家: https://docs.typesafe.ai/models.md の Current models と Pinning a model version に jev-1.16.0 がある
 * （別名 jev-latest は 1.14.0、jev-preview は 1.16.0 を指す。別名は指し先が変わるので使わない）。
 * OpenRouter: https://openrouter.ai/api/v1/models/typesafe/jev-1.16/endpoints の model_id が typesafe/jev-1.16。
 * typesafe/ の付いた ID はそのまま使われる（https://openrouter.ai/docs/guides/community/typesafe-sdk.md の Model IDs）
 */
const TYPESAFE_MODEL = 'jev-1.16.0';
const OPENROUTER_MODEL = 'typesafe/jev-1.16';

/** 呼び出しの結果の種別 */
export type UpstreamOutcome = 'ok' | 'timeout' | 'network' | 'invalid-response' | `http-${number}`;

/** 使用量。費用を返すのは OpenRouter だけ */
export interface Usage {
  input_tokens?: number;
  output_tokens?: number;
  cost?: number;
}

/** 呼び出しの結果 */
export interface UpstreamResult {
  outcome: UpstreamOutcome;
  /** outcome が ok のときだけ */
  judgment: JevJudgment | null;
  /** 応答したモデル。応答に無ければ、指定したモデル */
  model: string;
  usage: Usage | null;
}

/**
 * @returns API キー。設定されていなければ null
 */
export function apiKey(): string | null {
  return process.env.TYPESAFE_API_KEY?.trim() || null;
}

/**
 * 接続先の URL とモデル ID を決める（.claude/jev/lib/jev-client.ps1 と同じ決め方）
 * @returns URL とモデル ID
 */
function endpoint(): { url: string; model: string } {
  const base = (process.env.TYPESAFE_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, '');
  const host = URL.canParse(base) ? new URL(base).hostname : '';
  const openRouter = host === 'openrouter.ai' || host.endsWith('.openrouter.ai');
  return { url: `${base}/v1/systemone`, model: openRouter ? OPENROUTER_MODEL : TYPESAFE_MODEL };
}

/**
 * @param value - 調べる値
 * @returns オブジェクトならそのまま、違えば空のオブジェクト
 */
function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

/**
 * @param value - 調べる値
 * @param max - 上限
 * @returns 0 以上 max 以下の数ならその値、違えば null
 */
function numberIn(value: unknown, max: number): number | null {
  return typeof value === 'number' && value >= 0 && value <= max ? value : null;
}

/**
 * 回答を検査して評価値にする
 * @param answers - 応答の answers
 * @param fitIds - fit の質問名ごとのカード ID
 * @returns 評価値。1つでも欠けたり範囲外だったりすれば null
 */
function parseAnswers(answers: unknown, fitIds: Record<string, string>): JevJudgment | null {
  const source = record(answers);
  const phase = numberIn(record(source.phase).noul, 1);
  const fits = Object.entries(fitIds).map(
    ([name, id]) => [id, numberIn(record(source[name]).score, JEV_FIT_MAX)] as const
  );
  // 一部だけの回答は使わない
  if (phase === null || !fits.every((entry): entry is [string, number] => entry[1] !== null)) {
    return null;
  }
  return { phase, fits: Object.fromEntries(fits) };
}

/**
 * 使用量の数値だけを取り出す
 * @param value - 応答の usage
 * @returns 使用量。無ければ null
 */
function parseUsage(value: unknown): Usage | null {
  const source = record(value);
  const entries = (['input_tokens', 'output_tokens', 'cost'] as const).flatMap((key) => {
    const amount = numberIn(source[key], Number.MAX_SAFE_INTEGER);
    return amount === null ? [] : [[key, amount] as const];
  });
  return entries.length > 0 ? Object.fromEntries(entries) : null;
}

/**
 * jev に1回だけ聞く（再試行しない）
 * @param key - API キー
 * @param state - 盤面の文章
 * @param questions - 質問
 * @param fitIds - fit の質問名ごとのカード ID
 * @returns 結果。例外は投げない
 */
export async function askJev(
  key: string,
  state: string,
  questions: Record<string, JevQuestion>,
  fitIds: Record<string, string>
): Promise<UpstreamResult> {
  const { url, model } = endpoint();
  const failed = (outcome: UpstreamOutcome): UpstreamResult => ({
    outcome,
    judgment: null,
    model,
    usage: null,
  });
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, state, questions }),
      // 認証の情報を、別の場所へ持って行かない
      redirect: 'error',
      signal: AbortSignal.timeout(JEV_UPSTREAM_TIMEOUT_MS),
    });
    // エラーの本文は読まない
    if (!response.ok) {
      return failed(`http-${response.status}`);
    }
    const body = record(await response.json());
    const judgment = parseAnswers(body.answers, fitIds);
    // 記録に残すので、モデル ID の形をしたものだけを使う
    const answered = typeof body.model === 'string' && /^[\w./~-]{1,80}$/.test(body.model);
    return {
      outcome: judgment ? 'ok' : 'invalid-response',
      judgment,
      model: answered ? (body.model as string) : model,
      usage: parseUsage(body.usage),
    };
  } catch (error) {
    const name = record(error).name;
    // 例外の文章には接続先が含まれうるので、種別だけにする
    if (name === 'TimeoutError') {
      return failed('timeout');
    }
    return failed(name === 'SyntaxError' ? 'invalid-response' : 'network');
  }
}
