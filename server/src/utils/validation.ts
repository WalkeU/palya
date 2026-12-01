import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

export const changePasswordSchema = z
  .object({
    newPassword: z.string().min(10, "A jelszónak legalább 10 karakter hosszúnak kell lennie"),
    newPasswordConfirm: z.string().min(1),
    nickname: z.string().trim().min(1, "A becenév megadása kötelező").max(40),
  })
  .refine((data) => data.newPassword === data.newPasswordConfirm, {
    message: "A két jelszó nem egyezik",
    path: ["newPasswordConfirm"],
  });

export const createUserSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
});

// Stages are user-editable (Beállítások), so the allowed set is checked
// against the saved list in the routes, not baked into the schema.
const stageEnum = z.string().min(1).max(40);
const scaleValue = z.number().int().min(1).max(5).nullable().optional();
const closedReasonEnum = z
  .enum(["not_interested", "failed", "completed"])
  .nullable()
  .optional();

const nameOrBusinessRefine = (data: { name?: string | null; business?: string | null }) =>
  !!(data.name && data.name.trim()) || !!(data.business && data.business.trim());
const nameOrBusinessMessage = {
  message: "A név vagy az üzlet megadása kötelező",
  path: ["name"],
};

export const createCustomerSchema = z
  .object({
    name: z.string().trim().max(200).nullable().optional(),
    business: z.string().trim().max(200).nullable().optional(),
    phone: z.string().trim().max(50).nullable().optional(),
    email: z.string().trim().max(200).nullable().optional(),
    note: z.string().trim().max(5000).nullable().optional(),
    stage: stageEnum.default("potential"),
    priority: scaleValue,
    motivation: scaleValue,
    assignee_id: z.number().int().nullable().optional(),
  })
  .refine(nameOrBusinessRefine, nameOrBusinessMessage);

export const updateCustomerSchema = z.object({
  name: z.string().trim().max(200).nullable().optional(),
  business: z.string().trim().max(200).nullable().optional(),
  phone: z.string().trim().max(50).nullable().optional(),
  email: z.string().trim().max(200).nullable().optional(),
  note: z.string().trim().max(5000).nullable().optional(),
  stage: stageEnum.optional(),
  priority: scaleValue,
  motivation: scaleValue,
  closed_reason: closedReasonEnum,
  assignee_id: z.number().int().nullable().optional(),
});

export { nameOrBusinessRefine };

export const reorderSchema = z.object({
  stage: stageEnum,
  orderedIds: z.array(z.number().int()),
});

export const createCommentSchema = z.object({
  text: z.string().trim().min(1, "A komment nem lehet üres").max(3000),
});

const taskStageEnum = z.string().min(1).max(40);

const tagIdsField = z.array(z.number().int()).optional();

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, "A cím megadása kötelező").max(200),
  description: z.string().trim().max(5000).nullable().optional(),
  stage: taskStageEnum.default("backlog"),
  assignee_id: z.number().int().nullable().optional(),
  tag_ids: tagIdsField,
  parent_task_id: z.number().int().nullable().optional(),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  stage: taskStageEnum.optional(),
  assignee_id: z.number().int().nullable().optional(),
  highlighted: z.boolean().optional(),
  tag_ids: tagIdsField,
});

export const TAG_COLORS = [
  "#d99a3d",
  "#4d7ea8",
  "#7c6bb0",
  "#3a8a74",
  "#c85a4a",
  "#c15b8c",
] as const;

export const createTagSchema = z.object({
  name: z.string().trim().min(1, "A név megadása kötelező").max(30),
  color: z.enum(TAG_COLORS),
});

export const taskReorderSchema = z.object({
  stage: taskStageEnum,
  orderedIds: z.array(z.number().int()),
});

export const updateProfileSchema = z.object({
  nickname: z.string().trim().min(1, "A becenév megadása kötelező").max(40),
  avatar: z
    .string()
    .max(400_000, "A kép túl nagy")
    .regex(/^data:image\/(png|jpe?g|webp);base64,/, "Érvénytelen kép formátum")
    .nullable()
    .optional(),
});

export const createNoteSchema = z.object({
  text: z.string().trim().min(1, "A jegyzet nem lehet üres").max(500),
  color: z.enum(TAG_COLORS).optional(),
  poll: z
    .object({
      type: z.enum(["single", "multiple"]),
      options: z
        .array(z.string().trim().min(1, "Az opció nem lehet üres").max(120))
        .min(2, "Legalább 2 opció szükséges")
        .max(10, "Legfeljebb 10 opció adható meg"),
    })
    .optional(),
});

export const updateNoteSchema = z.object({
  text: z.string().trim().min(1, "A jegyzet nem lehet üres").max(500).optional(),
  color: z.enum(TAG_COLORS).optional(),
  pollOptions: z
    .array(
      z.object({
        id: z.number().int().optional(),
        text: z.string().trim().min(1, "Az opció nem lehet üres").max(120),
      })
    )
    .min(2, "Legalább 2 opció szükséges")
    .max(10, "Legfeljebb 10 opció adható meg")
    .optional(),
});

export const voteNoteSchema = z.object({
  optionId: z.number().int(),
});

export const reorderNotesSchema = z.object({
  orderedIds: z.array(z.number().int()),
});

const linkUrlField = z
  .string()
  .trim()
  .max(2000)
  .refine(
    (v) => {
      try {
        const u = new URL(v);
        return u.protocol === "http:" || u.protocol === "https:";
      } catch {
        return false;
      }
    },
    { message: "Érvénytelen link (http:// vagy https:// szükséges)" }
  );

// Keep in sync with LINK_ICON_NAMES in client/src/components/icons.tsx.
export const LINK_ICON_NAMES = [
  "link-2",
  "globe",
  "image",
  "calendar",
  "file-text",
  "mail",
  "map-pin",
  "github",
  "slack",
  "video",
  "book-open",
  "folder",
  "users",
  "shopping-cart",
  "message-circle",
] as const;

const linkIconField = z.enum(LINK_ICON_NAMES).nullable().optional();

export const createLinkSchema = z.object({
  label: z.string().trim().min(1, "A név megadása kötelező").max(60),
  url: linkUrlField,
  icon: linkIconField,
});

export const updateLinkSchema = z.object({
  label: z.string().trim().min(1).max(60).optional(),
  url: linkUrlField.optional(),
  icon: linkIconField,
});

// Keep in sync with EXPENSE_CATEGORIES in client/src/types.ts.
export const EXPENSE_CATEGORIES = [
  "software",
  "equipment",
  "marketing",
  "travel",
  "office",
  "other",
] as const;

// Amounts are whole forints - HUF has no fractional unit in everyday use.
const expenseAmountField = z
  .number()
  .int("Az összeg csak egész szám lehet")
  .min(1, "Az összegnek pozitívnak kell lennie")
  .max(1_000_000_000);
const expenseDateField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Érvénytelen dátum")
  .refine((v) => {
    // Round-trip check: rejects calendar-invalid days like 2026-02-31,
    // which Date.parse would silently roll over into March.
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  }, "Érvénytelen dátum");

export const createExpenseSchema = z.object({
  title: z.string().trim().min(1, "A megnevezés megadása kötelező").max(120),
  amount: expenseAmountField,
  spent_on: expenseDateField,
  category: z.enum(EXPENSE_CATEGORIES).default("other"),
  paid_by: z.number().int().nullable().optional(),
  note: z.string().trim().max(1000).nullable().optional(),
  settled: z.boolean().optional(),
  split_with: z.array(z.number().int()).max(200).optional(),
});

export const updateExpenseSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  amount: expenseAmountField.optional(),
  spent_on: expenseDateField.optional(),
  category: z.enum(EXPENSE_CATEGORIES).optional(),
  paid_by: z.number().int().nullable().optional(),
  note: z.string().trim().max(1000).nullable().optional(),
  settled: z.boolean().optional(),
  split_with: z.array(z.number().int()).max(200).optional(),
});

const inventoryQuantityField = z.number().int().min(0).max(1_000_000);
const optionalDateField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Érvénytelen dátum")
  .nullable()
  .optional();

export const createInventoryItemSchema = z.object({
  name: z.string().trim().min(1, "A megnevezés megadása kötelező").max(120),
  quantity: inventoryQuantityField.default(0),
  note: z.string().trim().max(2000).nullable().optional(),
});

export const updateInventoryItemSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  quantity: inventoryQuantityField.optional(),
  note: z.string().trim().max(2000).nullable().optional(),
});

export const createInventoryAllocationSchema = z.object({
  holder: z.string().trim().min(1, "Add meg, kinél van").max(120),
  quantity: z.number().int().min(1).max(1_000_000),
  given_on: optionalDateField,
  note: z.string().trim().max(1000).nullable().optional(),
});

export const updateInventoryAllocationSchema = createInventoryAllocationSchema.partial();

// One save from the item's management panel: item fields plus the absolute
// per-holder counts the user changed ("Kovács Kft.: 24").
export const bulkInventorySchema = updateInventoryItemSchema.extend({
  given_on: optionalDateField,
  holdings: z
    .array(
      z.object({
        holder: z.string().trim().min(1).max(120),
        quantity: z.number().int().min(0).max(1_000_000),
      })
    )
    .max(5000)
    .optional(),
});

export const settleExpensesSchema = z.object({
  ids: z.array(z.number().int()).min(1).max(5000),
});

function stageListSchema(min: number) {
  return z
    .array(
      z.object({
        key: z.string().min(1).max(40).optional(),
        label: z.string().trim().min(1).max(30),
        accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
      })
    )
    .min(min)
    .max(12)
    .refine(
      (l) => {
        const keys = l.map((s) => s.key).filter(Boolean);
        return new Set(keys).size === keys.length;
      },
      { message: "Duplikált állapot kulcs" }
    );
}

// Customer stage key -> ordered steps ("Lépések"); keys unique across stages.
const milestoneMapSchema = z
  .record(
    z.string().min(1).max(40),
    z
      .array(
        z.object({
          key: z.string().min(1).max(40).optional(),
          label: z.string().trim().min(1).max(40),
        })
      )
      .max(10)
  )
  .refine(
    (m) => {
      const keys = Object.values(m).flatMap((l) => l.map((s) => s.key).filter(Boolean));
      return new Set(keys).size === keys.length;
    },
    { message: "Duplikált lépés kulcs" }
  );

export const setMilestoneSchema = z.object({ done: z.boolean() });

export const updateAppSettingsSchema = z.object({
  linksEnabled: z.boolean().optional(),
  autoCloseDays: z.number().int().min(1).max(365).optional(),
  customerPrimaryField: z.enum(["name", "business"]).optional(),
  expenseSplitEnabled: z.boolean().optional(),
  customerAssigneeEnabled: z.boolean().optional(),
  customerStages: stageListSchema(1).optional(),
  customerMilestones: milestoneMapSchema.optional(),
  taskStages: stageListSchema(1)
    .refine((l) => l.some((s) => s.key === "done"), {
      message: "A Done állapot nem törölhető",
    })
    .optional(),
});

export const changeOwnPasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "A jelenlegi jelszó megadása kötelező"),
    newPassword: z.string().min(10, "A jelszónak legalább 10 karakter hosszúnak kell lennie"),
    newPasswordConfirm: z.string().min(1),
  })
  .refine((data) => data.newPassword === data.newPasswordConfirm, {
    message: "A két jelszó nem egyezik",
    path: ["newPasswordConfirm"],
  });
