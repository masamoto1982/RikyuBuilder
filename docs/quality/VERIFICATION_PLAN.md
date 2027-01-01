# 検証計画

何を、どの手段で、いつ確かめるか。

| 手段 | 確かめること | コマンド |
|---|---|---|
| 型検査と lint | 型の整合、`src/rikyu-builder/` が言語を知らないこと | `npm run check`、`npm run lint` |
| テスト | 要件ごとの振る舞い。言語は本物の処理系で動かす | `npm test` |
| 画面のテスト | 出荷する形にビルドしたアプリを、ブラウザで人と同じように操作し、結果が正しく映ること。ページで起きたエラーも失敗とする | `npm run test:e2e` |
| MC/DC | 主要な複合条件で、条件の一つひとつが単独で結果を変えること | `npm test` に含む |
| 性質テスト | 全数検査では届かない大きさの入力で、同じ法則が成り立つこと。種は固定 | `npm test` に含む |
| Kani の証明 | Rust の中核の法則が、範囲内のすべての入力で成り立ち、桁あふれや範囲外の参照も起きないこと | `npm run prove:kani` |
| 全数検査 | 出荷する形（WebAssembly を含む）で、小さい範囲のすべての場合に法則が成り立つこと | `npm run prove` |
| Rust の検査 | 整形、clippy、テスト | `rust/` で `cargo fmt --check`、`cargo clippy --all-targets --features wasm -- -D warnings`、`npm run test:core` |
| 中核のビルド | コミットされた WebAssembly が `rust/` のソースから作ったものと同じこと | `npm run check:core` |
| カバレッジの下限 | QL-A と QL-B の実装ファイルで、分岐と行の割合が記録より下がらないこと | `npm run test:coverage`、`npm run check:coverage-ratchet` |
| トレーサビリティ | 要件、実装、検証の結び付きが両端で一致すること | `npm run check:traceability` |
| 仕様の版 | 仕様の本文が変わったら、変更履歴と版も変わること | `npm run check:spec-version` |
| 版の一致 | どの設定ファイルも同じ版を名乗ること | `npm run check:version-sync` |
| 仕様、実装、リファレンスの一致 | サンプルの結果が「表示」の欄のとおりになること、文書の数や名前がコードと同じこと | `npm test` に含む |
| Ajisai の取り込み | 取り込んだファイルが記録したコミットと同じこと | `npm run check:ajisai` |
| ビルド | 配布物を作れること | `npm run build` |

どれも CI で実行し、一つでも失敗すれば CI は失敗する。

## 複合条件を変えたとき

`&&` や `||` でつないだ条件を QL-A の実装で足すか変えたら、`src/rikyu-builder/decisions.mcdc.test.ts` に、条件ごとに「それだけを変えると結果が変わる」二つの場合を置く。istanbul は MC/DC を測れないので、ここはレビューで確かめる。

## カバレッジの下限

目標の割合は決めていない。`docs/quality/coverage-baseline.json` に記録した割合から下げないことだけを求める。正当な理由で数字が動いたときは、同じ差分で `npm run check:coverage-ratchet -- --update` を実行し、理由をプルリクエストに書く。割合が上がったときも記録し直すと、そこが新しい下限になる。

## 欠陥を見つけたとき

欠陥を再現するテストを先に書き、失敗を見てから直す。全数検査の反例は、入力がそのまま表示されるので、それをテストにする。Kani の反例は `cargo kani -Z concrete-playback --concrete-playback=print --harness <名前>` でテストの形に書き出せる。
