import { ref } from "vue"
import { useRouter } from "vue-router"
import { useQueryClient } from "@tanstack/vue-query"
import { toast } from "@/composables/useToast"
import { formatError } from "@/utils/error-handler"
import { resolveForAction } from "./taskActions"
import { removeWorklistTasks } from "./worklistCache"
import type { ITaskResolveEvent } from "./types"

interface TaskActionOptions {
  /** Resolve page-owned flows, such as opening the dashboard's stock modal. */
  resolveLocal?: (event: ITaskResolveEvent) => Promise<void> | void
}

/**
 * Wires worklist task/row/bulk actions to their resolution (DASH-24), reusing
 * the app's existing endpoints (see taskActions.ts).
 *
 * - Single-call actions hit the endpoint, then optimistically remove the
 *   resolved item from the list immediately (before the re-fetch confirms it),
 *   and invalidate so the dashboard re-syncs with the server.
 * - Multi-step actions navigate to the existing page/flow.
 * - On failure the card stays actionable and a specific error toast is shown.
 * - Bulk actions resolve every row or report how many failed.
 */
export function useTaskActions(options: TaskActionOptions = {}) {
  const router = useRouter()
  const queryClient = useQueryClient()
  /** Target ids with an action in flight — drives per-row/card button loading. */
  const loadingIds = ref<string[]>([])

  async function resolve(event: ITaskResolveEvent) {
    const resolution = resolveForAction(event.action)

    // Page-owned flows still use this composable's loading and error handling.
    if (resolution.type === "local") {
      if (loadingIds.value.includes(event.targetId)) return
      loadingIds.value = [...loadingIds.value, event.targetId]
      try {
        if (!options.resolveLocal) throw new Error("This task action is unavailable")
        await options.resolveLocal(event)
      } catch (error) {
        toast.error(formatError(error))
      } finally {
        loadingIds.value = loadingIds.value.filter((id) => id !== event.targetId)
      }
      return
    }

    // Multi-step actions: send the merchant to the existing flow to finish there.
    if (resolution.type === "navigate") {
      toast.info(resolution.message)
      const destination =
        typeof resolution.to === "function" ? resolution.to(event.targetId) : resolution.to
      await router.push(destination)
      return
    }

    // Single-call actions: hit the endpoint(s).
    const targets = event.rowIds?.length ? event.rowIds : [event.targetId]
    const inFlight = Array.from(new Set([event.targetId, ...targets]))
    loadingIds.value = [...loadingIds.value, ...inFlight]

    try {
      const results = await Promise.allSettled(
        targets.map((id) => resolution.request(id).then(() => id)),
      )
      const succeededIds = results
        .filter((r): r is PromiseFulfilledResult<string> => r.status === "fulfilled")
        .map((r) => r.value)
      const failed = results.length - succeededIds.length

      // Remove resolved items immediately, then re-fetch to confirm.
      if (succeededIds.length) {
        removeWorklistTasks(queryClient, succeededIds)
        void queryClient.invalidateQueries({ queryKey: ["dashboard"] })
      }

      if (failed === 0) {
        toast.success(targets.length > 1 ? "All tasks resolved" : resolution.successMessage)
      } else {
        const firstError = results.find((r): r is PromiseRejectedResult => r.status === "rejected")
        const detail = firstError ? formatError(firstError.reason) : "Some tasks failed"
        toast.error(
          targets.length > 1 ? `${failed} of ${targets.length} couldn't be completed` : detail,
        )
      }
    } catch (error) {
      toast.error(formatError(error))
    } finally {
      loadingIds.value = loadingIds.value.filter((id) => !inFlight.includes(id))
    }
  }

  return { loadingIds, resolve }
}
