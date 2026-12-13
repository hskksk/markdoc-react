# 業務プロセスの意味モデルと可視化基盤

Status: Proposed — 設計レビュー用。実装済みの機能を示すものではない。

## 目的

業務プロセスを図形の集合としてではなく、主体・活動・イベント・実行順序・判断・情報の入出力・制約からなる意味モデルとして記述する。同じモデルをスイムレーン、データ生成、根拠、分析、変更差分、実際の経路といった異なる観点で読めるようにする。外部の分析エージェントが生成したモデルを、Reactを利用しない環境でも検証できることを必須とする。

本提案は [宣言的可視化基盤](../declarative-visualization.md) と [描画品質改善](../article-visual-layout-quality.md) の上に積む。既存の表現の置換ではなく、業務の意味を保持する新しい契約を追加し、共通化できる描画・入力検証・数式評価だけを再利用する。

## 責務の境界

~~~mermaid
flowchart LR
  A["外部の業務分析・復元エージェント"] --> B["ProcessModel + evidence refs"]
  A --> C["観測指標・実行履歴・比較版"]
  B --> D["headless schema / validation"]
  C --> D
  D --> E["純粋な view projection / layout"]
  E --> F["React DOM / SVG"]
  E --> G["静的 HTML / SVG / 表"]
  F --> H["React host / Markdoc"]
  G --> I["非 React レポート"]
  F -. "選択された参照 ID（host callback）" .-> H
~~~

| 責務 | 外部分析アプリ | markdoc-react |
| --- | --- | --- |
| スキーマ・実データ調査、業務の復元、仮説・検証・反証 | 正本 | 実行しない |
| データセットの版管理、証拠保管、アクセス権、訂正 | 正本 | 受け取った版付き参照を表示 |
| 業務プロセスの表現契約 | 生成・消費 | 公開schema・型・検証の正本 |
| 構造・指標・根拠の可視化 | Viewを選ぶ | 決定論的に投影・配置・描画 |
| 実績指標や経路頻度の集計、ログからのプロセスマイニング | 計測・検証 | 提供された値と母集団を忠実に表示 |
| クリティカルパス等の限定的な構造計算 | 必要に応じ呼び出す | 明示した条件内の純粋関数だけ |
| シミュレーション | 任意の外部実行器 | 既存modelで表せる数式、または外部結果を表示 |

分析のためのSQL、DB接続、LLM、推論ルール、ワークフローの実行、ログ収集、台帳、権限、編集・保存機構はライブラリに持たせない。分析アプリの非公開スキーマ、実データ、証拠の生の内容は公開リポジトリのfixtureに入れない。

## 既存コンポーネントとの関係

| 既存 | 使い続ける対象 | 今回の利用・拡張 |
| --- | --- | --- |
| visual flow / cycle | 一般的な依存・因果・循環 | ノードbounds、SCC、DAG順位付け、経路計算を内部共通化。既存型は不変 |
| visual interaction / sequence / hierarchy | メッセージ、順序、包含の簡潔な説明 | ラベル折返し・矢印・ツリー等の描画部品を再利用。業務モデルをこれらの型へ無理に押し込まない |
| visual bottleneck / heatmap / comparison | 一般的な指標比較 | 正規化済み分析結果を既存rendererへ投影可能にする。業務固有の制約はprocess側 |
| graphics | 任意の図形構成 | bounds、port、route、marker、themeを共有。process固有の図形を受け取る汎用primitiveのみ必要に応じ拡張 |
| model | 制限付き数式、入力、感度分析 | 仮想パラメータの再計算を既存エンジンに委譲。業務グラフを数式DSLに変換する万能機構は作らない |
| chart / graph / diagram (D2, Mermaid等) | 汎用の数値図、既存図面や外部言語 | そのまま利用可能。D2の互換出力はアダプターで、D2から意味モデルへの逆変換は保証しない |
| Tabs / Details / SectionVisual | 表示切替、展開、sidecar | 既存UIパターンを利用し、同じ意味モデルから投影。sidecar契約を壊さない |

新規の公開UIは ProcessView を中心とし、ProcessDiagram、ProcessDataView、ProcessEvidenceView、ProcessAnalysisView、ProcessDiffView、ProcessTraceView は同一モデルを読む小さなViewとする。既存の汎用図と重複する公開タグを各View用に追加しない。タグは process の一つだけ。目的が一般的なflowなら引き続き visual を使う。

## 設計文書

- [意味モデル・契約](model-contract.md): バージョン、識別子、構造、証拠、検証。
- [View・レイアウト設計](views.md): 各ViewのUX、接続・配置、分析表示。
- [実装計画・受け入れ](implementation.md): 共有化、公開API、段階的PR、互換性、テスト。
- [合成サンプル](examples/order-process.v1.json): 外部データに依存しない受注業務。

BPMNを参考にするが、BPMN XML互換や実行可能性の完全検証を約束しない。特にデータから復元した不完全なモデルを正直に表示することを重視する。設計上の業務モデルと観測された経路を区別する。
