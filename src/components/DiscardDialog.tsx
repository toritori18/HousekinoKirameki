import GemToken from '@/components/GemToken';
import { MAX_TOKENS, TOKEN_TYPES, countTokens } from '@/engine';
import type { TokenCounts, TokenType } from '@/types/game';
import { GEM_NAMES } from '@/utils/labels';
import styles from '@/components/DiscardDialog.module.css';

/** DiscardDialog の引数 */
interface DiscardDialogProps {
  tokens: TokenCounts;
  onDiscard: (token: TokenType) => void;
  /** 指定すると、宝石を取る前に戻るボタンを出す */
  onUndo?: () => void;
}

/**
 * 上限を超えたトークンを1個ずつ戻す
 * @param props - 持っているトークンと、戻す処理
 * @returns 要素
 */
export default function DiscardDialog({ tokens, onDiscard, onUndo }: DiscardDialogProps) {
  const total = countTokens(tokens);

  return (
    <div className={styles.overlay}>
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="discard-title"
      >
        <h2 id="discard-title">トークンを戻してください</h2>
        <p>
          持てるのは{MAX_TOKENS}個までです（あと{total - MAX_TOKENS}個）。
        </p>
        <div className={styles.choices}>
          {TOKEN_TYPES.filter((token) => tokens[token] > 0).map((token) => (
            <button
              key={token}
              type="button"
              className={styles.choice}
              onClick={() => onDiscard(token)}
            >
              <GemToken type={token} count={tokens[token]} />
              <span>{GEM_NAMES[token]}を戻す</span>
            </button>
          ))}
        </div>
        {onUndo && (
          <div className={styles.undo}>
            <button type="button" onClick={onUndo}>
              取る前に戻る
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
