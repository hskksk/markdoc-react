# 実装計画・パッケージ境界・検証

[設計の入口](README.md) · [意味モデル](model-contract.md) · [View](views.md)

## 1. APIとモジュールの責務

~~~text
src/process/
  types.ts              # JSON型のみ、React/DOM依存なし
  schema.ts             # strict shape/limits
  validate.ts           # refs, structural diagnostics, scope
  projection.ts         # ProcessModel -> View IR / semantic tables
  layout/               # swimlane / data constraints, bounded route
  metrics.ts            # comparison guards / limited critical path
  diff.ts               # stable IDs / explicit mapping
  trace.ts              # partial order / observed edge highlights
  static.ts             # escaped SVG / semantic HTML serialization
  server.ts             # headless public barrel
  views/                # ProcessDiagram, Data, Evidence, Analysis, Diff, Trace
  ProcessView.tsx       # state/selection/host callbacks
src/visualization/
  validation.ts        # reuse strict parsing and budget helpers
  geometry/            # shared internal primitives, no React
  validate-document.ts # add process to existing checker
src/components/Process.tsx
src/config/declarativeTag.ts, tags.ts
src/server.ts, src/index.ts, src/components/index.ts
src/markdoc.css
demo/src/
~~~

既存のgraphLayout.ts、flowLayers.ts、graphics/layout.ts、VisualV2View.tsxから共通化する関数を抽出する。抽出前後でfixtureのノード・edge数・端点・bounds・既存v1/v2 schemaをテストし、差分を必要最小限にする。グラフ順位・SCC・routeが持つ意味の違いは残す。既存のexportを削除・改名しない。既存のmarkdoc.css、CSS bundling、userscript生成の仕組みを維持する。新しい重いグラフエンジンへの依存は初期仕様に含めない。ルーティング精度が不足するときは測定後に提案し、外部依存・ライセンス・SSR・bundleへの影響を評価する。

### Headless contract

既存 /server にparseProcessModel、parseProcessDocument、validateProcessDocument、診断・型を加法的にexport。新しい /process/server subpathは純粋なprojection/layout/static/metrics/diff/traceを含み、Reactのロードを要求しない。クライアントrootはProcessViewと各View、型をexport。JSON Schemaはversion付きpackage内artifactとして公開し、Node/Bun双方で読めるようにする。

npmのpeerDependenciesがあることと実際のheadless runtime importは別。既存のReact 18+契約を壊さない。ReactをimportしないBun/Node consumerで /process/server と /server を検証し、型定義もReactに依存しないようbundle entryとassertServerSafeを拡張する。package managerがpeerを追加インストールする挙動は別途検証し、必要ならheadless独立パッケージの提案を行う（初期から別repoには分割しない）。

### Markdoc統合

~~~mdoc
{% process version="1" alt="依頼受付から完了までの業務の流れ" %}
```json
{
  "model": {
    "schemaVersion": 1,
    "identity": {"namespace":"demo","id":"example","revision":"1"},
    "title":"例", "basis":"illustrative",
    "scope":{"description":"説明用の部分モデル"},
    "rootGraphId":"root",
    "participants":[{"id":"org","label":"組織","kind":"organization"}],
    "lanes":[{"id":"desk","label":"窓口","participantId":"org"}],
    "graphs":[{"id":"root","label":"概要","completeness":"partial"}],
    "nodes":[{"id":"receive","label":"依頼を受ける","graphId":"root","laneId":"desk",
      "kind":"task","execution":"human","purpose":"work"}],
    "edges":[],"dataObjects":[],"touchpoints":[],"rules":[],"evidence":[]
  },
  "view":{"initial":"process"}
}
```
{% /process %}
~~~

既存 declarativeTag helper と同じ一つのJSON fence、version/alt必須。parseProcessDocumentはversionとmodel.schemaVersionの一致を検査。既存のfenceTags/literal fence policyを尊重し、未知属性・複数fence・不正bodyをerrorとする。汎用declarativeTagをwarningsを扱えるよう加法拡張するか薄いadapterを作る。builtinComponentsとtag registry、validateDocumentVisualizations、README、author guide、userscript、demoに追加。Markdoc ASTにはplain objectだけを返す。fallbackはaltと短い説明、詳細diagnosticはauthor APIに出す。外部ファイルを自動読込するタグは作らない。

## 2. 外部分析アプリでの採用

1. 分析アプリの現行の成果物生成・検証手順を維持したまま、業務モデルを生成し、headless validatorを呼ぶ。推論や証拠の検証はホスト側。既存成果物がD2などで必要な場合、当面は並行出力し、移行後に意味モデルから派生させる。
2. モデルの安定ID・版・根拠をホストの正本に対応付ける。根拠の詳細はhost storageに残し、描画文書にはアクセス可能で必要最小限の情報のみ含める。ライブラリのconfidence/statusはホストが明示マッピングし、自動昇格はしない。
3. レポートには同一モデルから構造Viewとデータ生成Viewを出力する。構造のみの調査段階ではmetricsを空にし、数値を要求しない。観測実績の提供が許可された段階でMetricSet・CaseTraceを追加。図の参照からホストの根拠に戻れることを確認する。
4. 静的HTML/SVGの既存レポートには /process/server、Reactアプリには ProcessView を利用する。ホスト固有のMarkdoc schemaとの接続は公開parser/serialized projectionを使い、同じ型を別repoで再定義しない。移行はホスト側の別PR、今回の設計PRでは他repoを変更しない。

## 3. スタックPR計画

親は描画品質改善PR。以下は設計マージ後の実装順序。各段階は前段にstackし、前段の検証・修正を取り込んでから次の段階をレビュー可能にする。依存順でPRを作る。同一ファイルを複数agentが並行修正しない。

| PR | 範囲 | 独立した完了条件 |
| --- | --- | --- |
| P1 | ProcessModelV1 / Document契約、JSON Schema、headless exports、diagnostics | 参照・版・partial/complete・悪意ある入力のfixture。Node/Bun、React非依存build/type import |
| P2 | 共有geometry抽出、layout IR、swimlane rank/route/形状、ProcessDiagram | flow/cycle/graphics非回帰、XOR/AND/OR/loop/self/skip/boundary/messageの幾何学テスト、実画面でQA |
| P3 | ProcessView shell、data/evidence、details、path highlight、subprocess drilldown | 選択ID同期、unknown表示、アクセス権をhostに委譲、キーボード操作 |
| P4 | processタグ、文書validator、static HTML/SVG、demo・userscript・authoring | SSR/hydration、静的出力、タグ/既存文書/sidecar非回帰、literal fence、Node/Bun consumer、全デモ |
| P5 | AnalysisView・metrics契約・限定critical path、既存bottleneck/chart/modelの利用 | 不明値、並列/条件/ループの非対応、単位・母集団・同率、数式評価の共有 |
| P6 | Diff/Trace View・比較・部分順序・経路overlay | 安定ID、明示mapping、異版参照、時刻不明/同時刻、未対応event、根拠切替 |
| P7 | what-if adapter、既存D2派生adapter（必要性をhostと確認）、統合QA・配布 | 既存Model DSLだけで表せるもの、外部結果の表示、公開fixtureでhost adoption smoke |

P1–P4を実用最小構成、P5–P7を分析・変更・実績の拡張とする。SchemaはP1で型を定義し、未実装Viewの機能は公開版の対応状況に明示する。無理に同時公開せず、P1–P4では対応外のView選択をauthor warningにする。入力形式が先に固定されることで後続を分離できる。P7であっても汎用シミュレータ・プロセスマイニング実行器を実装するわけではない。既存modelで表せない計算は外部。大きな編集UI・完全なBPMN import/export・モデルの論理的健全性の証明・資源スケジューラ・実行オーケストレーションはv1非目標。

## 4. 品質ゲート

### 意味モデル

- 正例: 単一組織の部門handoff、外部participant間message、XOR default、並列AND、OR、例外/タイムアウト、循環、4階層、自己ループ、unknown、複数record/touchpoint。
- 異常例: duplicate ID、unknown ref、誤ったparticipant/graph、dangling pair、AND条件、eventのattachment不整合、subprocess循環、重複/矛盾操作、欠損/0混同、版不一致、未知version/field、無限/NaN、prototypeキー、深さ/サイズ/件数の超過。
- partialの未接続は警告、completeの不整合はerror。入力にないnode/edgeを生成しない。
- rootとserverの既存API、既存v1/v2 fixture、静的JSONとMarkdoc埋め込みの往復、invalid fallback。

### レイアウトとブラウザ

- node/edge/label/port/markerの境界を座標で検証。SVGの実edge数はモデルの表示対象edge数と一致し、向き・kindを保持。ノードの内部を無関係な線が通らない。障害物回避の解がない場合はcanvasを拡大するか明示診断、黙ってedgeを落とさない。
- SCC・back edge・self loop・同rank・skip・多数lane・境界イベント・複数のラベル。決定論的、SSR一致、交差点が合流と見えない。複数図のDOM ID衝突なし。
- 320/390/768/1280px、狭いsidecar相当、light/dark、長い日本語/英語、RTLは最低限読み順・矢印の方向をテスト（完全ローカライズは別計画）。スクリーンショットを保存し、実際に読めることをレビュー。DOM snapshotのみで合格としない。
- キーボード/フォーカス、スクリーンリーダー用の表、印刷、reduced motion、static rendererのescape/悪意文字列。外部通信がないこと。
- 既存のuserscript生成物を同期、pnpm typecheck/test/build、commitlint、demo deployを通す。失敗をチェック緩和で回避しない。

### 数値・差分・履歴

- 直列、並列AND、同率最長経路の手計算。XOR/OR/loop/未知/比較不能では理由付き非対応。分位点の合成を拒否。
- 実測・仮定・予測の区別、rate母数0、欠損、異期間/単位/母集団、分岐確率の部分観測、コスト通貨。
- revisionの対応、削除/追加/変更、同名異ID、同ID異scope、明示mapping。差分表示が意味のない位置変更を業務変更としない。
- traceの時刻同値/欠落、部分順序、unknown event、観測されていないedgeを光らせない、別ケース/別版の混入禁止。
- synthetic fixtureだけで外部の分析アプリを模したBun producerと静的/React consumerを検証。ホスト採用時にはホストの実際の権限・データ契約・レポート出力を別途テスト。

### 性能予算

暫定目標は一般的な20node/40edgeで初期layout 100ms以内、View切替100ms以内（基準環境・測定方法を記録）。上限内の入力でも最悪時のroute探索回数、SCC、DOM要素数、label計算を制限する。予算超過時は意味的な表/警告へフォールバックし、一部のedgeだけを無言で描画しない。数値は設計目標であり実測値ではない。

## 5. 設計レビューの判断点

- 全体の責務分離・公開契約に同意できるか。分析アプリの正本を二重化しない。
- participant/laneの粒度、partialの診断と完成モデルの厳格さ、根拠参照の汎用性。
- 既存geometryの共通化をP2でどこまで行うか。追加依存は実測後。
- 静的出力の同一IR化、Bunでの利用、公開Schemaの配布方法。
- P5–P7のanalysis/diff/trace/what-ifの範囲を評価し、v1をワークフロー実行エンジンへ膨らませない。

この設計PRは文書と合成例だけ。コンポーネントの実装・テスト・他リポジトリへの導入は上記PRで行う。
