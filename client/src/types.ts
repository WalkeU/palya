// Stages are user-editable in Beállítások; the keys below are the "Default" set.
export type Stage = string;

export interface StageDef {
  key: string;
  label: string;
  accent: string;
}
export type ClosedReason = "not_interested" | "failed" | "completed";

export interface User {
  id: number;
  email: string;
  nickname: string | null;
  role: "superadmin" | "user";
  mustChangePassword: boolean;
  avatar: string | null;
}

export interface Customer {
  id: number;
  name: string | null;
  business: string | null;
  phone: string | null;
  email: string | null;
  note: string | null;
  stage: Stage;
  priority: number | null;
  motivation: number | null;
  position: number;
  closed_reason: ClosedReason | null;
  /** "Felelős": only shown while `customerAssigneeEnabled` is on. */
  assignee_id: number | null;
  assignee_nickname: string | null;
  assignee_email: string | null;
  assignee_avatar: string | null;
  created_by: number | null;
  created_at: string;
  updated_at: string;
  comment_count: number;
  /** Keys of the ticked steps ("Lépések"), across all stages. */
  milestones_done: string[];
}

/** A per-stage step ("Lépés") customers in that stage can tick off. */
export interface MilestoneDef {
  key: string;
  label: string;
}

/** Customer stage key -> its ordered steps; stages without steps are absent. */
export type MilestoneMap = Record<string, MilestoneDef[]>;

/** Who ticked a step off and when (customer detail panel). */
export interface CustomerMilestone {
  milestone_key: string;
  done_at: string;
  done_by_nickname: string | null;
  done_by_email: string | null;
}

export interface Comment {
  id: number;
  customer_id: number;
  author_id: number | null;
  author_nickname: string | null;
  author_email: string | null;
  text: string;
  created_at: string;
}

export interface TaskComment {
  id: number;
  task_id: number;
  author_id: number | null;
  author_nickname: string | null;
  author_email: string | null;
  text: string;
  created_at: string;
}

export const DEFAULT_CUSTOMER_STAGES: StageDef[] = [
  { key: "potential", label: "Potenciál", accent: "#d99a3d" },
  { key: "discussion", label: "Egyeztetés", accent: "#4d7ea8" },
  { key: "building", label: "Kiépítés alatt", accent: "#7c6bb0" },
  { key: "done", label: "Kész", accent: "#3a8a74" },
];

export const CLOSED_REASONS: { key: ClosedReason; label: string; accent: string }[] = [
  { key: "completed", label: "Kész", accent: "#3a8a74" },
  { key: "not_interested", label: "Nem érdekli", accent: "#9a8a4a" },
  { key: "failed", label: "Meghiúsult", accent: "#c85a4a" },
];

// "backlog" and "closed" are fixed; every other key is a board column.
export type TaskStage = string;

export interface Tag {
  id: number;
  name: string;
  color: string;
}

export const TAG_COLORS = [
  "#d99a3d",
  "#4d7ea8",
  "#7c6bb0",
  "#3a8a74",
  "#c85a4a",
  "#c15b8c",
] as const;

export interface Task {
  id: number;
  title: string;
  description: string | null;
  stage: TaskStage;
  assignee_id: number | null;
  assignee_nickname: string | null;
  assignee_email: string | null;
  assignee_avatar: string | null;
  position: number;
  highlighted: boolean;
  created_by: number | null;
  creator_nickname: string | null;
  creator_email: string | null;
  creator_avatar: string | null;
  created_at: string;
  updated_at: string;
  tags: Tag[];
  parent_task_id: number | null;
  parent_title: string | null;
  subtask_count: number;
  subtask_done_count: number;
  comment_count: number;
}

export type PollType = "single" | "multiple";

export interface PollOption {
  id: number;
  text: string;
  position: number;
  voteCount: number;
  votedByMe: boolean;
}

export interface Note {
  id: number;
  text: string;
  color: string;
  poll_type: PollType | null;
  poll_options: PollOption[];
  position: number;
  created_by: number | null;
  author_nickname: string | null;
  author_email: string | null;
  author_avatar: string | null;
  created_at: string;
  updated_at: string;
}

export interface Link {
  id: number;
  label: string;
  url: string;
  icon: string | null;
  position: number;
  created_by: number | null;
  created_at: string;
  updated_at: string;
}

export type ExpenseCategory =
  | "software"
  | "equipment"
  | "marketing"
  | "travel"
  | "office"
  | "other";

export interface Expense {
  id: number;
  title: string;
  /** Whole forints. */
  amount: number;
  /** Local calendar date, YYYY-MM-DD. */
  spent_on: string;
  category: ExpenseCategory;
  paid_by: number | null;
  payer_nickname: string | null;
  payer_email: string | null;
  payer_avatar: string | null;
  note: string | null;
  /** "Elszámolva": the payer has been paid back. */
  settled: boolean;
  /** User ids the expense is split between; empty means everyone. */
  split_with: number[];
  created_by: number | null;
  created_at: string;
  updated_at: string;
}

// Keep keys in sync with EXPENSE_CATEGORIES in server/src/utils/validation.ts.
// Accents reuse the existing TAG_COLORS hues (plus a neutral gray, darker than
// backlog's so the selected "Egyéb" chip still reads as active) so the page
// doesn't introduce a new palette.
export const EXPENSE_CATEGORIES: { key: ExpenseCategory; label: string; accent: string }[] = [
  { key: "software", label: "Szoftver", accent: "#4d7ea8" },
  { key: "equipment", label: "Eszköz", accent: "#7c6bb0" },
  { key: "marketing", label: "Marketing", accent: "#c15b8c" },
  { key: "travel", label: "Utazás", accent: "#d99a3d" },
  { key: "office", label: "Iroda", accent: "#3a8a74" },
  { key: "other", label: "Egyéb", accent: "#7d8490" },
];

export const EXPENSE_CATEGORY_BY_KEY = Object.fromEntries(
  EXPENSE_CATEGORIES.map((c) => [c.key, c])
) as Record<ExpenseCategory, (typeof EXPENSE_CATEGORIES)[number]>;

export interface InventoryAllocation {
  id: number;
  item_id: number;
  /** Free text: who has these units now (customer, partner, anyone). */
  holder: string;
  quantity: number;
  /** Local calendar date, YYYY-MM-DD, or null if not recorded. */
  given_on: string | null;
  note: string | null;
  created_by: number | null;
  created_at: string;
  updated_at: string;
}

export interface InventoryItem {
  id: number;
  name: string;
  /** Every unit the team has, handed out or not. */
  quantity: number;
  note: string | null;
  /** Sum of allocations; quantity - allocated is still in stock. */
  allocated: number;
  allocations: InventoryAllocation[];
  created_by: number | null;
  created_at: string;
  updated_at: string;
}

export type CustomerPrimaryField = "name" | "business";

export interface AppSettings {
  linksEnabled: boolean;
  autoCloseDays: number;
  customerPrimaryField: CustomerPrimaryField;
  /** "Költségmegosztás": split unsettled expenses and show who owes whom. */
  expenseSplitEnabled: boolean;
  /** Optional per-customer "Felelős" plus a person filter on the board. */
  customerAssigneeEnabled: boolean;
  customerMilestones: MilestoneMap;
  customerStages: StageDef[];
  taskStages: StageDef[];
}

export interface TeamMember {
  id: number;
  nickname: string | null;
  email: string;
  avatar: string | null;
}

export const DEFAULT_TASK_STAGES: StageDef[] = [
  { key: "todo", label: "Todo", accent: "#6b7cae" },
  { key: "in_progress", label: "Work in Progress", accent: "#d99a3d" },
  { key: "blocked", label: "Blocked", accent: "#c85a4a" },
  { key: "waiting_review", label: "Waiting for review", accent: "#7c6bb0" },
  { key: "done", label: "Done", accent: "#3a8a74" },
];
