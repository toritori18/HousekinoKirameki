import { useEffect, useState } from 'react';
import type { CpuKind } from '@/types/ui';
import { DEFAULT_BOT_KINDS, effectiveBotKinds } from '@/utils/cpuKinds';
import { BOT_KIND_DESCRIPTIONS, BOT_KIND_LABELS, playerName } from '@/utils/labels';
import styles from '@/components/StartScreen.module.css';

/** StartScreen の引数 */
interface StartScreenProps {
  onStart: (botKinds: readonly CpuKind[]) => void;
}

/**
 * 選んだ値が CPU の強さの名前かを調べる
 * @param value - 調べる値
 * @returns 強さの名前なら true
 */
function isCpuKind(value: string): value is CpuKind {
  return Object.hasOwn(BOT_KIND_LABELS, value);
}

/** jev を選べるか。checking はサーバーに確認している間 */
type JevStatus = 'checking' | 'available' | 'no-key' | 'unknown';

/** jev を選べない理由 */
const JEV_UNAVAILABLE_REASONS: Readonly<Record<Exclude<JevStatus, 'available'>, string>> = {
  checking: 'jev が使えるかを確認しています。',
  'no-key': 'サーバーに API キーが設定されていないため、jev は選べません。',
  unknown: 'jev が使えるかを確認できないため、jev は選べません。',
};

/**
 * サーバーに、API キーがあるかを聞く
 * @returns jev を選べるか
 */
function useJevStatus(): JevStatus {
  const [status, setStatus] = useState<JevStatus>('checking');
  useEffect(() => {
    const controller = new AbortController();
    const check = async () => {
      try {
        const response = await fetch('/api/jev-status', { signal: controller.signal });
        const body: unknown = await response.json();
        const available =
          typeof body === 'object' && body !== null && 'available' in body && body.available;
        setStatus(response.ok ? (available === true ? 'available' : 'no-key') : 'unknown');
      } catch {
        // 画面を閉じたときの中断では、何も変えない
        if (!controller.signal.aborted) {
          setStatus('unknown');
        }
      }
    };
    void check();
    return () => controller.abort();
  }, []);
  return status;
}

/**
 * CPU 3体の強さを選んで開始する。jev は、サーバーに API キーがあるときだけ選べる。
 * 使えない間、jev の席は heuristic として表示し、開始にもその値を使う
 * @param props - 開始の処理
 * @returns 要素
 */
export default function StartScreen({ onStart }: StartScreenProps) {
  const [selectedKinds, setSelectedKinds] = useState(DEFAULT_BOT_KINDS);
  const jevStatus = useJevStatus();
  // 選んだ値は残し、使えると分かった時点で jev の表示になるようにする
  const botKinds = effectiveBotKinds(selectedKinds, jevStatus === 'available');

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        onStart(botKinds);
      }}
    >
      <div className={styles.intro}>
        <p>あなたと CPU 3体の4人で対局します。</p>
        <p>手番の順番はランダムに決まります。</p>
      </div>
      {botKinds.map((kind, i) => (
        <label key={i} className={styles.row}>
          <span>{playerName(i + 1)} の強さ</span>
          <select
            value={kind}
            onChange={(event) => {
              const { value } = event.target;
              // 一覧に無い値は受け付けない
              if (isCpuKind(value)) {
                setSelectedKinds(selectedKinds.map((current, j) => (i === j ? value : current)));
              }
            }}
          >
            {Object.entries(BOT_KIND_LABELS).map(([value, label]) => (
              <option
                key={value}
                value={value}
                disabled={value === 'jev' && jevStatus !== 'available'}
              >
                {label}
              </option>
            ))}
          </select>
        </label>
      ))}
      <div className={styles.legend}>
        <h2 className={styles.legendTitle}>CPU の強さ</h2>
        <dl className={styles.legendList}>
          {Object.keys(BOT_KIND_LABELS)
            .filter(isCpuKind)
            .map((kind) => (
              <div key={kind}>
                <dt className={styles.legendTerm}>{BOT_KIND_LABELS[kind]}</dt>
                <dd className={styles.legendDescription}>{BOT_KIND_DESCRIPTIONS[kind]}</dd>
              </div>
            ))}
        </dl>
        {jevStatus !== 'available' && (
          <p className={styles.legendDescription}>{JEV_UNAVAILABLE_REASONS[jevStatus]}</p>
        )}
      </div>
      <button type="submit">開始</button>
      <div className={styles.notice}>
        <p>
          <small>このゲームは、個人学習のために作った非公式・非営利の作品です。</small>
        </p>
        <p>
          <small>ボードゲーム「宝石の煌き（Splendor）」のルールを参考にしています。</small>
        </p>
      </div>
    </form>
  );
}
