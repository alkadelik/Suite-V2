import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  routerPush: vi.fn(),
  setQueryData: vi.fn(),
  invalidateQueries: vi.fn(),
  toastError: vi.fn(),
}))

vi.mock("vue-router", () => ({ useRouter: () => ({ push: mocks.routerPush }) }))
vi.mock("@tanstack/vue-query", () => ({
  useQueryClient: () => ({
    setQueryData: mocks.setQueryData,
    invalidateQueries: mocks.invalidateQueries,
  }),
}))
vi.mock("@/composables/useToast", () => ({
  toast: { info: vi.fn(), success: vi.fn(), error: mocks.toastError },
}))
vi.mock("@/utils/error-handler", () => ({
  formatError: (error: unknown) => (error instanceof Error ? error.message : "Failed"),
}))

import { useTaskActions } from "./useTaskActions"

describe("Command Center local task actions", () => {
  beforeEach(() => vi.clearAllMocks())

  it("keeps the task button loading until the variant-loading handler finishes", async () => {
    let finishLoading: (() => void) | undefined
    const resolveLocal = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finishLoading = resolve
        }),
    )
    const { loadingIds, resolve } = useTaskActions({ resolveLocal })
    const event = { action: "add_stock" as const, targetId: "variant-1" }

    const pending = resolve(event)
    const duplicate = resolve(event)

    expect(resolveLocal).toHaveBeenCalledWith(event)
    expect(resolveLocal).toHaveBeenCalledTimes(1)
    expect(loadingIds.value).toContain("variant-1")

    await duplicate
    finishLoading?.()
    await pending

    expect(loadingIds.value).not.toContain("variant-1")
  })
})
