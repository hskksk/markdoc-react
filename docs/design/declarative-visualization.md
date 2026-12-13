# 宣言的なドキュメント可視化基盤の設計

Status: Proposed（設計レビュー用。未実装）

## 1. 目的・完成像

Markdoc本文に、意味構造の図、自由な概念図、操作可能な数理モデルを埋め込めるようにする。作者（人間・LLM）は実行コードではなく、バージョン付きの構造化データを書く。読者は文章の局所的な関係を理解し、仮定を変えて結果を確かめられる。図は本文の補助であり、本文にない事実を付け加えない。

- Level 1: visual — 意味構造の選択と自動レイアウト
- Level 2: graphics — レイアウトと図形の合成
- Level 3: model — パラメータ・数式・出力からなる対話的モデル

三層は段階的に使える独立した公開契約であり、すべての描画を単一IRに変換することは要求しない。既存 diagram / chart / graph / math / tabs / details、treemap、minimap はそのまま維持する。Markdown表も引き続き第一選択とする。

非目標: 任意HTML/JS/Reactの実行、ネットワーク・外部データ取得、LLMの実行時呼び出し、WYSIWYG編集、汎用プログラミング環境、予測の科学的妥当性の自動保証。

## 2. 現状・移管方針

独立リポジトリの main には Markdoc schema、Chart/Graph/Diagram、adapter注入、server entry、GitHub userscript、demo があるが、Article Visual Engine は存在しない。一方 podcaster の packages/markdoc-react（workspace 0.7.0）には section-visual/、parse-v1、ArticleVisualView、SectionVisual、flowLayers、article-visual-board.css、対応テスト、./section-visual server-safe export がある。

参照: [既存仕様](https://github.com/hskksk/podcaster/blob/73949924cc0c123afe6f252e352ed3ce6592e333/docs/architecture/article-section-visuals.md)、[移管元](https://github.com/hskksk/podcaster/tree/73949924cc0c123afe6f252e352ed3ce6592e333/packages/markdoc-react)。

独立リポジトリを共通API・schema・rendererの正本とする提案。まず移管元の変更を精査して必要部分を移植し、既存の独立版userscript・demo・React 18 peer互換、Node >=20、adapter APIを保持する。podcaster固有のsidecar読込、見出しID付与、SHA検査、ページレイアウトは移管しない。移管元の treemap 変更など無関係な差分は別途扱う。既存 v1 の仕様・CSS・export・テストを互換維持する。workspaceを即時削除せず、公開版または同期済みworkspaceへ切り替えた後に統合検証する。

## 3. 公開API・処理系

~~~text
Markdoc source / sidecar payload
  -> Markdoc parse, tag transform, resolveBlockSource
  -> JSON decode + strict versioned validation (server-safe)
  -> serializable props (no React instances, functions, classes)
  -> builtinComponents / host registry
  -> Visual / Graphics / Model
  -> React DOM + SVG + CSS variables
~~~

タグは独立ブロックとして記述し、v1では単一の JSON fenced body を正規形式とする。図の alt は必須（model も同じ）。本文内の位置は作者が決定する。fence の処理規則は既存 fenceTags policy を尊重し、JSON本文内の文字列をMarkdocとして再処理しない。

~~~mdoc
{% visual engine="article-visual" version="1" alt="入力を検証して出力する流れ" %}
```json
{
  "type":"flow",
  "title":"検証を通過した入力だけを出力する",
  "nodes":[
    {"id":"input","label":"入力"},
    {"id":"check","label":"検証","emphasis":true},
    {"id":"output","label":"出力"}
  ],
  "edges":[{"from":"input","to":"check"},{"from":"check","to":"output"}]
}
```
{% /visual %}
~~~

visual は engine 属性と version を既存 SectionVisualEnvelope の engine / engineVersion に対応させる。graphics / model はそれぞれ専用 version 属性を持つ。全タグで version は明示する。schema は tags.ts に登録、transform は正規化済み plain object を返す。公開する parseVisualSpec / parseGraphicsSpec / parseModelSpec は判別可能な Result（ok, spec または issues: path/code/message）を返す。既存 parseArticleVisualSpecV1 / validateArticleVisualSpecV1 は維持する。新規parserを /server から、既存 ./section-visual を互換exportとして公開。client entry から三コンポーネントと型を公開し builtinComponents に登録する。MarkdocView と RSC 手動レンダリング双方をサポートする。

エラー時: CIのstrict検査は不正な新タグを失敗とする。通常の読書画面は局所的に alt + 短いエラー説明にフォールバックし、記事全体は表示する。未知のversionは推測して描画しない。デバッグ時以外は生の内部エラーや巨大なpayloadを表示しない。

## 4. Level 1: Semantic Visualization

既存 article-visual v1 は凍結互換: cards, sequence (steps/timeline/funnel), interaction, comparison, pros_cons, hierarchy, flow (DAGのみ), matrix, chart (bar/line/donut)。既存 schema の件数・文字数・強調数制限を保つ。v2 は v1 の有効データを受理する加法的な仕様とし、v1 の描画・検証は変えない。v2 追加型の公開契約を次に定義する（例は payload の抜粋、共通 title/任意caption は省略）。

| type | 主なpayload | レイアウト・意味 |
| --- | --- | --- |
| cycle | nodes: [{id,label,detail?}], edges: [{from,to,label?,polarity?}] | 有向サイクル、枝や複数ループも可。polarity は + / - / unknown。因果の符号と色を区別 |
| distribution | axisLabel, unit?, series: [{label, points:[{value,density}]}], basis | 共通横軸・縦軸の分布比較。basis は illustrative / observed / modeled。概念図の疑似データは明示 |
| bottleneck | stages: [{id,label,capacity,required}], unit | capacity/required の最小値を表示。required > 0。最小工程を同率含め強調 |
| layers | layers: [{label,detail?,items:[{label,detail?}]}] | 記載順の積層、上下関係を明示。色で順位を暗示しない |
| heatmap | rows:[{id,label}], columns:[{id,label}], cells:[{row,column,value}], scale | 数値または順序カテゴリ。欠損は null、凡例とセル値を表示 |
| decomposition | total:{label,value?}, parts:[{label,value?,children?}], mode, unit? | mode structure は構成、quantitative は非負値・親子和を検証。残差は明示 |

cycle の初期実装は決定論的SCC分解（強連結成分）、成分間DAGを層配置、成分内は円形/折り返し、戻り辺を分離。自己ループ・双方向辺・ラベル衝突をテスト。flow v1 に循環を押し込まない。分布は共通の尺度を使用し、密度なら負値不可、値順序は厳密増加。積分を1とみなす場合は検証または正規化方法を明示する。heatmap のカテゴリ順序と数値レンジは明示し、欠損をゼロと扱わない。decomposition は定量と概念を混同しない。

拡張候補: 連続値の scatter（既存matrixの四象限と別）、metric group（複数KPI）、network comparison。MVPで必須の6型を作った後、fixturesで必要性を評価する。数値チャートが主目的なら既存 chart を優先する。

## 5. Level 2: Graphics DSL

意味テンプレートだけで表現できない図のための安全な scene tree。SVGそのものを公開入力にせず、明示的なプリミティブを用意する。Level 1 の座標・CSS禁止は維持し、このエンジンだけに局所座標を許可する。

~~~mdoc
{% graphics version="1" alt="二つの箱を矢印でつなぐ" %}
```json
{
  "viewBox":[0,0,320,100],
  "elements":[
    {"type":"rect","id":"a","x":10,"y":20,"width":120,"height":60,"tone":"primary"},
    {"type":"text","x":70,"y":50,"align":"center","text":"入力"},
    {"type":"rect","id":"b","x":190,"y":20,"width":120,"height":60,"tone":"neutral"},
    {"type":"text","x":250,"y":50,"align":"center","text":"出力"},
    {"type":"arrow","from":"a","to":"b"}
  ]
}
```
{% /graphics %}
~~~

### 5.1 scene schema

root: viewBox=[minX,minY,width,height]（正の幅・高さ）、elements: Node[]、title?、caption?。Node は type を discriminator とする closed union。共通: id?（scene内一意）、tone?（neutral/primary/accent/success/warning/danger/muted）、opacity? (0..1)、必要な型のみ bounds。色はテーマトークンで解決し、raw CSSは不可。

| type | 主要フィールド |
| --- | --- |
| rect | x,y,width,height,radius? |
| circle | cx,cy,r |
| line | x1,y1,x2,y2,strokeWidth?,dash? |
| arrow | from,to（ID参照）または始終点、label?, route? (straight/orthogonal/curve) |
| path | commands: M/L/Q/C/Z の数値配列。raw path文字列を許す場合も同じ文法へ正規化 |
| text | x,y,text,align?,size? (xs/sm/md/lg),weight?,maxWidth? |
| group | x?,y?,children |
| axis | x,y,length,orientation,domain,ticks?,unit? |
| row,column,grid,stack | x?,y?,width?,height?,gap?,padding?,align?,children、gridのみcolumns |

自動配置の子はローカル原点基準。shape の intrinsic bounds または明示サイズを用い、row/column は順序方向、grid は行優先、stack は重ね合わせ。text は文字折返し（日本語含む）、明示最大幅、行高を用いて近似測定する。SSRとhydration初回の出力は同じ。必要ならフォント読込後の測定で調整するが、循環レイアウトを許さない。アンカーは全ノード配置後に解決し、ID参照は同一scene内、group変換を反映、矩形・円周の境界を接続する。arrow を最後に描くかどうかは scene order を尊重する。

### 5.2 描画・合成

- graphics の全体を1つの responsive SVG とする。必要に応じ読みやすさのため横スクロール/拡大、代替テキストを提供。座標を画面pxとして固定しない。
- layout と描画を純粋関数に分け、layout結果のboundsをテストする。
- rendererの所有する marker / clip ID は useId 等でインスタンスごとに名前空間化。ユーザーIDをDOM IDとして直接挿入しない。
- raw SVG/HTML、foreignObject、script、style、イベント属性、外部画像、href、url()、任意CSS、アニメーションコードを受理しない。
- 必要な描画primitiveを共有するが、既存ArticleVisualViewを一括リライトしない。

## 6. Level 3: Interactive Model DSL

数値変数と依存関係、制限された式、表示方法を記述する。表示される初期値と計算結果が本文の例と整合すること。仮想モデルは仮想と明記。

~~~mdoc
{% model version="1" alt="価格と利用量から売上を計算するモデル" %}
```json
{
  "title":"単価と利用量の関係",
  "caption":"説明用の仮定。市場の実測値ではない。",
  "parameters":[
    {"id":"price","label":"単価","default":10,"min":1,"max":20,"step":1},
    {"id":"quantity","label":"利用量","default":100,"min":0,"max":200,"step":10}
  ],
  "computed":{"revenue":"price * quantity"},
  "outputs":[
    {"type":"metric","label":"売上","value":"revenue","format":{"decimals":0,"suffix":"円"}}
  ]
}
```
{% /model %}
~~~

### 6.1 入出力契約

parameters: id, label, default, min, max, step, control? (slider/number), unit?, description?。有限の数値、min<=default<=max、step>0、step格子を検証。入力変更は範囲内に制限し、小数の丸めを統一する。初期値・リセットはschemaのdefault。computed は id -> expression の辞書。IDは ASCII identifier、予約語/関数名/prototype関連名を禁止。parametersとcomputedのIDは重複不可。依存をASTから取り出し、未知参照・循環を検出してトポロジカル評価。

outputs は以下の union。数値は変数ID参照または有限定数に限定。format は decimals 0..6、prefix/suffix、percent表示等の構造化指定とし、任意フォーマットコードを使わない。

| type | フィールド | 用途 |
| --- | --- | --- |
| metric | label,value,format? | 指標 |
| stackedBar | values,labels,unit?,normalize? | 構成比・所得の配分。負値を拒否、合計0は未定義表示 |
| bar | values,labels,unit?,domain? | 工程能力、比較 |
| table | columns,rows（labelと値参照） | 正確な数値 |
| curve | parameter,series:[{label,value}],samples,domain?,unit? | 指定parameterを範囲内で走査し派生値を評価 |

curve は現在の他のパラメータを固定し、指定変数だけを変化させる。軸・凡例・現在位置を明示する。未定義点は線を切る。単位が異なる値を一軸に混ぜない。

### 6.2 式言語

数値リテラル、変数名、括弧、単項 +/-、二項 + - * / ^、許可関数 min/max/abs/sqrt/log/exp/pow/round/floor/ceil を初期仕様とする。^ はべき乗、右結合、単項符号より強い結合。関数のarityを検査。Pratt parser等でASTを構築し、許可された演算だけ評価する。eval、Function、JS interpreter、動的property access、配列/オブジェクト、代入、ループ、再帰、ユーザー定義関数、I/Oは禁止。有限IEEE754数値に限定し、ゼロ除算、定義域外、overflow は型付きinvalid result。依存先もinvalidとして伝播し、画面には「算出不可」と理由を表示する。表示値を丸めても内部計算値は丸めない。

確率モデルは独立性等の前提をcaptionに書く。所得モデルは母集団の分母とゼロ所得を扱う。需要弾力性モデルは弾力性一定を明記。v1 は静的依存DAGの再計算で、時間発展・確率サンプリングは将来の別versionとする。

### 6.3 React実装

ModelView 内で parameter state をインスタンスごとに管理。useMemoで派生値を再計算、重いcurveは予算内でdebounce等を検討。初期値はSSRでも評価して表示し、hydration後に入力操作可能。フォームlabel、キーボード操作、値表示、aria-live（頻繁な通知を抑制）、reset、表による代替を用意。URL、localStorage、共有状態には保存しない。複数モデルが互いに干渉しない。

## 7. 安全性・品質・上限

入力は信頼しない。JSON parse の前にUTF-8サイズ上限を検査し、strict allowlist schemaで未知キー、型不一致、非有限値、prototype汚染用キーを全階層で拒否。外部ライブラリのHTML生成は既存adapterの信頼境界に従う。新規engineはネットワークアクセス無し、React text node/SVG要素のみ。CSP unsafe-eval不要。動的なstyleは検証済み数値・固定トークンのみ。

初期上限（fixtureと性能測定で調整し、変更は明示）: 1ブロック64 KiB、ネスト8、graphicsノード200、pathコマンド500/scene、座標絶対値100000、テキスト240文字/項目、visual v2ノード40/edge80（型固有のより小さい上限あり）、分布系列6/点300、model parameters 16/computed 32/outputs 12、式512文字/AST128ノード/深さ16、curve 200サンプル/全curve合計600、評価budget 500万AST訪問/更新。上限超過は明示エラー。複数ブロックのページ全体予算はホストと相談。

CSSは既存markdoc.css + semantic variables。dark/light両方でコントラスト、色以外のラベル/形で区別、reduced-motion尊重、320px幅と広い画面、長い日本語・英語を検証。描画は決定論的、数値の出典/概念データの区別、軸・単位、alt（図の要旨を説明）を維持する。

## 8. ソース配置・実装順

~~~text
src/config/tags.ts
src/components/{Visual,Graphics,Model}.tsx
src/section-visual/       # v1移管、v2 schema/renderer
src/graphics/{schema,parse,layout,render}.ts(x)
src/model/{schema,parse,expression,dependency,evaluate,ModelView}.ts(x)
src/visualization/       # theme、共有primitive（必要に応じて）
src/server.ts, src/index.ts, src/markdoc.css
demo/src/                # 全種類のカタログ
src/__tests__/            # parser、layout、model、SSR、統合
~~~

| Phase | 内容 | 完了条件 |
| --- | --- | --- |
| 1 | Article Visual v1移管、visualタグ、exports/CSS/demo | 既存sidecar fixtureとinline同一payloadが描画でき、既存タグ非回帰 |
| 2 | v2の6種 | 全種の正常/異常fixture、循環・長文・欠損・同率検証 |
| 3 | graphics | 全primitive、自動配置、ID接続、合成図、入力制限 |
| 4 | model | 式評価、依存DAG、5出力、reset、未定義時の安全な描画 |
| 5 | authoring contract | タグ選択ガイド、正例/失敗例、機械検証と図解品質のrubric、demo |
| 6 | downstream adoption | podcaster統合と代表ノートでの検証、互換性確認 |

各Phaseは独立PRにできる。v1移管前にv2機能を本番利用しない。文書の版とnpm版を混同しない。実装PRはfeat conventional commits、breaking changesがあれば明示。既存release設定ではdocs commitもpatch release対象となる点に注意。既存AGENTSのmerge/rebase規約に従う。

## 9. 検証・受け入れ

- pnpm test / pnpm typecheck / pnpm build（userscript生成も含む）。/server entry にReact client code・DOM依存が入らないこと。
- 正常・異常のJSON fixturesをparser、Markdoc transform、描画、CIで共有。strict validationとruntime fallbackの両方をテスト。
- 既存v1 sidecarの代表/全型fixtureと既存chart/graph/diagramの非回帰。古い文書と未知versionの扱いを確認。
- model: 手計算の期待値、演算結合順、循環・未知参照・ゼロ除算・非有限値、reset、2インスタンス独立、curveのサンプル数・予算、悪意ある式拒否。
- graphics: ID重複/不明、group変換、bounds、長いラベル、未知属性、巨大payload、外部参照拒否。
- demo: semantic各15種、graphics全primitive/合成例、model少なくとも価格弾力性・ボトルネック・希少事故の試験回数・分配・採算・複利の6例。デスクトップ/モバイル、dark/light、SSR→hydration、キーボードを確認。既存userscriptは対応範囲を明記し、adapter未注入でも新しい自前engineが表示されること。
- 性能の暫定目標: 上限内の一般的なfixtureで操作後100ms以内を目指す（基準端末を実装時に記録し、未達時は上限調整/計算分割）。実測するまで達成を主張しない。

## 10. 作者向け契約

本文に必要な情報だけを可視化する。正確な値は表、一般的なグラフは既存chart、因果・分類・比較はvisual、既存型で表せない合成図はgraphics、読者が仮定を変える意味があるときだけmodel。図にない関係を暗示する位置や色を避ける。観測値・仮定・予測を区別し、出典、単位、前提を本文とcaptionに残す。生成するAIに描画コードを作らせない。

実装後、公開仕様・JSON Schemaまたは同等の機械可読contract・fixture・READMEを揃える。サイト固有のAgent Skillはpodcaster/knowledges側の運用と接続し、schemaの正本はここに置く。

## 11. 設計レビューで決める事項

- workspace版と独立版の共通化方法（移管時の差分監査、配布方法、リリース版の選択）。
- 自動配置の精度と最小対応範囲、v2追加型の上限の妥当性。
- 既存adapterによる外部リソース取得の防止をホストでどう実施するか（新タグは外部参照禁止）。
- model式言語・数値精度・性能予算。v1は金融/安全上の判断に対する保証を提供しない。
- 後続の実装・検証PRで確定するAPIについて、実装前の本書を既成機能として扱わない。

## 12. 業務プロセスへの拡張（別提案）

業務プロセスの意味モデルと複数のViewは [Business Process設計](business-process/README.md) を参照する。既存3層の公開契約を維持し、共通のgeometry・検証・数式評価を再利用する。業務の推論・計測・証拠保存は外部の分析アプリの責務とする。
