# Process semantic contract v1

[設計の入口](README.md) · [View](views.md) · [実装](implementation.md)

## 1. 正本の構造と識別子

意味モデルは単独の JSON 文書として持ち、Markdoc は埋め込み形式の一つとする。View固有の設定、観測指標、比較対象、ケース履歴を意味モデルのトポロジーから分ける。配列順は安定した表示上のtie-breakであり、実行順の意味を持たない。実行順は edge のみで表す。

以下の型は実装で生成するJSON Schemaと一緒に凍結する提案契約。すべて plain JSON、未知キー拒否、任意値をnullで代用しない。明記した nullable 数値以外は省略で未知を表す。IDは64文字以内のASCII opaque identifier（英数字、_、-、.、:、@、先頭英数字）、型ごとの集合内で一意。参照は種類とスコープを伴い、表示ラベルからIDを推定しない。モデルの版を越えて同じ意味の要素には安定IDを付ける。ID再利用による別物への変更は禁止するが、その判断は生成元の責務。

~~~ts
type Id = string
type Revision = string
type ScopeRef = { namespace: string; id: Id; revision: Revision }
type ElementRef =
  | { kind: 'participant'|'lane'|'graph'|'node'|'edge'|'data'|'touchpoint'|'rule'; id: Id }
type Confidence = 'high'|'medium'|'low'|'unknown'
type EvidenceStatus = 'supported'|'contradicted'|'untested'|'unavailable'|'stale'
type EvidenceRef = {
  id: Id
  source: ScopeRef // opaque reference, never a path or executable URL
  label: string
  kind: 'observation'|'inference'|'testimony'|'external'|'assumption'
  status: EvidenceStatus
  summary?: string // sanitized; no raw records required
}
type Annotation = {
  confidence: Confidence
  evidenceIds: Id[]
  note?: string
}
type Named = { id: Id; label: string; detail?: string; annotation?: Annotation }

type Participant = Named & {
  kind: 'organization'|'team'|'role'|'person'|'system'|'external'|'unknown'
}
type Lane = Named & { participantId: Id }
type Execution = 'human'|'system'|'ai'|'collaboration'|'unknown'
type EventTrigger = 'none'|'message'|'timer'|'error'|'signal'|'unknown'
type CommonNode = Named & { graphId: Id; laneId: Id }
type Node = CommonNode & (
  | { kind: 'task'; execution: Execution; purpose: 'work'|'decision'|'verification'|'wait'; ruleIds?: Id[] }
  | { kind: 'event'; phase: 'start'|'end'|'intermediate'|'boundary'; trigger: EventTrigger;
      attachedTo?: Id; interrupting?: boolean }
  | { kind: 'gateway'; gateway: 'xor'|'and'|'or'|'event'|'unknown'; direction: 'split'|'join';
      pairId?: Id }
  | { kind: 'subprocess'; childGraphId: Id; execution: Execution }
  | { kind: 'unknown' }
)
type Edge = Named & { graphId: Id; from: Id; to: Id } & (
  | { kind: 'sequence'; condition?: string; default?: boolean }
  | { kind: 'message' } // cross participant, not control-flow execution
)
type Graph = Named & { completeness: 'partial'|'declared-complete' }
type DataObject = Named & {
  kind: 'record'|'table'|'document'|'message'|'store'|'unknown'
  locator?: string // printable identifier, never fetched
  grain?: string // e.g. one row per order line; unknown if absent
}
type Touchpoint = {
  id: Id; nodeId: Id; operation: 'create'|'read'|'update'|'delete'|'none'|'unknown';
  dataId?: Id; label?: string; annotation?: Annotation
}
type Rule = Named & { statement: string; subjectIds: Id[] }
type ProcessModelV1 = {
  schemaVersion: 1
  identity: ScopeRef
  title: string; caption?: string
  basis: 'observed'|'inferred'|'declared'|'illustrative'|'proposed'
  scope: { description: string; asOf?: string; population?: string }
  rootGraphId: Id
  participants: Participant[]; lanes: Lane[]; graphs: Graph[]
  nodes: Node[]; edges: Edge[]
  dataObjects: DataObject[]; touchpoints: Touchpoint[]; rules: Rule[]
  evidence: EvidenceRef[]
}
~~~

全グラフをフラットに保存する。グラフ参照はモデル内。rootから到達できる包含木（共有subprocessはv2候補）、循環参照禁止。各nodeは一つのlane・graphに所属し、同一の役割に複数laneを割り当てることは可能。taskの実行主体と検証という目的を直交させる（AIによる検証も人による検証も可能）。複数主体で協働するtaskは責任laneを一つ選び、他主体は別taskやmessageとして記述する。責任不明のときはunknown laneを明示する。

Edgeのlabelは必須（Namedを共有、意味のないものは短いラベルを用いる）。sequenceは同一graph内・同一participantに属するlane間の制御の流れ。異なる組織・主体間で制御の継続が未確認の場合はmessageとし、暗黙の順序を付加しない。組織内の役割をlane、組織をparticipantとすれば通常の部門横断handoffがsequenceになる。messageは異なるparticipant間、同一graph内に限る。図の接続は実edgeに一対一対応する。メッセージは完了依存・同期を意味しない。条件は人が読む文章であり評価しない。

Touchpointは処理とデータの多対多関係で、sequenceと別の型。create/read/update/deleteはdataId必須。noneはdataId禁止、unknownは任意。noneを同一nodeの他のoperationと共存させない。touchpointがないことは不明（noneではない）。readはdataからnodeへ、create/update/deleteはnodeからdataへ。入出力操作と物理SQLの対応は外部の生成者が明示する。データの同一性を名称から推定しない。

## 2. 構造の厳密さと業務の不確実さ

- XOR split: 1入力・複数出力、一つの経路を選択。defaultは最大1。条件不明なら警告、推測しない。
- AND split/join: 全分岐を開始し対応する全分岐完了後に進む、と作者が宣言する。条件付きANDは禁止。
- OR split/join: 一つ以上の経路を選択、選択された経路だけを同期するという宣言。対応pairを要求する完成モードでも、条件の網羅性やデッドロック不在の証明は行わない。
- event split: 競合するイベントの選択。v1ではsplitのみ。条件の評価やタイマー実行はしない。
- boundary event: 同一graph/laneのtaskまたはsubprocessにattachedTo、interruptingを必須。sequenceのincomingは禁止（発火はattachmentから）。通常のsequenceとは異なる例外線を出す。intermediateは待機等を表す。startにincoming、endにoutgoingを付けない。
- gatewayのjoinは複数入力・1出力。pairIdを指定する場合は相互参照・同graph・同gateway種別・反対方向を検査する。対が不明なpartialは警告。一般のループ・分岐合流の実行可能性の証明は別問題。
- 循環は合法。開始・終了に到達しないSCC、孤立node、欠落の可能性を診断する。ループを削除してDAGとして表示してはいけない。
- partialの開始・終了欠如、未接続、未特定gateway等はwarning。declared-completeでは開始/終了が各participantの各graphに存在すること、境界イベント以外の到達性、gateway次数・pair（AND/OR）、終端へ至れない部分をerrorとする。これは構造検査であり業務の真実性・実行健全性の保証ではない。参照切れ、誤った型、スコープ違反、ID重複はどちらでもerror。

不確実な事実を埋めるためにノードや順序を発明しない。モデル全体のbasisと各要素のannotationは別。annotationがなければ「根拠未提示」、明示的unknownは「不明」と表示する。confidenceとstatusを分離し、矛盾・未検査・古い証拠をhighへ昇格させない。ライブラリは証拠の真偽を判定しない。矛盾する複数の証拠があれば両方を示す。未解決のevidenceIdはerror、外部sourceの解決不能はwarning（ホストによる解決がない場合も同じ）。

## 3. 分析・実績・比較は別オブジェクト

~~~ts
type MetricObservation = {
  id: Id; target: ElementRef | {kind:'process'; id: Id}
  measure: 'workDuration'|'waitDuration'|'elapsedDuration'|'cost'|'count'|
    'capacity'|'automationPotential'|'branchProbability'|'reworkRate'|'custom'
  label: string; value: number|null; unit: string
  basis: 'observed'|'estimated'|'illustrative'|'scenario'
  statistic: 'total'|'mean'|'median'|'p95'|'rate'|'point'
  scope: string; period?: {from:string;to:string}
  denominator?: number; sampleSize?: number; caseGrain?: string
  evidenceIds: Id[]; unknownReason?: string
}
type MetricSet = {
  model: ScopeRef; id: Id; observations: MetricObservation[]
}
type CaseTrace = {
  id: Id; model: ScopeRef; caseLabel: string
  completeness: 'partial'|'complete'
  events: {
    id: Id; nodeId?: Id; label: string; at?: string;
    // Explicit ordering constraints, not list position or tied timestamps.
    after?: Id[]; evidenceIds: Id[]
  }[]
  traversedEdgeIds?: Id[] // explicitly observed, never inferred from adjacent events
}
type Comparison = {
  mode: 'revision'|'as-is-to-be'
  baseline: ProcessModelV1
  mappings?: {before: ElementRef; after: ElementRef}[]
  note?: string
}
type ViewOptions = {
  initial: 'process'|'data'|'evidence'|'analysis'|'diff'|'trace'
  enabled?: ('process'|'data'|'evidence'|'analysis'|'diff'|'trace')[]
  orientation?: 'top-down'|'left-right'
  graphId?: Id; showConfidence?: boolean; showData?: boolean
}
type ProcessDocumentV1 = {
  model: ProcessModelV1
  metrics?: MetricSet[]
  traces?: CaseTrace[]
  comparison?: Comparison
  view?: ViewOptions
}
~~~

model参照はnamespace,id,revisionの完全一致。外部の分析が別スコープを比較したい場合も明示的なmappingが必要。revisionモードは同一namespace/idで別revision、同じIDの同種要素は自動対応可。AS-IS/TO-BEでは異なるIDでも明示対応を受理し、名前の類似では結ばない。mappingsは同種要素のみ、1対1をv1で許可する。統合・分割は追加/削除とnoteで示し、対応の多重性を将来拡張する。現在モデルとbaselineのevidenceId空間は別。差分から外部事実の訂正は行わない。

metricsは同一対象・measureでも母集団や期間、統計量が違えば別レコード。値なしはnull+理由を必須、0は実測の0。durationは秒(s)を正規単位、capacityは単位の明示、costは通貨コード、rate/probability/automationPotentialは0..1の比率、count/sampleSize/denominatorは非負整数。率のdenominatorは観測値の場合必須、denominator=0ならvalue=null。branchProbabilityはxorのsequence edgeのみに適用。条件付け・集計の母集団をscope/caseGrainで説明し、異なるscopeを合計しない。全出力が同じ母数で確定したXOR splitのみ確率の合計1を検査。未観測分岐を0にせず、確率は自動正規化しない。

TraceのatはISO 8601オフセット付き日時。時刻不明は省略、同時刻や未知時刻の順序を創作しない。after参照はtrace内イベントのDAG、時刻と矛盾した順序は診断。nodeIdなしは未対応の観測イベントとして表示する。traversedEdgeIdsは列挙された観測経路の集合的ハイライトに限り、訪問回数や順番は推定しない。実行再生は明示的なafterまたは異なる観測時刻による部分順序だけを利用し、部分的な経路を完全経路と表示しない。

## 4. 入力制限とAPI

64 KiBのMarkdocブロック、JSON深さ8（既存validation.tsに合わせる）。headless入力も同じUTF-8予算（値オブジェクトはJSON値の再帰検査後にサイズ判定）。循環オブジェクト・Date・関数・accessor・非plain object・prototype関連キーを拒否する。件数上限はdocument全体で、比較版込み：participants 16、lanes 24、graphs 16、nodes 120、edges 240、dataObjects 80、touchpoints 240、rules 80、evidence 160、metric observations 240、traces 12、trace events 300。各graph nodes 60/edges 120、subprocess depth 4。ラベル240文字、statement/detail/noteは512文字、ref/locator 240文字。上限は予算であり、64 KiBが先に効く場合がある。大規模データはホストで分割して提供する。上限を回避するための任意ファイル・URL参照は許さない。

~~~ts
type ProcessIssue = {
  path: string; code: string; message: string; severity: 'error'|'warning'
  element?: ElementRef
}
type ProcessResult<T> =
  | {ok:true; spec:T; warnings:ProcessIssue[]}
  | {ok:false; issues:ProcessIssue[]}
parseProcessModel(input: unknown): ProcessResult<ProcessModelV1>
parseProcessDocument(version: unknown, alt: unknown, source: unknown):
  ProcessResult<ProcessDocumentV1>
validateProcessDocument(input: unknown): ProcessResult<ProcessDocumentV1>
diagnoseProcess(model: ProcessModelV1): ProcessIssue[]
~~~

既存Resultとの整合は共通helperにwarningsを加法的に扱うかprocess側でアダプターを置く。strict authoringはerrorで失敗、warningを機械可読で残す。runtimeはwarning付きの図を表示可能、errorはaltに局所フォールバック。JSON Schemaとcross-reference/graph validationは分離し、後者は実行時validatorが正本。版は明示、未知versionは拒否、破壊的変更は新version。serializeして再parseした値は同じ意味を持つ。
