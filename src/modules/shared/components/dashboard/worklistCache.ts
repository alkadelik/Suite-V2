import type { QueryClient } from "@tanstack/vue-query"
import type { IRestockCondition, ITask, IWorklistResponse } from "./types"

/** Remove resolved cards/rows immediately while the server-backed refetch catches up. */
export function removeWorklistTasks(queryClient: QueryClient, ids: string[]) {
  const idSet = new Set(ids)
  queryClient.setQueryData<IWorklistResponse>(["dashboard", "worklist"], (old) => {
    if (!old) return old
    let removedCards = 0
    const tasks = old.tasks.reduce<ITask[]>((acc, task) => {
      if (idSet.has(task.id)) {
        removedCards++
        return acc
      }
      if (task.rows?.length) {
        const rows = task.rows.filter((row) => !idSet.has(row.id))
        if (rows.length === 0) {
          removedCards++
          return acc
        }
        acc.push({ ...task, rows })
        return acc
      }
      acc.push(task)
      return acc
    }, [])
    return { ...old, tasks, count: Math.max(0, old.count - removedCards) }
  })
}

/** The backend keeps restock tasks active at or below the reorder point. */
export function stockAdditionClearsRestock(
  condition: IRestockCondition | undefined,
  quantityAdded: number,
): boolean {
  if (
    !condition ||
    !Number.isFinite(condition.netAvailable) ||
    !Number.isFinite(condition.reorderPoint) ||
    !Number.isFinite(quantityAdded) ||
    quantityAdded <= 0
  )
    return false
  return condition.netAvailable + quantityAdded > condition.reorderPoint
}
