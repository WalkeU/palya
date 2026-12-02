import { db } from "../db";

export type Stage = string;
export type ClosedReason = "not_interested" | "failed" | "completed";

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

export interface CustomerMilestone {
  milestone_key: string;
  done_at: string;
  done_by_nickname: string | null;
  done_by_email: string | null;
}

type CustomerRow = Omit<Customer, "milestones_done"> & { milestones_done: string };

function parseRow(row: CustomerRow): Customer {
  let done: string[] = [];
  try {
    done = JSON.parse(row.milestones_done) as string[];
  } catch {
    done = [];
  }
  return { ...row, milestones_done: done };
}

export interface CustomerInput {
  name?: string | null;
  business?: string | null;
  phone?: string | null;
  email?: string | null;
  note?: string | null;
  stage: Stage;
  priority?: number | null;
  motivation?: number | null;
  assignee_id?: number | null;
}

export interface CustomerUpdateInput {
  name?: string | null;
  business?: string | null;
  phone?: string | null;
  email?: string | null;
  note?: string | null;
  stage?: Stage;
  priority?: number | null;
  motivation?: number | null;
  position?: number;
  closed_reason?: ClosedReason | null;
  assignee_id?: number | null;
}

const SELECT_CUSTOMER = `
  SELECT c.*,
    (SELECT COUNT(*) FROM comments WHERE comments.customer_id = c.id) as comment_count,
    (SELECT json_group_array(milestone_key) FROM customer_milestones m WHERE m.customer_id = c.id) as milestones_done,
    u.nickname as assignee_nickname, u.email as assignee_email, u.avatar as assignee_avatar
  FROM customers c
  LEFT JOIN users u ON u.id = c.assignee_id`;

export const customersRepo = {
  list(): Customer[] {
    const rows = db
      .prepare(
        `${SELECT_CUSTOMER} ORDER BY c.stage, c.position ASC, c.id ASC`
      )
      .all() as CustomerRow[];
    return rows.map(parseRow);
  },

  findById(id: number): Customer | undefined {
    const row = db.prepare(`${SELECT_CUSTOMER} WHERE c.id = ?`).get(id) as
      | CustomerRow
      | undefined;
    return row ? parseRow(row) : undefined;
  },

  listMilestones(id: number): CustomerMilestone[] {
    return db
      .prepare(
        `SELECT m.milestone_key, m.done_at, u.nickname as done_by_nickname, u.email as done_by_email
         FROM customer_milestones m LEFT JOIN users u ON u.id = m.done_by
         WHERE m.customer_id = ?`
      )
      .all(id) as CustomerMilestone[];
  },

  setMilestone(id: number, key: string, done: boolean, userId: number | null) {
    if (done) {
      db.prepare(
        "INSERT OR IGNORE INTO customer_milestones (customer_id, milestone_key, done_by) VALUES (?, ?, ?)"
      ).run(id, key, userId);
    } else {
      db.prepare("DELETE FROM customer_milestones WHERE customer_id = ? AND milestone_key = ?").run(
        id,
        key
      );
    }
  },

  nextPosition(stage: Stage): number {
    const row = db
      .prepare(
        "SELECT COALESCE(MAX(position), -1) + 1 as pos FROM customers WHERE stage = ?"
      )
      .get(stage) as { pos: number };
    return row.pos;
  },

  create(input: CustomerInput, createdBy: number | null): Customer {
    const position = this.nextPosition(input.stage);
    const info = db
      .prepare(
        `INSERT INTO customers (name, business, phone, email, note, stage, priority, motivation, position, assignee_id, created_by)
         VALUES (@name, @business, @phone, @email, @note, @stage, @priority, @motivation, @position, @assigneeId, @createdBy)`
      )
      .run({
        name: input.name ?? null,
        business: input.business ?? null,
        phone: input.phone ?? null,
        email: input.email ?? null,
        note: input.note ?? null,
        stage: input.stage,
        priority: input.priority ?? null,
        motivation: input.motivation ?? null,
        position,
        assigneeId: input.assignee_id ?? null,
        createdBy,
      });
    return this.findById(info.lastInsertRowid as number)!;
  },

  update(id: number, input: CustomerUpdateInput): Customer | undefined {
    const existing = this.findById(id);
    if (!existing) return undefined;

    const merged = {
      name: input.name !== undefined ? input.name : existing.name,
      business: input.business !== undefined ? input.business : existing.business,
      phone: input.phone !== undefined ? input.phone : existing.phone,
      email: input.email !== undefined ? input.email : existing.email,
      note: input.note !== undefined ? input.note : existing.note,
      stage: input.stage ?? existing.stage,
      priority:
        input.priority !== undefined ? input.priority : existing.priority,
      motivation:
        input.motivation !== undefined
          ? input.motivation
          : existing.motivation,
      position: input.position !== undefined ? input.position : existing.position,
      closed_reason:
        input.closed_reason !== undefined
          ? input.closed_reason
          : existing.closed_reason,
      assignee_id:
        input.assignee_id !== undefined ? input.assignee_id : existing.assignee_id,
    };

    db.prepare(
      `UPDATE customers SET
        name = @name, business = @business, phone = @phone, email = @email, note = @note,
        stage = @stage, priority = @priority, motivation = @motivation,
        position = @position, closed_reason = @closed_reason,
        assignee_id = @assignee_id, updated_at = datetime('now')
       WHERE id = @id`
    ).run({ ...merged, id });

    return this.findById(id);
  },

  reorder(stage: Stage, orderedIds: number[]) {
    const stmt = db.prepare(
      "UPDATE customers SET position = ?, stage = ?, updated_at = datetime('now') WHERE id = ?"
    );
    const tx = db.transaction((ids: number[]) => {
      ids.forEach((id, index) => {
        stmt.run(index, stage, id);
      });
    });
    tx(orderedIds);
  },

  remove(id: number) {
    db.prepare("DELETE FROM customers WHERE id = ?").run(id);
  },
};
