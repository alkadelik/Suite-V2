import { describe, expect, it } from "vitest"
import { resolveForAction } from "./taskActions"

describe("Command Center task actions", () => {
  it("deep-links memo reviews to the existing order memo drawer", () => {
    const resolution = resolveForAction("review_memos")

    expect(resolution.type).toBe("navigate")
    if (resolution.type !== "navigate") return

    const orderId = "cc187320-a9bb-4c83-9427-76e2065150eb"
    const destination = typeof resolution.to === "function" ? resolution.to(orderId) : resolution.to

    expect(destination).toEqual({
      path: "/orders",
      query: { order_id: orderId, view: "memos" },
    })
  })

  it("keeps restock actions local to the Command Center", () => {
    const resolution = resolveForAction("add_stock")

    expect(resolution).toEqual({ type: "local" })
  })
})
