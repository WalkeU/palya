import { Router, type Response } from "express";
import { inventoryRepo, type InventoryItem, type StockError } from "../repositories/inventory";
import {
  bulkInventorySchema,
  createInventoryAllocationSchema,
  createInventoryItemSchema,
  updateInventoryAllocationSchema,
  updateInventoryItemSchema,
} from "../utils/validation";
import { requireAuth } from "../middleware/auth";

export const inventoryRouter = Router();

inventoryRouter.use(requireAuth);

function parseId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) ? id : null;
}

function sendItem(res: Response, result: InventoryItem | StockError | undefined) {
  if (result === undefined || result === "not_found") {
    return res.status(404).json({ error: "not_found" });
  }
  if (result === "insufficient_stock") {
    return res.status(400).json({ error: "insufficient_stock" });
  }
  res.json({ item: result });
}

inventoryRouter.get("/", (_req, res) => {
  res.json({ items: inventoryRepo.list() });
});

inventoryRouter.post("/", (req, res) => {
  const parsed = createInventoryItemSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "invalid_input" });
  const user = (req as any).user;
  res.status(201).json({ item: inventoryRepo.create(parsed.data, user.id) });
});

inventoryRouter.patch("/allocations/:allocId", (req, res) => {
  const id = parseId(req.params.allocId);
  if (id === null) return res.status(400).json({ error: "invalid_id" });
  const parsed = updateInventoryAllocationSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "invalid_input" });
  sendItem(res, inventoryRepo.updateAllocation(id, parsed.data));
});

inventoryRouter.delete("/allocations/:allocId", (req, res) => {
  const id = parseId(req.params.allocId);
  if (id === null) return res.status(400).json({ error: "invalid_id" });
  sendItem(res, inventoryRepo.removeAllocation(id));
});

inventoryRouter.patch("/:id", (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(400).json({ error: "invalid_id" });
  const parsed = updateInventoryItemSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "invalid_input" });
  sendItem(res, inventoryRepo.update(id, parsed.data));
});

inventoryRouter.put("/:id/bulk", (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(400).json({ error: "invalid_id" });
  const parsed = bulkInventorySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "invalid_input" });
  const user = (req as any).user;
  sendItem(res, inventoryRepo.bulkUpdate(id, parsed.data, user.id));
});

inventoryRouter.delete("/:id", (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(400).json({ error: "invalid_id" });
  inventoryRepo.remove(id);
  res.json({ ok: true });
});

inventoryRouter.post("/:id/allocations", (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(400).json({ error: "invalid_id" });
  const parsed = createInventoryAllocationSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "invalid_input" });
  const user = (req as any).user;
  const result = inventoryRepo.allocate(id, parsed.data, user.id);
  if (typeof result === "object") return res.status(201).json({ item: result });
  sendItem(res, result);
});
