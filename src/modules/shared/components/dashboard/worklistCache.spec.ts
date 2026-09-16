import type { QueryClient } from "@tanstack/vue-query"
import { describe, expect, it, vi } from "vitest"
import { removeWorklistTasks, stockAdditionClearsRestock } from "./worklistCache"
import type { IWorklistResponse } from "./types"

describe("Command Center worklist cache", () => {
  it("removes a resolved flat card and decrements the visible task count", () => {
    const worklist: IWorklistResponse = {
      firstName: "Ada",
      count: 2,
      summaryLine: "Two things need attention",
      summaryLineSecondary: null,
      tasks: [
        {
          id: "variant-1",
          variant: "flat",
          title: "Buy ABC",
          subtitle: "0 units available",
          tags: [],
          tone: "warning",
        },
        {
          id: "order-1",
          variant: "flat",
          title: "Review memo",
          subtitle: null,
          tags: [],
          tone: "plain",
        },
      ],
    }
    let updated: IWorklistResponse | undefined
    const setQueryData = vi.fn(
      (_key: readonly unknown[], updater: (old: IWorklistResponse) => IWorklistResponse) => {
        updated = updater(worklist)
      },
    )
    const queryClient = { setQueryData } as unknown as QueryClient

    removeWorklistTasks(queryClient, ["variant-1"])

    expect(updated?.count).toBe(1)
    expect(updated?.tasks.map((task) => task.id)).toEqual(["order-1"])
  })

  it("clears only when added stock moves net availability above the reorder point", () => {
    const condition = { netAvailable: -4, reorderPoint: 0 }

    expect(stockAdditionClearsRestock(condition, 4)).toBe(false)
    expect(stockAdditionClearsRestock(condition, 5)).toBe(true)
    expect(stockAdditionClearsRestock(condition, 0)).toBe(false)
  })
})
