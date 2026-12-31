import type { AppProps } from 'next/app';
import '@/styles/globals.css';

/**
 * 全ページ共通の枠。全体のスタイルをここで読み込む
 * @param props - 表示するページとその引数
 * @returns 要素
 */
export default function App({ Component, pageProps }: AppProps) {
  return <Component {...pageProps} />;
}
