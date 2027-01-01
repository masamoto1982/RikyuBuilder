# トレーサビリティ表

要件を、実装と検証に結ぶ。要件の全文は `SPECIFICATION.md` にあり、ここには要点だけを書く。`npm run check:traceability` が、ID とファイルの結び付きを両端で照合する。レベルの意味は [品質方針](QUALITY_POLICY.md) にある。

検証の ID の末尾は、`K` と `L` が Kani の証明、`P` が全数検査、そのほかの `A` からがテストと検査である。`RB-REQ-001` から `005` の `A` は MC/DC、`B` は性質テストか単体テストにあたる。

| 要件 | 内容 | 実装 | 検証 | レベル |
|---|---|---|---|---|
| **RB-REQ-001** | 式の結果は参照先の結果から決まり、変更は届く範囲だけを計算し直し、循環とエラーは値に見せない | `rust/src/order.rs`, `src/rikyu-builder/sheet-engine.ts` | `src/rikyu-builder/decisions.mcdc.test.ts` — RB-VER-001-A<br>`src/guests/large-values.property.test.ts` — RB-VER-001-B<br>`src/rikyu-builder/sheet-engine.test.ts` — RB-VER-001-C<br>`src/guests/state-waves.test.ts` — RB-VER-001-D<br>`src/guests/schedule-trial-bar.test.ts` — RB-VER-001-E<br>`src/rikyu-builder/sheet-engine.proof.ts` — RB-VER-001-P<br>`rust/src/order_tests.rs` — RB-VER-001-F<br>`rust/src/order_proofs.rs` — RB-VER-001-K | QL-A |
| **RB-REQ-002** | 値は正確に書き、丸めたときは ≈ で示す | `rust/src/decimal.rs`, `rust/src/rational.rs`, `src/rikyu-builder/value-display.ts` | `src/rikyu-builder/decisions.mcdc.test.ts` — RB-VER-002-A<br>`src/rikyu-builder/value-display.test.ts` — RB-VER-002-B<br>`src/rikyu-builder/value-display-long.test.ts` — RB-VER-002-C<br>`src/rikyu-builder/numbers.proof.ts` — RB-VER-002-P<br>`rust/src/decimal_tests.rs` — RB-VER-002-D<br>`rust/src/rational_proofs.rs` — RB-VER-002-K | QL-A |
| **RB-REQ-003** | 保存したものは同じ内容で読める。読めないものは理由を示して断り、上書きしない。保存がどこで途切れても、失敗しても、保存済みのものと変更を失わない | `rust/src/keeping.rs`, `rust/src/saving.rs`, `src/rikyu-builder/book-store.ts`, `src/rikyu-builder/file-book-store.ts`, `src/rikyu-builder/book-saver.ts`, `src/rikyu-builder/project-opening.ts`, `src/rikyu-builder/card-model.ts`, `src/rikyu-builder/sample-link.ts` | `src/rikyu-builder/decisions.mcdc.test.ts` — RB-VER-003-A<br>`src/rikyu-builder/book-store.test.ts` — RB-VER-003-B<br>`src/rikyu-builder/card-model.test.ts` — RB-VER-003-C<br>`src/rikyu-builder/sample-link.test.ts` — RB-VER-003-D<br>`src/guests/estimate-invoice.test.ts` — RB-VER-003-E<br>`src/rikyu-builder/losing-nothing.test.ts` — RB-VER-003-F<br>`rust/src/keeping_proofs.rs`, `rust/src/saving_proofs.rs` — RB-VER-003-K<br>`src/rikyu-builder/keeping.proof.ts` — RB-VER-003-P | QL-A |
| **RB-REQ-004** | 値はどの言語との間でも意味を変えずに渡り、共通関数はどの言語でも同じ意味を持つ | `src/rikyu-builder/guest-language.ts`, `src/rikyu-builder/same-value.ts`, `src/guests/ajisai/ajisai-guest.ts`, `src/guests/lua/lua-guest.ts`, `src/guests/lua/lua-lexer.ts`, `src/guests/lua/lua-runtime.ts`, `src/guests/lua/start-lua.ts`, `src/guests/scheme/scheme-guest.ts`, `src/guests/scheme/scheme-lexer.ts`, `src/guests/scheme/start-scheme.ts` | `src/guests/large-values.property.test.ts` — RB-VER-004-B<br>`src/guests/ajisai/ajisai-guest.test.ts` — RB-VER-004-C<br>`src/guests/lua/lua-guest.test.ts` — RB-VER-004-D<br>`src/guests/scheme/scheme-guest.test.ts` — RB-VER-004-E<br>`src/guests/value-transfer.test.ts` — RB-VER-004-F<br>`src/guests/reserved-names.test.ts` — RB-VER-004-G<br>`src/guests/schedule-trial.test.ts` — RB-VER-004-H<br>`src/guests/dataviz-trial.test.ts` — RB-VER-004-I<br>`src/rikyu-builder/keeping.proof.ts` — RB-VER-004-P | QL-A |
| **RB-REQ-005** | 入力した文字は、日付、時刻、JSON、表のうち仕様が言うものとしてだけ読む | `rust/src/calendar.rs`, `rust/src/time_text.rs`, `rust/src/json.rs`, `src/rikyu-builder/time-values.ts`, `src/rikyu-builder/json-values.ts`, `src/rikyu-builder/table-values.ts` | `src/guests/large-values.property.test.ts` — RB-VER-005-B<br>`src/rikyu-builder/time-values.test.ts` — RB-VER-005-C<br>`src/rikyu-builder/json-values.test.ts` — RB-VER-005-D<br>`src/rikyu-builder/table-values.test.ts` — RB-VER-005-E<br>`src/guests/table.test.ts` — RB-VER-005-F<br>`src/guests/date-lists.test.ts` — RB-VER-005-G<br>`src/guests/schedule-trial-dates.test.ts` — RB-VER-005-H<br>`src/rikyu-builder/typed-values.proof.ts` — RB-VER-005-P<br>`rust/src/calendar_proofs.rs` — RB-VER-005-K<br>`rust/src/json_proofs.rs` — RB-VER-005-L | QL-A |
| **RB-REQ-006** | 元に戻す、やり直すは、どの状態からも一つ前と一つ後の状態に正しく移る | `rust/src/history.rs`, `src/rikyu-builder/card-history.ts` | `src/rikyu-builder/card-history.test.ts` — RB-VER-006-A<br>`src/rikyu-builder/card-history.proof.ts` — RB-VER-006-P<br>`rust/src/history_proofs.rs` — RB-VER-006-K | QL-B |
| **RB-REQ-007** | 入力部品の値は、範囲と刻みが定める値だけを正確に取る | `rust/src/range.rs`, `src/rikyu-builder/range-input.ts` | `src/rikyu-builder/range-input.test.ts` — RB-VER-007-A<br>`src/guests/range-input.test.ts` — RB-VER-007-B<br>`src/rikyu-builder/numbers.proof.ts` — RB-VER-007-P<br>`rust/src/range_proofs.rs` — RB-VER-007-K | QL-B |
| **RB-REQ-008** | シェイプの名前、入れ子、重ね順は、どの操作のあとも整合する | `rust/src/stack.rs`, `src/rikyu-builder/card-model.ts` | `src/rikyu-builder/card-model.test.ts` — RB-VER-008-A<br>`src/rikyu-builder/arrangement.proof.ts` — RB-VER-008-P<br>`rust/src/stack_tests.rs` — RB-VER-008-B<br>`rust/src/stack_proofs.rs` — RB-VER-008-K | QL-B |
| **RB-REQ-009** | エフェクトは仕様の条件でだけ働き、機器からのデータを欠かさず行に分ける | `src/rikyu-builder/effects.ts`, `src/rikyu-builder/serial-ports.ts` | `src/rikyu-builder/effects.test.ts` — RB-VER-009-A<br>`src/rikyu-builder/serial-ports.test.ts` — RB-VER-009-B<br>`src/rikyu-builder/keeping.proof.ts` — RB-VER-009-P | QL-B |
| **RB-REQ-010** | 図形と、式が返す描画の指示を、仕様のとおりの形にする | `src/rikyu-builder/drawing.ts`, `src/rikyu-builder/draw-items.ts` | `src/rikyu-builder/drawing.test.ts` — RB-VER-010-A<br>`src/rikyu-builder/draw-items.test.ts` — RB-VER-010-B<br>`src/guests/schedule-trial-drawing.test.ts` — RB-VER-010-C<br>`src/guests/chart-code.test.ts` — RB-VER-010-D<br>`src/rikyu-builder/arrangement.proof.ts` — RB-VER-010-P | QL-B |
| **RB-REQ-011** | ブラウザ版とデスクトップ版は、保存とファイルの扱いを同じ窓口で行う | `src/platform/index.ts`, `src/platform/web.ts`, `src/platform/tauri.ts` | `src/platform/index.test.ts` — RB-VER-011-A<br>`src/platform/tauri.test.ts` — RB-VER-011-B | QL-A |
| **RB-REQ-012** | 取り込んだ Ajisai は、記録したコミットのものと同じである | `src/wasm-interpreter-types.ts` | `src/wasm-interpreter-types.test.ts` — RB-VER-012-A<br>`scripts/update-ajisai.sh` — RB-VER-012-B | QL-B |
| **RB-REQ-013** | `src/rikyu-builder/` は、どの言語も知らない | `src/rikyu-builder/guest-language.ts` | `eslint.config.js` — RB-VER-013-A | QL-B |
| **RB-REQ-014** | 仕様、実装、リファレンスは、同じことを言う | `SPECIFICATION.md`, `public/docs/rikyu-builder/ja/index.html`, `public/docs/rikyu-builder/reference-rb.js` | `src/guests/reference-samples.test.ts` — RB-VER-014-A<br>`src/documents.test.ts` — RB-VER-014-B<br>`scripts/check-spec-version.mjs`, `scripts/check-spec-version.test.mjs` — RB-VER-014-C | QL-B |
| **RB-REQ-015** | 入力の候補、メニュー、パネルの並びが、操作を助ける | `src/rikyu-builder/suggestions.ts`, `src/rikyu-builder/kashin.ts`, `src/rikyu-builder/menu-text.ts`, `src/rikyu-builder/panel-tools.ts` | `src/rikyu-builder/suggestions.test.ts` — RB-VER-015-A<br>`src/rikyu-builder/kashin.test.ts` — RB-VER-015-B<br>`src/rikyu-builder/menu-text.test.ts` — RB-VER-015-C<br>`src/rikyu-builder/panel-tools.test.ts` — RB-VER-015-D | QL-C |
| **RB-REQ-016** | 画面は、操作を模型に正しく伝え、結果を正しく映す | `src/entry/main.ts`, `src/rikyu-builder/app.ts`, `src/rikyu-builder/workspace.ts`, `src/rikyu-builder/sheet-neighbours.ts`, `src/rikyu-builder/panel.ts`, `src/rikyu-builder/popup-menu.ts`, `src/rikyu-builder/code-editor.ts`, `src/rikyu-builder/dom.ts`, `src/rikyu-builder/icons.ts`, `src/rikyu-builder/rule-sounds.ts` | `e2e/building.e2e.ts` — RB-VER-016-A<br>`e2e/projects.e2e.ts` — RB-VER-016-B<br>`e2e/using.e2e.ts` — RB-VER-016-C<br>`e2e/starting.e2e.ts` — RB-VER-016-D | QL-B |
| **RB-REQ-017** | どの成果物も同じ版を名乗り、起動画面でビルドを見分けられる | `package.json`, `vite.config.ts`, `src-tauri/tauri.conf.json` | `scripts/check-version-sync.mjs` — RB-VER-017-A | QL-B |
| **RB-REQ-018** | 画面は Rust の中核を一つの窓口から呼び、出荷する WebAssembly は `rust/` のソースから作ったものと同じである | `rust/src/bindings.rs`, `src/rikyu-builder/core.ts` | `scripts/build-core.sh` — RB-VER-018-A | QL-A |
| **RB-REQ-019** | シートは上から下へ見開き単位で並び、次はいつも下にある。組になる縦置きの2枚は綴じる側のとおり左右に並び、ほかは1枚だけで見える。ページを動かせるあいだは動かすのが先で、一回の動きでは1回だけめくれる | `src/rikyu-builder/page-turning.ts`, `src/rikyu-builder/turn-gestures.ts` | `src/rikyu-builder/page-turning.test.ts` — RB-VER-019-A<br>`e2e/turning.e2e.ts` — RB-VER-019-B<br>`src/rikyu-builder/turn-gestures.test.ts` — RB-VER-019-C | QL-C |
| **RB-REQ-020** | 作品だけの表示は、横置きを1枚ずつ、縦置きを見開きで、上下の操作だけでも最後までめくれ、その画面に見せると決めたシートだけを見せ、ワークブックを変えない | `src/rikyu-builder/presenting.ts` | `src/rikyu-builder/presenting.test.ts` — RB-VER-020-A<br>`e2e/presenting.e2e.ts` — RB-VER-020-B | QL-C |
| **RB-REQ-021** | 手で描いた線は、始点に戻れば図形に、離れて終われば自由な線になる。自由な線は、近くのシェイプが動いても消えても、保存して開き直しても、そのまま残る | `src/rikyu-builder/stroke.ts`, `src/rikyu-builder/stroke-tool.ts`, `src/rikyu-builder/drawing.ts` | `src/rikyu-builder/stroke.test.ts` — RB-VER-021-A<br>`e2e/drawing.e2e.ts` — RB-VER-021-B | QL-B |
| **RB-REQ-022** | 一度描いた絵をシンボルとして登録し、画面と式で何か所にも置ける。元を直せば置いた先がすべて変わり、式は計算し直さない。式や入力は登録できず、登録・変更・名前の変更・削除は取り消せる | `src/rikyu-builder/symbols.ts`, `src/rikyu-builder/symbol-art.ts`, `src/rikyu-builder/symbol-pictures.ts`, `src/rikyu-builder/symbol-dialogs.ts`, `src/rikyu-builder/picture-canvases.ts` | `src/rikyu-builder/symbols.test.ts` — RB-VER-022-A<br>`src/guests/symbols.test.ts` — RB-VER-022-B<br>`e2e/symbols.e2e.ts` — RB-VER-022-C | QL-B |
| **RB-REQ-023** | 塗りの模様（トーン、集中線、流線）は、画面、Drawing、エフェクトのどれから指定しても、指定した濃さと細かさの同じ絵になり、輪郭からはみ出さない | `src/rikyu-builder/tones.ts`, `src/rikyu-builder/fill-layer.ts`, `src/rikyu-builder/pattern-menu.ts` | `src/rikyu-builder/tones.test.ts` — RB-VER-023-A<br>`src/guests/patterns.test.ts` — RB-VER-023-B<br>`e2e/patterns.e2e.ts` — RB-VER-023-C | QL-B |

## 要件に結び付けないファイル

- `src/proof-support.ts`、`src/guests/workbook-driver.ts`：検証のための補助で、出荷しない。
- `e2e/app.ts`：画面のテストの補助で、出荷しない。
- `rust/src/lib.rs`：中核のモジュールを並べるだけのファイル。
- `src/guests/ajisai/raw-imports.d.ts`、`src/guests/lua/url-imports.d.ts`：型の宣言だけで、動くコードはない。

## 既知の不足

- **RB-REQ-016**：ブラウザのテストは、主な操作（作る、書く、動かす、伸ばす、重ねる、複製する、消す、元に戻す、シートをめくる、保存する、切り替える、使う）だけを確かめる。見た目、印刷、指での操作、音、規則や図表などの細かい設定、Chromium 以外のブラウザは確かめていない。画面のカバレッジも測っていない。`src/rikyu-builder/workspace.ts` は約 8,000 行あり、リポジトリで最も大きい。
- **RB-REQ-011**：QL-A だが、`src/platform/web.ts` はほとんど実行されていない。MC/DC と証明もない。
- **RB-REQ-003**：次の三つはまだ防いでいない。
  - 同じプロジェクトを二つのタブで同時に編集すると、あとから保存したほうが残る。
  - デスクトップ版は、変更から 0.4 秒以内に窓を閉じると、その変更の保存を待たないことがある。また、電源が落ちたときに書き込みがディスクに届いているかまでは確かめていない。
  - 保存したシェイプのうち、読めない項目や名前が重なるシェイプは、知らせずに除いて開く。シェイプの項目を読む部分は TypeScript（`src/rikyu-builder/card-model.ts`）にあり、通常のテストで確かめている。
- **RB-REQ-004、RB-REQ-005**：MC/DC のテストがない。Kani の証明、全数検査、性質テストで補っている。
- **RB-REQ-001、002、005〜008**：Rust の中核は、分岐と行のカバレッジを測っていない。TypeScript 側のテストと全数検査が WebAssembly を通して動かすので、Rust の道具だけでは測れない。
- **RB-REQ-017**：ビルド番号の付き方は、起動画面を目で見て確かめる。

## 退役したID

まだない。ID は使い回さず、やめたものはここに残す。
