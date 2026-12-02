import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const dataDir = path.join(__dirname, "..", "..", "data");

try {
  fs.mkdirSync(dataDir, { recursive: true });
  const probeFile = path.join(dataDir, ".write-test");
  fs.writeFileSync(probeFile, "ok");
  fs.unlinkSync(probeFile);
} catch (err) {
  console.error("=".repeat(60));
  console.error(` Nem lehet írni az adatkönyvtárba: ${dataDir}`);
  console.error(` Ok: ${(err as NodeJS.ErrnoException).code} - ${(err as Error).message}`);
  console.error(
    " Ez a Docker volume/mount jogosultsági beállítása - nem az alkalmazás kódja."
  );
  console.error("=".repeat(60));
  throw err;
}

export const db = new Database(path.join(dataDir, "app.db"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    nickname TEXT,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('superadmin', 'user')),
    must_change_password INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    business TEXT,
    phone TEXT,
    email TEXT,
    note TEXT,
    stage TEXT NOT NULL DEFAULT 'potential',
    priority INTEGER CHECK (priority BETWEEN 1 AND 5),
    motivation INTEGER CHECK (motivation BETWEEN 1 AND 5),
    position INTEGER NOT NULL DEFAULT 0,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    text TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    stage TEXT NOT NULL DEFAULT 'backlog',
    assignee_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    position INTEGER NOT NULL DEFAULT 0,
    highlighted INTEGER NOT NULL DEFAULT 0,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    color TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS task_tags (
    task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (task_id, tag_id)
  );

  CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    text TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT '#d99a3d',
    poll_type TEXT CHECK (poll_type IN ('single', 'multiple')),
    position INTEGER NOT NULL DEFAULT 0,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS task_comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    text TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS poll_options (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    note_id INTEGER NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    position INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS poll_votes (
    option_id INTEGER NOT NULL REFERENCES poll_options(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (option_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    label TEXT NOT NULL,
    url TEXT NOT NULL,
    icon TEXT,
    position INTEGER NOT NULL DEFAULT 0,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount > 0),
    spent_on TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('software', 'equipment', 'marketing', 'travel', 'office', 'other')) DEFAULT 'other',
    paid_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    note TEXT,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Who an expense is split between (the "Költségmegosztás" feature). No rows
  -- means "everyone", which is also how expenses logged before the feature read.
  CREATE TABLE IF NOT EXISTS expense_participants (
    expense_id INTEGER NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (expense_id, user_id)
  );

  -- Leltár: things the team keeps in stock (e.g. phone holders), with a total
  -- count. Units handed out live in inventory_allocations; what's left in stock
  -- is quantity minus the sum of those.
  CREATE TABLE IF NOT EXISTS inventory_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    note TEXT,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Who got how many of an item ("itt 1, ott 24"). holder is free text since
  -- recipients are often not app users (customers, partners, anyone).
  CREATE TABLE IF NOT EXISTS inventory_allocations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id INTEGER NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
    holder TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    given_on TEXT,
    note TEXT,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  -- "Lépések": a row means that milestone is ticked off for the customer.
  -- Milestone keys come from the customerMilestones app setting.
  CREATE TABLE IF NOT EXISTS customer_milestones (
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    milestone_key TEXT NOT NULL,
    done_at TEXT NOT NULL DEFAULT (datetime('now')),
    done_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    PRIMARY KEY (customer_id, milestone_key)
  );

  CREATE INDEX IF NOT EXISTS idx_customers_stage ON customers(stage);
  CREATE INDEX IF NOT EXISTS idx_comments_customer ON comments(customer_id);
  CREATE INDEX IF NOT EXISTS idx_tasks_stage ON tasks(stage);
  CREATE INDEX IF NOT EXISTS idx_task_comments_task ON task_comments(task_id);
  CREATE INDEX IF NOT EXISTS idx_expenses_spent_on ON expenses(spent_on);
  CREATE INDEX IF NOT EXISTS idx_inventory_allocations_item ON inventory_allocations(item_id);
`);

// Migration: `business` column and `name` becoming nullable were added
// after the initial release - existing databases need catching up.
type ColumnInfo = { name: string; notnull: number };
let customerColumns = db
  .prepare("PRAGMA table_info(customers)")
  .all() as ColumnInfo[];

if (!customerColumns.some((c) => c.name === "business")) {
  db.exec("ALTER TABLE customers ADD COLUMN business TEXT");
  customerColumns = db.prepare("PRAGMA table_info(customers)").all() as ColumnInfo[];
}

const nameColumn = customerColumns.find((c) => c.name === "name");
if (nameColumn?.notnull) {
  // SQLite can't drop a NOT NULL constraint in place - rebuild the table.
  db.exec(`
    CREATE TABLE customers_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      business TEXT,
      phone TEXT,
      email TEXT,
      note TEXT,
      stage TEXT NOT NULL CHECK (stage IN ('potential', 'discussion', 'building', 'done')) DEFAULT 'potential',
      priority INTEGER CHECK (priority BETWEEN 1 AND 5),
      motivation INTEGER CHECK (motivation BETWEEN 1 AND 5),
      position INTEGER NOT NULL DEFAULT 0,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    INSERT INTO customers_new SELECT id, name, business, phone, email, note, stage, priority, motivation, position, created_by, created_at, updated_at FROM customers;
    DROP TABLE customers;
    ALTER TABLE customers_new RENAME TO customers;
    CREATE INDEX IF NOT EXISTS idx_customers_stage ON customers(stage);
  `);
}

// Migration: `avatar` column added to users after the initial release.
const userColumns = db.prepare("PRAGMA table_info(users)").all() as ColumnInfo[];
if (!userColumns.some((c) => c.name === "avatar")) {
  db.exec("ALTER TABLE users ADD COLUMN avatar TEXT");
}

// Migration: `closed_reason` lets a customer be taken off the active board
// (not interested / deal fell through) without deleting their history.
customerColumns = db.prepare("PRAGMA table_info(customers)").all() as ColumnInfo[];
if (!customerColumns.some((c) => c.name === "closed_reason")) {
  db.exec(
    "ALTER TABLE customers ADD COLUMN closed_reason TEXT CHECK (closed_reason IN ('not_interested', 'failed'))"
  );
}

// Migration: `closed_reason` gains a third value, 'completed' ("Kész"), for
// customers closed out as successfully won rather than lost - the CHECK
// constraint added above can't be altered in place, so rebuild the table
// (same dance as the `customers.name` NOT NULL migration further up).
{
  const customersTableSql = (
    db
      .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'customers'")
      .get() as { sql: string } | undefined
  )?.sql;
  if (customersTableSql && !customersTableSql.includes("'completed'")) {
    db.exec(`
      CREATE TABLE customers_new2 (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        business TEXT,
        phone TEXT,
        email TEXT,
        note TEXT,
        stage TEXT NOT NULL CHECK (stage IN ('potential', 'discussion', 'building', 'done')) DEFAULT 'potential',
        priority INTEGER CHECK (priority BETWEEN 1 AND 5),
        motivation INTEGER CHECK (motivation BETWEEN 1 AND 5),
        position INTEGER NOT NULL DEFAULT 0,
        closed_reason TEXT CHECK (closed_reason IN ('not_interested', 'failed', 'completed')),
        created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO customers_new2
        SELECT id, name, business, phone, email, note, stage, priority, motivation,
               position, closed_reason, created_by, created_at, updated_at
        FROM customers;
      DROP TABLE customers;
      ALTER TABLE customers_new2 RENAME TO customers;
      CREATE INDEX IF NOT EXISTS idx_customers_stage ON customers(stage);
    `);
  }
}

// Migration: `poll_type` lets a note double as a single/multiple-choice poll.
let noteColumns = db.prepare("PRAGMA table_info(notes)").all() as ColumnInfo[];
if (!noteColumns.some((c) => c.name === "poll_type")) {
  db.exec("ALTER TABLE notes ADD COLUMN poll_type TEXT CHECK (poll_type IN ('single', 'multiple'))");
}

// Migration: `position` lets notes be drag-reordered by the team instead of
// always sitting in created_at order - backfill preserves the previous
// newest-first order so nothing visibly jumps around on upgrade.
noteColumns = db.prepare("PRAGMA table_info(notes)").all() as ColumnInfo[];
if (!noteColumns.some((c) => c.name === "position")) {
  db.exec("ALTER TABLE notes ADD COLUMN position INTEGER NOT NULL DEFAULT 0");
  const rows = db
    .prepare("SELECT id FROM notes ORDER BY created_at DESC, id DESC")
    .all() as { id: number }[];
  const stmt = db.prepare("UPDATE notes SET position = ? WHERE id = ?");
  rows.forEach((r, idx) => stmt.run(idx, r.id));
}

// Migration: `highlighted` lets a task be flagged as extra-important,
// rendered with a red-tinted card on the board.
let taskColumns = db.prepare("PRAGMA table_info(tasks)").all() as ColumnInfo[];
if (!taskColumns.some((c) => c.name === "highlighted")) {
  db.exec("ALTER TABLE tasks ADD COLUMN highlighted INTEGER NOT NULL DEFAULT 0");
}

// Migration: `done_at` tracks when a task entered the "done" stage, so a
// background sweep can auto-close it once it's sat there past the
// configurable threshold. Backfilled with `updated_at` for tasks already in
// "done" so long-stale ones start counting immediately instead of resetting.
taskColumns = db.prepare("PRAGMA table_info(tasks)").all() as ColumnInfo[];
if (!taskColumns.some((c) => c.name === "done_at")) {
  db.exec("ALTER TABLE tasks ADD COLUMN done_at TEXT");
  db.exec("UPDATE tasks SET done_at = updated_at WHERE stage = 'done'");
}

// Migration: `parent_task_id` lets a task be a subtask of another task -
// subtasks are full tasks (their own stage, draggable across columns like
// any other card), just carrying a link back to their parent, shown as a
// label on the card. No REFERENCES clause here (kept consistent with the
// other ALTER TABLE migrations above) - cascading delete of subtasks when
// the parent is removed is handled in tasksRepo.remove() instead.
taskColumns = db.prepare("PRAGMA table_info(tasks)").all() as ColumnInfo[];
if (!taskColumns.some((c) => c.name === "parent_task_id")) {
  db.exec("ALTER TABLE tasks ADD COLUMN parent_task_id INTEGER");
  db.exec("CREATE INDEX IF NOT EXISTS idx_tasks_parent ON tasks(parent_task_id)");
}

// Migration: `settled` marks an expense as paid back to whoever fronted the
// money ("Elszámolva"), so the expenses page can show who is still owed what.
const expenseColumns = db.prepare("PRAGMA table_info(expenses)").all() as ColumnInfo[];
if (!expenseColumns.some((c) => c.name === "settled")) {
  db.exec("ALTER TABLE expenses ADD COLUMN settled INTEGER NOT NULL DEFAULT 0");
}

// Migration: customer and task stages became user-editable (Beállítások), so
// the fixed `CHECK (stage IN (...))` constraints have to go. SQLite can't drop
// a CHECK in place - rebuild each table from its own stored CREATE statement
// minus that clause. Foreign keys are switched off meanwhile, otherwise
// DROP TABLE would cascade-delete comments / task_tags / task_comments.
for (const table of ["customers", "tasks"] as const) {
  const sql = (
    db
      .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?")
      .get(table) as { sql: string } | undefined
  )?.sql;
  if (!sql || !/CHECK \(stage IN \([^)]*\)\)/.test(sql)) continue;
  const tmp = `${table}_nostagecheck`;
  const newSql = sql
    .replace(/CHECK \(stage IN \([^)]*\)\)\s*/, "")
    .replace(/CREATE TABLE\s+"?\w+"?/, `CREATE TABLE ${tmp}`);
  db.pragma("foreign_keys = OFF");
  try {
    db.transaction(() => {
      db.exec(newSql);
      db.exec(`INSERT INTO ${tmp} SELECT * FROM ${table}`);
      db.exec(`DROP TABLE ${table}`);
      db.exec(`ALTER TABLE ${tmp} RENAME TO ${table}`);
      db.exec(`CREATE INDEX IF NOT EXISTS idx_${table}_stage ON ${table}(stage)`);
      if (table === "tasks") {
        db.exec("CREATE INDEX IF NOT EXISTS idx_tasks_parent ON tasks(parent_task_id)");
      }
    })();
  } finally {
    db.pragma("foreign_keys = ON");
  }
}

// Migration: optional customer owner ("Felelős"), surfaced only while the
// `customerAssigneeEnabled` app setting is on. Added last so the table
// rebuilds above (explicit column lists) never run on a table that has it.
const customerAssigneeColumns = db.prepare("PRAGMA table_info(customers)").all() as ColumnInfo[];
if (!customerAssigneeColumns.some((c) => c.name === "assignee_id")) {
  db.exec(
    "ALTER TABLE customers ADD COLUMN assignee_id INTEGER REFERENCES users(id) ON DELETE SET NULL"
  );
}
