import { beforeEach, describe, expect, it } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import { useAuthStore } from "../store"

describe("auth store logout", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  it("clears every persisted store that holds account or store data", () => {
    for (const key of ["auth", "settings", "production", "expenses", "reports"]) {
      localStorage.setItem(key, "{}")
    }
    localStorage.setItem("walkthroughs", "{}")
    localStorage.setItem("user_consent", "granted")

    useAuthStore().logout()

    for (const key of ["auth", "settings", "production", "expenses", "reports"]) {
      expect(localStorage.getItem(key)).toBeNull()
    }
    expect(localStorage.getItem("walkthroughs")).toBe("{}")
    expect(localStorage.getItem("user_consent")).toBe("granted")
  })
})
