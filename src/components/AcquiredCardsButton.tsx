import styles from '@/components/AcquiredCardsButton.module.css';

/** AcquiredCardsButton の引数 */
interface AcquiredCardsButtonProps {
  /** 誰のカードか */
  owner: string;
  count: number;
  /** 押されたボタンを渡す（窓を閉じたときにフォーカスを戻すため） */
  onOpen: (opener: HTMLButtonElement) => void;
}

/**
 * 取得カードの窓を開くボタン。0枚のときは押せない
 * @param props - 持ち主・枚数・開く処理
 * @returns 要素
 */
export default function AcquiredCardsButton({ owner, count, onOpen }: AcquiredCardsButtonProps) {
  return (
    <button
      type="button"
      className={styles.button}
      // 画面には持ち主の欄の中に出るので省き、読み上げでは区別できるようにする
      aria-label={`${owner}の取得カード ${count}枚`}
      disabled={count === 0}
      onClick={(event) => onOpen(event.currentTarget)}
    >
      取得カード {count}枚
    </button>
  );
}
