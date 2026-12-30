export type Lang = 'fr' | 'en' | 'es'

export interface User {
  id: number
  email: string
  name: string
  lang: Lang
}
export interface Project {
  id: number
  name: string
}
export interface Fabric {
  id: number
  reference: string
  active: boolean
}
export interface Entry {
  id: number
  date: string // YYYY-MM-DD
  of: string
  fabricId: number
  fabric: string
  qty: number // linear metres
}
/** Both ends included. */
export interface Range {
  from: string
  to: string
  /** The day the numbers were read. Today unless the report is frozen. */
  asOf?: string
}

export type ChartKind = 'share' | 'pareto' | 'trend' | 'of' | 'change' | 'multiples' | 'cumulative' | 'severity' | 'ofFabric' | 'weekday'
export type TableSource = 'ranking' | 'of' | 'weekly' | 'entries' | 'change' | 'ofFabric' | 'weekday'

export type Block =
  | { id: string; type: 'heading'; text: string; level: 1 | 2 }
  | { id: string; type: 'text'; text: string }
  | { id: string; type: 'kpis' }
  | { id: string; type: 'insights'; limit: number }
  | { id: string; type: 'pagebreak' }
  | { id: string; type: 'chart'; chart: ChartKind; title: string; fabrics: string[]; limit: number }
  | { id: string; type: 'table'; source: TableSource; title: string; columns: string[]; fabrics: string[]; limit: number }

export interface Template {
  id: number
  name: string
  blocks: Block[]
  shared: boolean
  ownerId: number
  ownerName: string
}
export interface ReportSummary extends Range {
  id: number
  projectId: number
  title: string
  shared: boolean
  frozen: boolean
  snapshotAt: string | null
  ownerId: number
  ownerName: string
  createdAt: string
  updatedAt: string
}
export interface Report extends ReportSummary {
  blocks: Block[]
  snapshot: Entry[] | null
}
export interface LogLine {
  id: number
  at: string
  userName: string
  entity: string
  entityId: number | null
  action: string
  label: string
  before: Record<string, any> | null
  after: Record<string, any> | null
  restoredFrom: number | null
  contentChanged: boolean
  projectName: string | null
}
