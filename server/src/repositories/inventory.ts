import { db } from "../db";

export interface InventoryAllocation {
  id: number;
  item_id: number;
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
  /** Sum of allocations; quantity - allocated is what's still in stock. */
  allocated: number;
  allocations: InventoryAllocation[];
  created_by: number | null;
  created_at: string;
  updated_at: string;
}

type ItemRow = Omit<InventoryItem, "allocated" | "allocations">;

interface ItemInput {
  name: string;
  quantity: number;
  note?: string | null;
}

interface AllocationInput {
  holder: string;
  quantity: number;
  given_on?: string | null;
  note?: string | null;
}

const SELECT_ALLOCATIONS =
  "SELECT * FROM inventory_allocations ORDER BY COALESCE(given_on, substr(created_at, 1, 10)) DESC, id DESC";

function withAllocations(row: ItemRow, allocations: InventoryAllocation[]): InventoryItem {
  return {
    ...row,
    allocations,
    allocated: allocations.reduce((acc, a) => acc + a.quantity, 0),
  };
}

function allocatedFor(itemId: number, exceptAllocationId?: number): number {
  const row = db
    .prepare(
      "SELECT COALESCE(SUM(quantity), 0) AS total FROM inventory_allocations WHERE item_id = ? AND id != ?"
    )
    .get(itemId, exceptAllocationId ?? -1) as { total: number };
  return row.total;
}

/** Same grouping key as the client: case- and accent-insensitive. */
export function holderKey(s: string): string {
  return s
    .trim()
    .toLocaleLowerCase("hu-HU")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

class StockRollback extends Error {}

export type StockError = "not_found" | "insufficient_stock";

export const inventoryRepo = {
  list(): InventoryItem[] {
    const items = db
      .prepare("SELECT * FROM inventory_items ORDER BY name COLLATE NOCASE, id")
      .all() as ItemRow[];
    const allocations = db.prepare(SELECT_ALLOCATIONS).all() as InventoryAllocation[];
    const byItem = new Map<number, InventoryAllocation[]>();
    for (const a of allocations) {
      const list = byItem.get(a.item_id) ?? [];
      list.push(a);
      byItem.set(a.item_id, list);
    }
    return items.map((i) => withAllocations(i, byItem.get(i.id) ?? []));
  },

  findById(id: number): InventoryItem | undefined {
    const row = db.prepare("SELECT * FROM inventory_items WHERE id = ?").get(id) as
      | ItemRow
      | undefined;
    if (!row) return undefined;
    const allocations = db
      .prepare(
        "SELECT * FROM inventory_allocations WHERE item_id = ? ORDER BY COALESCE(given_on, substr(created_at, 1, 10)) DESC, id DESC"
      )
      .all(id) as InventoryAllocation[];
    return withAllocations(row, allocations);
  },

  findAllocation(id: number): InventoryAllocation | undefined {
    return db.prepare("SELECT * FROM inventory_allocations WHERE id = ?").get(id) as
      | InventoryAllocation
      | undefined;
  },

  create(input: ItemInput, createdBy: number | null): InventoryItem {
    const info = db
      .prepare("INSERT INTO inventory_items (name, quantity, note, created_by) VALUES (?, ?, ?, ?)")
      .run(input.name, input.quantity, input.note || null, createdBy);
    return this.findById(info.lastInsertRowid as number)!;
  },

  /** Refuses to shrink `quantity` below what's already handed out. */
  update(id: number, patch: Partial<ItemInput>): InventoryItem | StockError {
    const existing = this.findById(id);
    if (!existing) return "not_found";
    const quantity = patch.quantity ?? existing.quantity;
    if (quantity < existing.allocated) return "insufficient_stock";
    db.prepare(
      "UPDATE inventory_items SET name = ?, quantity = ?, note = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(
      patch.name ?? existing.name,
      quantity,
      patch.note !== undefined ? patch.note || null : existing.note,
      id
    );
    return this.findById(id)!;
  },

  remove(id: number) {
    db.prepare("DELETE FROM inventory_items WHERE id = ?").run(id);
  },

  /** Hands out units; fails if the item doesn't have that many left in stock. */
  allocate(itemId: number, input: AllocationInput, createdBy: number | null): InventoryItem | StockError {
    return db.transaction(() => {
      const item = db.prepare("SELECT quantity FROM inventory_items WHERE id = ?").get(itemId) as
        | { quantity: number }
        | undefined;
      if (!item) return "not_found" as const;
      if (allocatedFor(itemId) + input.quantity > item.quantity) return "insufficient_stock" as const;
      db.prepare(
        `INSERT INTO inventory_allocations (item_id, holder, quantity, given_on, note, created_by)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(itemId, input.holder, input.quantity, input.given_on || null, input.note || null, createdBy);
      return this.findById(itemId)!;
    })();
  },

  updateAllocation(id: number, patch: Partial<AllocationInput>): InventoryItem | StockError {
    return db.transaction(() => {
      const existing = this.findAllocation(id);
      if (!existing) return "not_found" as const;
      const item = db
        .prepare("SELECT quantity FROM inventory_items WHERE id = ?")
        .get(existing.item_id) as { quantity: number };
      const quantity = patch.quantity ?? existing.quantity;
      if (allocatedFor(existing.item_id, id) + quantity > item.quantity) {
        return "insufficient_stock" as const;
      }
      db.prepare(
        `UPDATE inventory_allocations SET holder = ?, quantity = ?, given_on = ?, note = ?,
           updated_at = datetime('now') WHERE id = ?`
      ).run(
        patch.holder ?? existing.holder,
        quantity,
        patch.given_on !== undefined ? patch.given_on || null : existing.given_on,
        patch.note !== undefined ? patch.note || null : existing.note,
        id
      );
      return this.findById(existing.item_id)!;
    })();
  },

  /**
   * Saves the item's fields and sets each listed holder's total to an absolute
   * count, all or nothing. Raising a holder adds one new entry for the
   * difference (dated `givenOn`); lowering one trims their newest entries
   * first, so older hand-outs keep their dates and notes.
   */
  bulkUpdate(
    id: number,
    input: Partial<ItemInput> & {
      given_on?: string | null;
      holdings?: { holder: string; quantity: number }[];
    },
    createdBy: number | null
  ): InventoryItem | StockError {
    try {
      return db.transaction(() => {
        const existing = this.findById(id);
        if (!existing) return "not_found" as const;

        const updateQty = db.prepare(
          "UPDATE inventory_allocations SET quantity = ?, updated_at = datetime('now') WHERE id = ?"
        );
        const del = db.prepare("DELETE FROM inventory_allocations WHERE id = ?");
        const insert = db.prepare(
          `INSERT INTO inventory_allocations (item_id, holder, quantity, given_on, note, created_by)
           VALUES (?, ?, ?, ?, NULL, ?)`
        );

        for (const h of input.holdings ?? []) {
          const key = holderKey(h.holder);
          // existing.allocations is newest first.
          const mine = existing.allocations.filter((a) => holderKey(a.holder) === key);
          const current = mine.reduce((acc, a) => acc + a.quantity, 0);
          if (h.quantity > current) {
            insert.run(id, h.holder.trim(), h.quantity - current, input.given_on || null, createdBy);
          } else if (h.quantity < current) {
            let toRemove = current - h.quantity;
            for (const a of mine) {
              if (toRemove <= 0) break;
              if (a.quantity <= toRemove) {
                del.run(a.id);
                toRemove -= a.quantity;
              } else {
                updateQty.run(a.quantity - toRemove, a.id);
                toRemove = 0;
              }
            }
          }
        }

        const quantity = input.quantity ?? existing.quantity;
        if (allocatedFor(id) > quantity) throw new StockRollback();
        db.prepare(
          "UPDATE inventory_items SET name = ?, quantity = ?, note = ?, updated_at = datetime('now') WHERE id = ?"
        ).run(
          input.name ?? existing.name,
          quantity,
          input.note !== undefined ? input.note || null : existing.note,
          id
        );
        return this.findById(id)!;
      })();
    } catch (err) {
      if (err instanceof StockRollback) return "insufficient_stock";
      throw err;
    }
  },

  /** Takes units back into stock (or forgets a mistaken entry). */
  removeAllocation(id: number): InventoryItem | undefined {
    const existing = this.findAllocation(id);
    if (!existing) return undefined;
    db.prepare("DELETE FROM inventory_allocations WHERE id = ?").run(id);
    return this.findById(existing.item_id);
  },
};
