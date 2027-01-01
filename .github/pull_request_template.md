## 概要

<!-- 何を、なぜ変えるか -->

## 品質レベル

- 影響する最も高いレベル: <!-- QL-A / QL-B / QL-C / QL-D (docs/quality/QUALITY_POLICY.md) -->

## トレーサビリティ

- 要件: <!-- 例: RB-REQ-00X -->
- 検証の証拠: <!-- テスト、証明、手での確認 -->

## 確認表

- [ ] 振る舞いが変わるなら、`SPECIFICATION.md`、`spec/CHANGELOG.md`、リファレンスも直した
- [ ] `docs/quality/TRACEABILITY_MATRIX.md` を直した、または直す必要がない
- [ ] `npm run check`、`npm run lint`、`npm run test:coverage`、`npm run check:coverage-ratchet`
- [ ] 証明のある核を変えたなら `npm run prove`
- [ ] `rust/` を変えたなら `npm run build:core`、`npm run test:core`、`npm run prove:kani`
- [ ] QL-A の複合条件を変えたなら、MC/DC のテストを足した
- [ ] リリースの確認表への影響を考えた

## 補足

このリポジトリの品質保証は DO-178B の考え方をモデルにした内部の枠組みで、認証や適合を主張するものではありません。
