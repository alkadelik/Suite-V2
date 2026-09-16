import type { QueryClient } from "@tanstack/vue-query"
import { describe, expect, it, vi } from "vitest"
import { inventoryCache } from "./cache"

describe("inventoryCache stock changes", () => {
  it("refreshes Command Center tasks after inventory availability changes", () => {
    const invalidateQueries = vi.fn()
    const queryClient = { invalidateQueries } as unknown as QueryClient

    inventoryCache.stockChanged(queryClient)

    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["dashboard"],
      refetchType: "active",
    })
  })
})
