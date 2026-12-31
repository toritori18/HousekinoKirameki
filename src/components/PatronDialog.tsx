import type { Patron } from '@/types/game';
import { describeRequirement } from '@/utils/logText';
import styles from '@/components/PatronDialog.module.css';

/** PatronDialog の引数 */
interface PatronDialogProps {
  /** 選べるパトロン */
  patrons: readonly Patron[];
  onChoose: (patronId: string) => void;
}

/**
 * 条件を満たしたパトロンから1枚を選ぶ
 * @param props - 候補と、選ぶ処理
 * @returns 要素
 */
export default function PatronDialog({ patrons, onChoose }: PatronDialogProps) {
  return (
    <div className={styles.overlay}>
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="patron-title">
        <h2 id="patron-title">パトロンを1枚選んでください</h2>
        <div className={styles.choices}>
          {patrons.map((patron) => (
            <button
              key={patron.id}
              type="button"
              className={styles.choice}
              onClick={() => onChoose(patron.id)}
            >
              <strong>{patron.points}点</strong>
              <span>{describeRequirement(patron)}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
