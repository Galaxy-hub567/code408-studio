export type AccentKey = 'mint' | 'sky' | 'amber' | 'coral' | 'rose';
export type AiProvider = 'auto' | 'chatgpt_sub' | 'openai_compat' | 'gemini';
export type RuntimeMode = 'local_server' | 'cloud_with_bridge' | 'cloud_standalone';

export interface CodeRef {
  file: string;
  start_line: number;
  end_line: number;
  label?: string;
}

export interface CodeAnchor {
  file: string;
  symbol: string;
  start_line: number;
  end_line: number;
  mapping_type: 'true_underlying' | 'conceptual_analogy';
  summary: string;
  complexity: string;
  future_repair: string;
  chapter_id?: string;
  chapter_short?: string;
  chapter_title?: string;
  viz_id?: string;
  snippet?: string;
}

export interface CoreConcept {
  title: string;
  body: string;
  formula?: string;
}

export interface SyllabusSection {
  code: string;
  name: string;
  wd: string;
  yan: string;
  stars: number;
  focus: string;
}

export interface WorkedExample {
  title: string;
  prompt: string;
  steps: string[];
  cloze_answer: string;
}

export interface ConfusablePair {
  dim: string;
  a: string;
  b: string;
  tip: string;
}

export interface CTemplate {
  name: string;
  complexity: string;
  code: string;
}

export interface WeekMilestone {
  id: string;
  week: number;
  title: string;
  deliverable: string;
}

export interface ChapterData {
  id: string;
  order: number;
  short_title: string;
  title: string;
  accent: AccentKey;
  wangdao_pages: string;
  yan_pages: string;
  out_of_scope_note: string;
  mapping_badge: string;
  dio_highlight: string;
  viz_id: string;
  story_hook: string;
  core_concepts: CoreConcept[];
  pitfalls: string[];
  c_vs_python: {
    c_title: string;
    c_code: string;
    py_title: string;
    py_code: string;
  };
  syllabus_sections?: SyllabusSection[];
  worked_examples?: WorkedExample[];
  confusable_pairs?: ConfusablePair[];
  c_templates?: CTemplate[];
  code_anchors: CodeAnchor[];
  weeks: WeekMilestone[];
  phd_review_prompts: string[];
}

export interface ProjectHotspot {
  file: string;
  line: number;
  symbol: string;
  chapter_id: string;
  title: string;
  advice: string;
}

export interface CallGraphEdge {
  caller_file: string;
  caller: string;
  callee: string;
  target_file: string;
  line: number;
}

export interface ProjectItem {
  id: string;
  name: string;
  builtin?: boolean;
  source_type: string;
  source_label: string;
  connected?: boolean;
  file_count: number;
  total_lines: number;
  languages: Record<string, number>;
  chapter_counts: Record<string, number>;
  matched_chapters: string[];
  anchor_count: number;
  anchors?: CodeAnchor[];
  hotspots?: ProjectHotspot[];
  call_graph?: CallGraphEdge[];
  ast_engine?: string;
  ai_summary?: string;
  created_at: string;
}

export interface AiStatus {
  chatgpt_sub: {
    installed: boolean;
    logged_in: boolean;
    mode: string;
    detail: string;
    binary?: string;
  };
  chatgpt_sub_models: Array<{ id: string; label: string }>;
  gemini_models: Array<{ id: string; label: string }>;
  default_gemini_model: string;
  server_gemini_configured: boolean;
  server_openai_configured: boolean;
}

export interface ChapterStat {
  id: string;
  order: number;
  short_title: string;
  title: string;
  accent: AccentKey;
  wangdao_pages: string;
  yan_pages: string;
  mapping_badge: string;
  dio_highlight: string;
  viz_id: string;
  normal_total: number;
  blind_total: number;
  practiced_unique: number;
  distinct_correct: number;
  correct_days: number;
  pending_wrong: number;
  status: 'mastered' | 'needs_retest_day' | 'in_progress' | 'not_started';
  note_filled: number;
}

export interface OverviewData {
  summary: {
    total_questions: number;
    normal_total: number;
    blind_total: number;
    practiced_unique: number;
    pending_wrong: number;
    first_acc: number | null;
    retest_acc: number | null;
    blind_acc: number | null;
    mastered_chapters: number;
    total_chapters: number;
    notes_started: number;
    lab_runs: number;
    project_count?: number;
    glossary_count: number;
    dio_repo_connected: boolean;
    dio_db_connected: boolean;
    dio_repo_path: string;
  };
  chapters: ChapterStat[];
  roadmap_checks: Record<string, boolean>;
}

export interface EvolutionStage {
  version: string;
  badge: string;
  status: 'live' | 'next' | 'planned' | 'vision';
  title: string;
  summary: string;
  highlights: string[];
}

export interface ArchitectureRepair {
  id: string;
  version: string;
  title: string;
  chapters: string[];
  current_pain: string;
  trigger: string;
  solution: string;
  code_ref: CodeRef;
  lab_action: {
    kind: 'explain_sql' | 'benchmark' | 'viz';
    preset_id?: string;
    exp_id?: string;
    viz_id?: string;
    label: string;
  };
}

export interface EvolutionData {
  stages: EvolutionStage[];
  repairs: ArchitectureRepair[];
}

export interface GlossaryTerm {
  zh: string;
  en: string;
  abbr: string;
  chapter_id: string;
  chapter_label: string;
  plain: string;
  dio_note: string;
  textbook: string;
}

export interface CodeTreeItem {
  path: string;
  desc: string;
  exists: boolean;
  lines: number;
  annotation_count: number;
  chapters: string[];
}

export interface CodeTreeData {
  project_id?: string;
  repo_path: string;
  connected: boolean;
  curated: CodeTreeItem[];
  extra: CodeTreeItem[];
}

export interface FileAnnotation {
  chapter_id: string;
  chapter_short: string;
  chapter_title: string;
  accent?: AccentKey;
  mapping_type: 'true_underlying' | 'conceptual_analogy';
  symbol: string;
  start_line: number;
  end_line: number;
  summary: string;
  complexity: string;
  future_repair: string;
  viz_id: string;
}

export interface CodeFileData {
  project_id?: string;
  path: string;
  language: string;
  total_lines: number;
  start: number;
  end: number;
  mtime: string;
  lines: Array<{ num: number; text: string }>;
  annotations: FileAnnotation[];
}

export interface SafeQuestion {
  id: string;
  chapter_id: string;
  chapter_label: string;
  topic: string;
  kind: '408_concept' | 'dio_code' | 'hand_trace' | 'arch_design';
  type: 'choice' | 'short';
  difficulty: string;
  is_blind: boolean;
  prompt: string;
  code_snippet?: string | null;
  code_ref?: CodeRef | null;
  viz_id?: string | null;
  textbook_ref?: string | null;
  hint_l1?: string | null;
  options?: string[];
  tags: string[];
}

export interface SubmitResult {
  attempt_id: number;
  question_id: string;
  type: 'choice' | 'short';
  needs_self_grade: boolean;
  is_correct?: boolean;
  correct_index?: number;
  reference_answer?: string;
  rubric?: string[];
  explanation: string;
  concept_bridge?: string;
  code_bridge?: string;
  code_ref?: CodeRef | null;
  viz_id?: string | null;
  textbook_ref?: string | null;
}

export interface WrongItem {
  question_id: string;
  chapter_id: string;
  chapter_label: string;
  topic: string;
  kind: string;
  type: 'choice' | 'short';
  prompt: string;
  status: 'pending' | 'resolved';
  wrong_count: number;
  last_wrong_at: string;
  resolved_at: string | null;
  code_ref?: CodeRef | null;
  viz_id?: string | null;
}

export interface DistillationNote {
  chapter_id: string;
  one_liner: string;
  logic_vs_storage: string;
  core_ops_complexity: string;
  pitfalls: string;
  dio_mapping: string;
  next_question: string;
  user_raw_scratch: string;
  updated_at?: string;
}

export interface SqlPreset {
  id: string;
  title: string;
  chapter: string;
  sql: string;
  expect: string;
  why: string;
}

export interface ExplainSqlResult {
  sql: string;
  preset: SqlPreset | null;
  plan: Array<{ id: number; parent: number; notused: number; detail: string }>;
  uses_index: boolean;
  full_scan: boolean;
  uses_temp_sort: boolean;
  verdict: string;
  row_count: number;
  elapsed_us: number;
  sample_rows: Array<Record<string, unknown>>;
}

export interface BenchmarkResult {
  exp_id: string;
  title: string;
  dio_ref: string;
  n: number;
  query?: string;
  total_chars?: number;
  index_build_ms?: number;
  matched_count?: number;
  matched_titles?: string[];
  verified_equal?: boolean;
  verified_hits?: boolean;
  metrics: Array<{ name: string; complexity: string; ms: number }>;
  speedup: number;
  takeaway: string;
}

export interface ExamPaper {
  paper_id: string;
  kind: string;
  title: string;
  duration_min: number;
  note: string;
  questions: SafeQuestion[];
}

export interface FsrsDueItem {
  question_id: string;
  chapter_id: string;
  due_at: string;
  state: number;
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  retrievability: number;
  preview: Record<string, string>;
  question: SafeQuestion;
}

export interface FsrsDueResponse {
  due_count: number;
  new_count: number;
  total_cards: number;
  items: FsrsDueItem[];
}

export interface FsrsReviewResult {
  ok: boolean;
  question_id: string;
  rating: number;
  state: number;
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  interval_days: number;
  interval_label: string;
  due_at: string;
  preview: Record<string, string>;
}

export interface OjProblem {
  id: string;
  year: string;
  chapter_id: string;
  title: string;
  difficulty: string;
  fn_name: string;
  description: string;
  starter_python: string;
  optimal_complexity: string;
  rubric: string;
  sample_cases: Array<{ args: any[]; expected: any; label: string }>;
  case_count: number;
  solved?: boolean;
}

export interface OjCaseResult {
  index: number;
  label: string;
  ok: boolean;
  ms: number;
  expected: string;
  actual: string;
  stderr?: string;
}

export interface OjRunResult {
  problem_id?: string;
  verdict: 'AC' | 'WA' | 'TLE' | 'RE' | 'BLOCKED' | 'ERR';
  passed: number;
  total: number;
  elapsed_ms: number;
  error?: string;
  cases: OjCaseResult[];
  reference_solution?: string;
  optimal_complexity?: string;
}

export interface AiSessionSummary {
  id: string;
  title: string;
  project_id: string;
  chapter_id: string;
  provider?: string;
  model?: string;
  interaction_id?: string;
  message_count: number;
  created_at: string;
  updated_at: string;
}

export interface AiSessionMessage {
  id?: number;
  role: 'user' | 'assistant';
  content: string;
  reasoning?: string;
  provider?: string;
  model?: string;
  elapsed_sec?: number;
  mentioned_files?: string[];
  created_at?: string;
}

export interface AiSessionDetail {
  session: AiSessionSummary;
  messages: AiSessionMessage[];
}

export interface GitDiffAlert {
  severity: 'warn' | 'info' | string;
  kind?: string;
  file: string;
  line: number;
  chapter_id: string;
  title: string;
  advice: string;
}

export interface GitDiffResult {
  repo: string;
  diff_mode: string;
  changed_files: string[];
  added_lines: number;
  removed_lines: number;
  alert_count: number;
  alerts: GitDiffAlert[];
  ast_engine?: string;
  error?: string;
}

export interface UpdateCheckResult {
  current_version: string;
  latest_version?: string;
  has_update: boolean;
  release_url?: string;
  notes?: string;
  error?: string;
}
