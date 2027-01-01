# 版の管理とリリース前の確認

## 版とビルド番号

Ajisai と同じ方式である。

| 番号 | 形 | 上げるとき |
|---|---|---|
| 実装の版 | `1.0.0-beta.N` | リリースするとき |
| 仕様の版 | `1.0.0-beta.N` | 仕様の振る舞いが変わるとき。字句だけの変更では上げない |
| ビルド番号 | `YYYYMMDDHHMM` | ビルドのたびに自動で付く |

起動画面に `1.0.0-beta.1 · build 202701010930 · Ajisai …` の形で出る。二つの版は別々に進む。

実装の版は次の場所に書かれ、`npm run check:version-sync` が一致を確かめる：`package.json`、`package-lock.json`、`rust/Cargo.toml`、`rust/Cargo.lock`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`src-tauri/tauri.conf.json`、`README.md`。Windows のインストーラー（MSI）は `beta` を含む版を受け付けないので、`src-tauri/tauri.conf.json` の `bundle.windows.wix.version` に `1.0.0.N` と書く。

仕様の版を上げる手順：

1. `SPECIFICATION.md` を直す。
2. `spec/CHANGELOG.md` に、`breaking`、`compatible`、`editorial` のどれかを付けて書く。
3. `editorial` だけでなければ、`spec/version-lock.json`、`SPECIFICATION.md`、`README.md`、リファレンスの版を上げる。
4. `npm run check:spec-version -- --update` を実行する。

## リリース前の確認表

- [ ] 実装の版を上げ、`npm run check:version-sync` が通る。
- [ ] 仕様の変更が `spec/CHANGELOG.md` に書かれ、`npm run check:spec-version` が通る。
- [ ] リリースするコミットで、CI の Quality Gate、Rust Core、二つの Formal Verification がすべて通っている。
- [ ] `docs/quality/TRACEABILITY_MATRIX.md` の「既知の不足」を読み、このリリースで受け入れられると判断した。
- [ ] 自動テストのない画面（RB-REQ-016）を手で確かめた：シェイプを置く、式を書く、動かす、重ね順を変える、シートをめくる、隣のシートを押して編集する、元に戻す、保存して開き直す。
- [ ] リファレンスのサンプルを一つ「Rikyu Builderで開く」で開いた。
- [ ] 起動画面の版とビルド番号が、リリースするものと同じである。
- [ ] デスクトップ版を出すなら、`npm run tauri:build` で作ったものを起動し、保存と読み込みを確かめた。保存の直後に強制終了して開き直し、プロジェクトが残ることも確かめた。
- [ ] 第三者のランタイムを足したか更新したなら、ライセンス表示の 3 か所を直した。
- [ ] 未解決の品質 Issue を見直し、扱いを決めた。
