import { Head, Html, Main, NextScript } from 'next/document';

/**
 * HTML の外枠。画面の文章が日本語なので lang を指定する
 * @returns 要素
 */
export default function Document() {
  return (
    <Html lang="ja">
      <Head />
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
