export interface VaultInfo {
  id: string;
  name: string;
  noteCount: number;
  mtime: number;
  /** Vault-зеркало (например, «Stride»): без корзины, истории версий и публикаций. */
  mirror?: boolean;
}

export interface FileTreeNode {
  name: string;
  path: string;
  type: 'folder' | 'file';
  ext?: string;
  mtime?: number;
  size?: number;
  children?: FileTreeNode[];
}

export interface HeadingInfo {
  level: number;
  text: string;
  line: number;
}

export interface BlockInfo {
  id: string;
  line: number;
}

export interface NoteTasksInfo {
  total: number;
  completed: number;
}

export interface NoteMeta {
  path: string;
  name: string;
  title: string;
  ext: string;
  folder: string;
  mtime: number;
  size: number;
  wordCount: number;
  tags: string[];
  aliases: string[];
  properties: Record<string, unknown>;
  headings: HeadingInfo[];
  links: string[];
  embeds: string[];
  frontmatterLinks?: string[];
  blocks?: BlockInfo[];
  footnotes?: string[];
  tasks?: NoteTasksInfo;
}

export interface GraphNode {
  id: string;
  label: string;
  path: string;
  kind: 'note' | 'canvas' | 'base' | 'tag' | 'unresolved';
  tags: string[];
  folder: string;
  degree: number;
}

export interface GraphEdge {
  source: string;
  target: string;
  kind: 'link' | 'embed' | 'tag';
}

export interface VaultIndex {
  vaultId: string;
  notes: NoteMeta[];
  nodes: GraphNode[];
  edges: GraphEdge[];
  tags: Array<{ tag: string; count: number }>;
  propertiesSchema: Record<string, string>;
}

export interface BacklinkMatch {
  sourcePath: string;
  sourceTitle: string;
  line: number;
  snippet: string;
}

export interface BacklinksResult {
  linked: BacklinkMatch[];
  unlinked: BacklinkMatch[];
  outgoing: Array<{ target: string; resolvedPath: string | null; isEmbed: boolean }>;
}

export interface SearchFileResult {
  path: string;
  title: string;
  matches: Array<{ line: number; text: string; start: number; end: number }>;
}

export interface BookmarkItem {
  type: 'file' | 'folder' | 'search' | 'group';
  path?: string;
  subpath?: string;
  query?: string;
  title: string;
  items?: BookmarkItem[];
}

export interface CssSnippet {
  name: string;
  content: string;
}

export interface VaultTheme {
  name: string;
  content: string;
  version?: string;
  author?: string;
}

export interface HotkeyBinding {
  modifiers: string[];
  key: string;
}

export type HotkeysMap = Record<string, HotkeyBinding[]>;

export interface GraphConfigDocument {
  search?: string;
  showTags?: boolean;
  showOrphans?: boolean;
  showUnresolved?: boolean;
  showAttachments?: boolean;
  showArrows?: boolean;
  nodeSize?: number;
  repelForce?: number;
  linkDistance?: number;
  colorGroups?: Array<{ query: string; color: string }>;
}

export interface VaultPropertySummary {
  key: string;
  count: number;
  type: 'text' | 'number' | 'checkbox' | 'list' | 'date' | 'mixed';
  samples: string[];
}

export interface ReplaceInVaultResult {
  dryRun: boolean;
  totalReplacements: number;
  filesChanged: number;
  files: Array<{ path: string; count: number; preview?: string }>;
}

export interface VaultConfig {
  vaultName: string;
  theme: 'dark' | 'light';
  cssTheme?: string;
  accentColor: string;
  fontSize: number;
  readableLineLength: boolean;
  defaultViewMode: 'live' | 'source' | 'reading';
  showLineNumbers: boolean;
  autoPairBrackets: boolean;
  vimMode?: boolean;
  useTrash: boolean;
  autoUpdateLinks: boolean;
  dailyNotesFolder: string;
  dailyNotesFormat: string;
  dailyNotesTemplate: string;
  templatesFolder: string;
  attachmentsFolder: string;
  uniqueNoteFolder?: string;
  uniqueNoteFormat?: string;
  enabledSnippets: string[];
  corePlugins: Record<string, boolean>;
}

export type ViewMode = 'live' | 'source' | 'reading';

export type TabKind = 'note' | 'canvas' | 'base' | 'graph' | 'image' | 'pdf' | 'audio' | 'video';

export interface RecoverySnapshot {
  id: string;
  ts: number;
  sha256: string;
  size: number;
  preview: string;
  content: string;
}

export interface TrackedRecoveryFile {
  path: string;
  count: number;
  latestTs: number;
}

export interface TrashItemInfo {
  name: string;
  type: 'file' | 'folder';
  mtime: number;
  size: number;
}

export interface SavedWorkspace {
  name: string;
  updatedAt: number;
  data: {
    panes: WorkspacePaneState[];
    activePaneId: string;
    leftSidebarOpen?: boolean;
    rightSidebarOpen?: boolean;
  };
}

export interface WorkspacesDocument {
  active?: string;
  workspaces: Record<string, SavedWorkspace>;
}

export interface ObsidianBaseView {
  type: 'table' | 'cards';
  name: string;
  order?: string[];
  sort?: Array<{ property: string; direction?: 'ASC' | 'DESC' | 'asc' | 'desc' }>;
  filters?: unknown;
  groupBy?: { property: string; direction?: 'ASC' | 'DESC' | 'asc' | 'desc' } | string;
  summaries?: Record<string, string>;
  limit?: number;
}

export interface ObsidianBaseDocument {
  format: 'yaml' | 'json';
  name?: string;
  filters?: unknown;
  formulas?: Record<string, string>;
  properties?: Record<string, { displayName?: string }>;
  views: ObsidianBaseView[];
  newItemFolder?: string;
  newItemTemplate?: string;
  legacy?: BaseConfig;
}

export interface EvaluatedBaseRow {
  note: NoteMeta;
  formulas: Record<string, unknown>;
}

export interface EvaluatedBaseGroup {
  key: string;
  rows: EvaluatedBaseRow[];
}

export interface EvaluatedBaseResult {
  document: ObsidianBaseDocument;
  activeView: ObsidianBaseView;
  columns: string[];
  rows: EvaluatedBaseRow[];
  groups: EvaluatedBaseGroup[] | null;
  summaries: Record<string, string | number | null>;
}

export interface WorkspaceTab {
  id: string;
  kind: TabKind;
  path: string; // e.g. "Добро пожаловать.md" or "__graph__"
  title: string;
  pinned?: boolean;
  viewMode: ViewMode;
  dirty?: boolean;
  scrollToLine?: number;
  scrollNonce?: number;
}

export interface WorkspacePaneState {
  id: string;
  tabs: WorkspaceTab[];
  activeTabId: string | null;
  history: string[];
  historyIndex: number;
}

export interface BaseFilterRule {
  property: string;
  operator: 'eq' | 'neq' | 'contains' | 'not_contains' | 'gt' | 'lt' | 'is_empty' | 'is_not_empty';
  value: string;
}

export interface BaseConfig {
  name?: string;
  sourceFolder?: string;
  sourceTag?: string;
  viewMode?: 'table' | 'cards';
  columns?: string[];
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  filters?: BaseFilterRule[];
}

export interface CanvasNodeData {
  id: string;
  type: 'text' | 'file' | 'link' | 'group';
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
  file?: string;
  url?: string;
  label?: string;
  color?: string;
}

export interface CanvasEdgeData {
  id: string;
  fromNode: string;
  fromSide: 'top' | 'right' | 'bottom' | 'left';
  toNode: string;
  toSide: 'top' | 'right' | 'bottom' | 'left';
  label?: string;
  color?: string;
}

export interface CanvasDocument {
  nodes: CanvasNodeData[];
  edges: CanvasEdgeData[];
}

export interface VaultTaskItem {
  path: string;
  title: string;
  line: number;
  text: string;
  done: boolean;
  tags: string[];
  dueDate?: string;
}

export interface PublicShareInfo {
  token: string;
  vaultId: string;
  path: string;
  title: string;
  createdAt: number;
  expiresAt?: number;
  hasPassword: boolean;
}
