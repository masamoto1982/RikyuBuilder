# Rikyu Builder：作業の恒久ルール

Rikyu Builder は「配置可能な計算式アプリ」。シェイプを自由に置き、式は言語（Ajisai、Lua、Scheme）で書く。Rikyu Builder は言語を知らないホストで、OS がハードウェアの違いを吸収するように、言語の違いを吸収する。

## 必ず守ること

1. **言語に依存しない**。`src/rikyu-builder/` は言語に `GuestLanguage`（`guest-language.ts`）の4つの呼び出しを通してだけ触れる。言語固有のことは `src/guests/<言語>/` に置く（lint が import を禁じている）。共通関数（CELL、COALESCE、LATEST、日付時刻など）は全言語で同じ名前と意味にし、各アダプタが与える。
2. **仕様は `SPECIFICATION.md` が正**。振る舞いを変えたら同じ差分で仕様を直す。リファレンス（`public/docs/rikyu-builder/ja/`）も追従させる。
3. **第三者のランタイムを足すときはライセンス表示を3か所に**：`public/vendor/<名前>/LICENSE.txt`、`THIRD-PARTY-LICENSES.md`、シート裏面のクレジット行。
4. **Ajisai は手で編集しない**。`src/wasm/generated/` と `src/wasm-interpreter-types.ts` は `npm run update:ajisai [<ref>]` で Ajisai リポジトリのコミットから取り込む。`npm run check:ajisai` が一致を確かめる。Ajisai 側を直す必要があれば Ajisai リポジトリで直す。
5. **テストを無効にしたり飛ばしたりして CI を緑にしない**。ファイルサイズの予算（`npm run check:file-size`、新しいファイルは 500 行まで）を下げるときは理由を書く。

6. **品質保証は `docs/quality/` に従う**（DO-178B の考え方をモデルにしたもの。Ajisai から継承）。
   - 要件、実装、テストは `docs/quality/TRACEABILITY_MATRIX.md` で結ぶ。新しい `src/**/*.ts` は要件の行に、新しいテストと証明は先頭のコメントに `RB-VER-` の ID を書く。
   - 仕様を変えたら `spec/CHANGELOG.md` に書き、振る舞いが変わるなら仕様の版も上げて `npm run check:spec-version -- --update`。
   - QL-A の複合条件を変えたら MC/DC のテストを、証明のある核を変えたら `npm run prove`（`rust/` なら `npm run prove:kani` も）を。反例が出たら範囲を縮めず、原因を直す。
   - カバレッジが動いたら `npm run check:coverage-ratchet -- --update`。下げるときは理由を書く。

7. **誤ると値や操作が失われる規則は Rust の中核（`rust/`）に置く**。画面と言語アダプタは TypeScript のままで、中核は `src/rikyu-builder/core.ts` からだけ呼ぶ。
   - 中核の新しい規則は、素のデータを受け取る小さい関数にして、`*_proofs.rs` に Kani の証明を書く。書いたら一度わざと壊し、証明が失敗するのを見る。
   - `src/core/generated/` は手で編集しない。`rust/` を変えたら `npm run build:core` で作り直し、同じ差分に入れる（`npm run check:core` が確かめる）。

## デザインの決まりごと（masamoto）

- 画面はエリアに分かれ、どのエリアにも内トンボ（8px、`--inner-trim`）がある。中身をエリアの縁に近づけない。余白を保てないならシェイプのリサイズを拒む。
- 方眼は 8px。エリアの高さは方眼の整数倍。
- エリア名：Header、Formula bar、Panel、Canvas、Footer、Toast。HTML の要素名と混ぜない。
- 水（移ろいのグラデーション）は数式バーと編集中のシェイプにだけ流れる。ヘッダーとフッターは灰色。
- コードは SOLID/DRY/KISS をほどほどに。AI が読みやすい名前と、丸ごと読める大きさのモジュール。

## 検証で使うコマンド

- `npm run check`、`npm run lint`、`npm test`、`npm run check:file-size`、`npm run build`
- 画面：`npm run test:e2e`（ブラウザで動かす。開発サーバーに向けるなら `E2E_BASE_URL=http://localhost:3000`）。画面の構造を知るのは `e2e/app.ts` だけにし、構造を変えたらそこを直す
- 品質保証：`npm run test:coverage`、`npm run check:coverage-ratchet`、`npm run prove`、`npm run check:traceability`、`npm run check:spec-version`、`npm run check:version-sync`、`npm run test:scripts`
- Rust の中核：`npm run build:core`、`npm run check:core`、`npm run test:core`、`npm run prove:kani`、`rust/` で `cargo fmt` と `cargo clippy --all-targets --features wasm -- -D warnings`
- デスクトップ版（Tauri、`src-tauri/`）：`npm run tauri:dev`、`npm run tauri:build`。版の上げ方は `docs/quality/RELEASE_VERIFICATION_CHECKLIST.md`
- `npm run dev` で http://localhost:3000。リファレンスのサンプルは「Rikyu Builderで開く」で新しいプロジェクトとして開く。サンプルのシェイプ名や文字列に Ajisai のワード（order、over、record、now など）を使わない。
