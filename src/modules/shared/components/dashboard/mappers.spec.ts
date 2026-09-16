import { describe, expect, it } from "vitest"
import { mapMemoTask, mapRestockTask, TASK_TYPE_ORDER } from "./mappers"
import type { IApiMemoTask, IApiRestockTask } from "./types"

const liveMemoTask: IApiMemoTask = {
  task_type: "memo_merchant_action",
  family: "memo",
  severity: "low",
  delivery_method: null,
  title_inputs: { count: 1, order_number: "NCC187320" },
  condition_inputs: { count: 1, order_uid: "cc187320-a9bb-4c83-9427-76e2065150eb" },
  resolving_action: "review_memos",
  ranking_inputs: { age_days: 22, money_at_risk: "49125.05" },
  rank: 1,
  detail_rows: [
    {
      memo_uid: "67ad0909-9851-4a9d-879c-9967b888f039",
      title: "Highness again oooo",
      severity: "low",
      awaiting: "merchant",
      age_days: 13,
    },
  ],
  batch: null,
  popup: null,
  item: null,
  order: {
    uid: "cc187320-a9bb-4c83-9427-76e2065150eb",
    order_number: "NCC187320",
    customer_name: "Daniel Obode",
    age_days: 22,
  },
}

const liveRestockTask: IApiRestockTask = {
  task_type: "restock_buy",
  family: "replenishment",
  severity: "medium",
  delivery_method: null,
  title_inputs: {
    item_name: "ABC",
    sku: "SKU-1782814034112-8hhmri5cu",
    available: 0,
    threshold: 3,
  },
  condition_inputs: {
    variant_uid: "33843534-cfc7-4093-85de-f82c55a19511",
    net_available: 0,
    reorder_point: 3,
  },
  resolving_action: "add_stock",
  ranking_inputs: { age_days: null, money_at_risk: null },
  rank: 1,
  detail_rows: null,
  batch: null,
  popup: null,
  item: {
    uid: "33843534-cfc7-4093-85de-f82c55a19511",
    name: "ABC",
    sku: "SKU-1782814034112-8hhmri5cu",
    item_class: "product",
    item_type: "product",
    sourcing: "bought",
    available: 0,
    threshold: 3,
    unit: "units",
  },
  order: null,
}

describe("Command Center memo tasks", () => {
  it("maps the populated staging contract to a safe order-level review card", () => {
    expect(mapMemoTask(liveMemoTask)).toEqual({
      id: "cc187320-a9bb-4c83-9427-76e2065150eb",
      variant: "flat",
      title: "Review 1 memo for #NCC187320",
      subtitle: "Daniel Obode  •  13 days awaiting your action",
      tags: [{ label: "Memo", color: "blue" }],
      tone: "plain",
      action: "review_memos",
      actionLabel: "Review",
      amountLabel: "₦49,125",
    })
  })

  it("keeps multiple memos grouped by order and reflects high severity", () => {
    const task = mapMemoTask({
      ...liveMemoTask,
      severity: "high",
      title_inputs: { ...liveMemoTask.title_inputs, count: 2 },
      detail_rows: [
        ...liveMemoTask.detail_rows,
        { ...liveMemoTask.detail_rows[0], memo_uid: "memo-2", age_days: 16 },
      ],
    })

    expect(task.variant).toBe("flat")
    expect(task.title).toBe("Review 2 memos for #NCC187320")
    expect(task.subtitle).toContain("16 days awaiting your action")
    expect(task.tone).toBe("danger")
  })

  it("orders merchant memo actions before restock and pickup reminders", () => {
    expect(TASK_TYPE_ORDER.memo_merchant_action).toBeLessThan(60)
    expect(TASK_TYPE_ORDER.memo_merchant_action).toBeLessThan(TASK_TYPE_ORDER.pickup_reminder)
  })
})

describe("Command Center restock tasks", () => {
  it("maps the populated staging contract with item details and the exact variant target", () => {
    expect(mapRestockTask(liveRestockTask, "product", 0)).toEqual({
      id: "33843534-cfc7-4093-85de-f82c55a19511",
      variant: "flat",
      title: "Buy ABC",
      subtitle: "0 units available  •  Reorder at 3 units",
      tags: [{ label: "Product", color: "alt" }],
      tone: "warning",
      action: "add_stock",
      actionLabel: "Add Stock",
      amountLabel: null,
      restockCondition: { netAvailable: 0, reorderPoint: 3 },
    })
  })

  it("does not send an unverified material UID into the product-variant stock flow", () => {
    const task = mapRestockTask(
      {
        ...liveRestockTask,
        condition_inputs: { ...liveRestockTask.condition_inputs, variant_uid: undefined },
      },
      "material",
      0,
    )

    expect(task.title).toBe("Buy ABC")
    expect(task.action).toBeUndefined()
    expect(task.actionLabel).toBeUndefined()
  })

  it("describes negative availability as a stock shortage", () => {
    const task = mapRestockTask(
      {
        ...liveRestockTask,
        title_inputs: { ...liveRestockTask.title_inputs, available: -4, threshold: 0 },
        condition_inputs: {
          ...liveRestockTask.condition_inputs,
          net_available: -4,
          reorder_point: 0,
        },
        item: liveRestockTask.item
          ? { ...liveRestockTask.item, available: -4, threshold: 0 }
          : null,
      },
      "product",
      0,
    )

    expect(task.subtitle).toContain("4 units short")
    expect(task.subtitle).toContain("Reorder at 0 units")
  })
})
