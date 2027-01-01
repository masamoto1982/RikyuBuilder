# Rikyu Builder 品質方針

Rikyu Builder は [Ajisai](https://github.com/masamoto1982/ajisai) から生まれたアプリで、品質保証の仕組みも Ajisai から受け継ぐ。その仕組みは、航空機ソフトウェアの規格 DO-178B の考え方をモデルにした開発の枠組みである。**DO-178B の認証を受けたものではなく、適合を主張するものでもない。**

## 方針

1. **要件から始める**。振る舞いは `SPECIFICATION.md` に書かれ、変更は仕様、Issue、設計の記録のどれかに基づく。
2. **追跡できる**。要件、実装、検証の証拠を `docs/quality/TRACEABILITY_MATRIX.md` で結ぶ。
3. **書いた人とは別の目で確かめる**。レビューはコードの形だけでなく、テストが要件を本当に確かめているかを見る。
4. **構成を守る**。成果物は版管理されたソースから、決まった手順で作る。
5. **欠陥を閉じ込める**。見つけた欠陥と検証の不足は記録し、証拠をもって閉じる。
6. **後戻りを防ぐ**。CI の検査をすべて通ったものだけを取り込む。

## 品質レベル

要件ごとに、破れたときの害の大きさで決める。

| レベル | 破れたときに起きること | 求める検証 |
|---|---|---|
| QL-A | 誤った値が正しく見える、またはデータが失われる | テスト、主要な判断の MC/DC、全数証明。カバレッジを下げない |
| QL-B | 機能が仕様どおりに動かないが、見れば気づく | テスト。状態や計算の核には全数証明。カバレッジを下げない |
| QL-C | 使い勝手が悪くなる | テスト |
| QL-D | 影響は開発の内側にとどまる | レビュー |

求める検証に届いていない要件は、`docs/quality/TRACEABILITY_MATRIX.md` の「既知の不足」に書く。

## Ajisai から受け継いだもの

| Ajisai の仕組み | Rikyu Builder での形 |
|---|---|
| 要件とテストの ID、トレーサビリティ表 | `RB-REQ-` と `RB-VER-`。`npm run check:traceability` が両端を照合する |
| Rust の中核と TypeScript の画面 | 同じ。中核は `rust/`、窓口は `src/rikyu-builder/core.ts` |
| Kani による形式的検証 | 同じ。`npm run prove:kani`。TypeScript に残る部分は全数検査（`npm run prove`）。[詳しく](FORMAL_VERIFICATION.md) |
| MC/DC のテスト | `src/rikyu-builder/decisions.mcdc.test.ts` |
| 種を固定した性質テスト | `src/guests/large-values.property.test.ts` |
| カバレッジの下限 | `npm run check:coverage-ratchet` |
| 仕様の版の固定と変更履歴 | `npm run check:spec-version`、`spec/CHANGELOG.md` |
| リファレンスのサンプルの実行 | `src/guests/reference-samples.test.ts` |
| 文書と実装の一致 | `src/documents.test.ts` |
| 版の一致とビルド番号 | `npm run check:version-sync`、起動画面の表示 |

Ajisai の言語そのものの検査（ワードの登録、計算コストなど）は持ち込まない。それらは Ajisai のリポジトリが受け持ち、Rikyu Builder は取り込んだものが Ajisai のコミットと一致することを確かめる（`npm run check:ajisai`）。

## 効かせ方

CI（`.github/workflows/test.yml`）、プルリクエストのひな形、品質 Issue のひな形、[検証計画](VERIFICATION_PLAN.md)、[リリース前の確認表](RELEASE_VERIFICATION_CHECKLIST.md)で効かせる。
