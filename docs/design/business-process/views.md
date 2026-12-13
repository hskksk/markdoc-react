# View・自動配置・相互作用の設計

[設計の入口](README.md) · [意味モデル](model-contract.md) · [実装](implementation.md)

## 1. 一つのモデルから複数の投影

Viewはモデルを変更しない。選択・展開・フィルタ・拡大などはインスタンス内の一時状態。別Viewに切り替えても選択された要素IDを保持し、見えない場合は選択状態を明示して解除できる。URLやstorageへ自動保存しない。ホストはcontrolled propsで状態と参照解決を受け持てる。

| View | 表現 | 操作 |
| --- | --- | --- |
| ProcessDiagram | participant/pool、lane、task、event、gateway、handoff、loop、exception | 経路選択、ノード詳細、サブプロセス展開、zoom/pan、向き切替 |
| ProcessDataView | 同じ業務図にデータ操作chip、またはデータ中心の双方向参照図 | read/write種別、data選択、関連taskハイライト |
| ProcessEvidenceView | 同じ業務図に確信度・出典状態、根拠一覧 | 根拠・状態絞り込み、根拠パネル、未確認箇所 |
| ProcessAnalysisView | 実績/仮定の指標、時間・コスト・件数・滞留・能力・自動化余地のoverlay | measure/statistic/scopeの選択、比較可能なもののみ共通scale |
| ProcessDiffView | 版・AS-IS/TO-BEの並列、対応する差分 | 同期選択、追加/削除/変更、根拠・測定範囲の差 |
| ProcessTraceView | 観測ケースの部分順序とモデル上の経路 | case選択、イベント単位の移動、未対応イベントと不足情報 |

各Viewに専用タグや別個の意味モデルを作らない。簡易な読書用途ではProcessViewが利用可能なViewだけを選択肢にする。入力のないAnalysis/Diff/Traceを灰色の空パネルにしない。指定initialが利用不可ならprocessへ戻し理由を表示。文書内に埋め込むUIは読み物を圧迫しない。アプリでは全画面レイアウトをホストが提供可能。

### 公開React API（提案）

~~~ts
type ProcessSelection = { side: 'current'|'baseline'; element: ElementRef }
type ProcessViewState = {
  view: ViewOptions['initial']; graphId: Id
  selection?: ProcessSelection; expanded?: Id[]
  orientation?: 'top-down'|'left-right'
  highlightedEdgeIds?: Id[]
}
type ProcessViewProps = {
  document: ProcessDocumentV1; alt: string
  theme?: 'light'|'dark'
  state?: ProcessViewState; defaultState?: Partial<ProcessViewState>
  onStateChange?: (state:ProcessViewState)=>void
  onEvidenceSelect?: (ref:EvidenceRef, model:ScopeRef)=>void
  onElementSelect?: (selection:ProcessSelection)=>void
}
~~~

直接Reactで使う場合もvalidation済み入力を受ける。untrusted propsは安全に検証するwrapperを用意。文書内payloadにはcallback、URL、DOM id、CSS、座標を入れない。onEvidenceSelectは外部の根拠を取得する命令ではない。アクセス制御・解決・詳細の表示はホスト。callbackがなくてもsanitized summaryとIDが読める。View切替はTabs/Detailsと共通のキーボード・フォーカス処理を再利用し、Markdocのrendererに分析APIを注入しない。

## 2. スイムレーンと形状

~~~mermaid
flowchart TB
  subgraph customer["依頼者"]
    A((開始)) --> B[依頼を提出]
    F[結果を確認] --> G((終了))
  end
  subgraph service["受付・業務システム"]
    C[内容を検証] --> D{適合?}
    E[結果を登録]
  end
  subgraph reviewer["審査担当"]
    H[人が審査] --> I{承認?}
  end
  B --> C
  D -->|適合| E
  D -->|要審査| H
  I -->|承認| E
  I -->|差戻し| B
  E --> F
~~~

上図はレーン配置の概念例（単一participantの3役割）。実装はMermaidのスクリーンショットを貼り付けるのではなく、意味モデルのedgeから経路を計算する。

| 要素 | 形状 / 記号 |
| --- | --- |
| task | 角丸矩形、実行種別の小さなアイコンと文字。verificationやwaitは目的の補助ラベル |
| event | startは細円、endは太円、intermediateは二重円、boundaryは付着円。trigger文字/アイコン |
| gateway | 菱形にXOR × / AND + / OR ○ / event記号 / unknown ? |
| subprocess | 角丸矩形と展開ボタン。展開は詳細graphへのドリルダウン（v1）、inline展開は後続 |
| sequence | 実線・矢印、条件ラベル、default表示 |
| message | 破線・矢印、participant間のやり取り |
| boundary/attachment | task境界にイベント。そこから出る例外sequenceは線の種類とラベルで区別 |
| data object / store | 文書形・円筒等。入出力線は点線、操作名のラベル |

形状は意味、強調色は選択中や分析overlayに使用する。実行主体と確信度を同じ塗り色に割り当てない。確信度はbadge/短いラベル（高・中・低・不明）、根拠状態はテキスト/アイコンで示し、色は補助にする。警告やunknownを通常の状態に溶け込ませない。既存テーマトークンの上にprocess用の少数のsemantic CSS変数を定義する。任意色のpayload指定なし。

## 3. 配置アルゴリズム

現状のArticle Visual v1のDAG layoutはノードサイズ・rank・port・経路を計算するが、laneやcycle制約を持たない。これをprocessの実行順にそのまま流用するとループを落とすため、レイアウト制約は別に持つ。共通化するのは純粋な幾何学処理（wrapLabel、bounds、shape intersection、port assignment、orthogonal routing、label collision、SCC等）であり、公開visual schemaの変更は不要。

1. graphIdでサブプロセスを選び、全node・edge・laneを保持。participant順・lane順は作者配列順を尊重。空laneも意味があれば表示。
2. sequenceのみでSCCを計算し、成分間をDAGとしてtopological rankを決定。成分内部は決定論的な順序（入口、作者順、ID）とfeedback edge用のgutterを決める。循環のためrankを付けることとedgeを逆向きにすることは別。すべての方向を保持。
3. lane内のnodeをrank順に配置。同rank同laneの複数nodeにはsubslotを割り当て、ラベルの折返し・詳細・gateway形状・annotation badgeを含むboundsからlane幅とrank高さを決定。messageはrank計算に使用しない。
4. 実際の図形境界にportを配置。矩形、円、菱形の境界交点を計算し、arrow tipを境界に合わせる。boundary eventは付着先の辺に配置し、その円からルートを開始。ルートは障害物を避ける直交経路、同rank・skip・feedback・self loop・cross-laneには専用track/gutter。pool境界はmessageのみが交差。
5. ラベルは経路上の空き領域を選ぶ。衝突時は参照番号とlegendへ退避。各edgeを別々に追跡可能にし、重なる線を分離する。交差は必要ならbridge表現または間隔を空け、交点を合流と誤認させない。任意グラフの無交差は保証できないため、実現不能なら図の領域を拡げる。edgeを消したり架空のgatewayを足したりしない。
6. データchipや選択overlayの有無でnodeの位置が激しく変わらないようにする。overlayが寸法を変えるときは同じgeometry engineを再計算し、scroll anchor/selectionを保持。data-centric viewは別投影なので専用の配置制約を用いる。
7. ViewBox/scroll領域に全要素・ラベル・markerを収める。十分な文字サイズ、長い日本語・英語の折返し、320px幅では横スクロール/概要表、keyboardで移動可能。SVGを無理に縮めない。SSRとhydration初期値は同じ。座標は意味モデルへ書き戻さない。

Layout IR は graphに閉じた plain object: lanes/pools, shapes（elementRef, bounds, ports, labelLines, token）, routes（edgeId, points, labelBounds, markerKind）, extent, diagnostics。データや根拠の意味は参照IDで保持し、描画primitiveに埋め込まない。SVGと静的HTMLは同じIRから生成する。既存graphics DSLと共通描画部品を使える場合は利用するが、公開GraphicsSpecへ変換することを必須にしない。

## 4. 経路・データ・根拠の操作

経路ハイライトはユーザーが明示選択した連結edge列、またはホストが渡したedgeIdsだけを対象とする。ループ上で有限の選択に制限。XORでは選択した枝、ANDでは全枝を示す場合に単一線形経路と呼ばない。ORの選択組合せやイベント競合を自動推定しない。表示上のハイライトは実行可能性の証明ではない。

データViewでは、task横のoperation chipからdata detailへ、data一覧から関係するtaskへ移動できる。read、create/update/delete、none/unknownを区別する。複数工程が同じ記録を参照しているだけで、工程間の因果や制御順序を追加しない。tableの同一IDを再利用し、名称一致で統合しない。data storeのデータ粒度やsource-of-recordは受け取った属性として表示する。

EvidenceViewは要素（node/edge/touchpoint/rule）単位の根拠を表示。参照先のrevisionとstatusを保持し、未提示・反証・古い根拠を目立たせる。ホストcallbackからアクセス可能な根拠詳細を開けるが、ライブラリ自体は取得しない。

## 5. 数値・差分・実行履歴

AnalysisViewは提供されたmeasure、単位、統計量、母集団・期間、basis、欠損を同時表示する。同じ単位・母集団・期間・統計量だけを比較する。時間overlayは実作業と待機を区別し、両者の和が総所要時間になるのは逐次実行の単一路で重複がない場合だけ。並列・手戻り・分岐確率・待ち行列があるときは単純和をリードタイムと呼ばない。能力の最小値も全工程を一度ずつ通る同一単位の直列系など前提を満たした場合だけ「ボトルネック」と呼ぶ。それ以外は観測された滞留・稼働率・処理能力を個別表示する。

限定的な構造計算として、指定したacyclicな単一実行サブグラフ・全taskに同種の非負duration・明示AND/sequenceのみ・単一開始/終了・外部待ちなし、という条件で最長経路（同率を含む）を返せる。XOR/OR/event gateway、cycle、boundary event、未知値、scope混在、観測meanの合成によるp95等は非対応と理由を返す。これは理想化した計画値であり実績の分位点ではない。確率的分岐・待ち行列・資源制約・離散事象シミュレーションは外部。数式で表せるwhat-ifのみ既存modelのschema/評価/UIを利用し、同一入力からoverlay用MetricSet（basis=scenario）を生成する純粋adapterを別PRで追加可能。実績値を上書きしない。

DiffViewはsemantic IDと明示mappingで比較する。変更の種類は追加/削除、ラベル/説明、lane/実行種別、edge接続/条件、データ操作、制約/根拠、指標の差。比較版の根拠を現在版に結合しない。異なるrevisionで同じ要素に対応する位置を可能な限り維持し、比較のために架空edgeを作らない。差分は色だけでなく +/-/変更ラベルで表示。変化が未観測か設計上の提案かを明示する。異なるscopeの金額・時間を差し引かない。

TraceViewは受け取ったcaseの観測イベントを時刻/afterの部分順序で表示する。時刻同値・不明は同一群/順序不明。明示されたtraversedEdgeIdsだけハイライトし、missing mapping/unknown gapを残す。頻度や遷移確率は外部計測のMetricSetから描画。大規模event log処理やプロセスマイニングはしない。

## 6. アクセシビリティ・静的出力

図にはaltと、全node・edge・条件・data操作・根拠IDをたどれる意味的な代替表を用意する。キーボードの選択/フォーカス、aria-label、reduced-motion、色以外の区別、テーマのcontrastを検証。印刷では選択Viewと補助凡例/表を表示し、操作だけに情報を閉じ込めない。

Reactを使わないレポート向けに、純粋なlayout IRを使う静的SVG/HTML出力を提供する。初期表示と参照ID一覧をエスケープした文字列として出す。スクリプト、外部リソース、inline event、foreignObjectは使用しない。ホストの既存D2出力が必要なら別の純粋な一方向adapterで生成し、D2は表示派生物であって正本ではない。
