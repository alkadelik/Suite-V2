<template>
  <div>
    <!-- Mobile page header (reuses the app-wide PageHeader like Inventory et al.) -->
    <PageHeader title="Home" />

    <div class="p-4 pt-5 md:pt-4">
      <div class="mx-auto mt-6 max-w-[1400px] space-y-6">
        <!-- Full-width top section -->
        <DashboardGreeting
          :first-name="worklist?.firstName"
          :count="worklist?.count ?? 0"
          :loading="worklistQuery.isPending.value"
        />

        <!-- Quick Overview now opens in a modal -->
        <div class="flex justify-center">
          <button
            type="button"
            class="bg-primary-50 border-primary-200 text-primary-700 flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium"
            @click="showOverview = true"
          >
            View Quick Overview
            <Icon name="arrow-right" size="16" />
          </button>
        </div>

        <HealthVitalsStrip
          :vitals="health?.vitals ?? []"
          :loading="healthQuery.isPending.value"
          :error="healthQuery.isError.value"
        />

        <hr class="border-gray-200" />

        <QuickActionRow />

        <!-- Two-column split: worklist + rail -->
        <div class="flex flex-col gap-6 xl:flex-row xl:items-start">
          <div class="min-w-0 flex-1 space-y-6">
            <Worklist
              :tasks="worklist?.tasks ?? []"
              :count="worklist?.count ?? 0"
              :loading="worklistQuery.isPending.value"
              :error="worklistQuery.isError.value"
              :resolve-local="resolveLocalTask"
            />
            <!-- Awareness rail renders BELOW the worklist on mobile (DASH-25) -->
            <AwarenessRail class="xl:hidden" />
          </div>

          <!-- Desktop rail: ~30% width, sticky so it stays in view while the worklist scrolls -->
          <AwarenessRail
            class="hidden shrink-0 xl:sticky xl:top-4 xl:block xl:max-h-[calc(100vh-6rem)] xl:w-[32%] xl:overflow-y-auto"
          />
        </div>
      </div>
    </div>

    <QuickOverviewModal
      :open="showOverview"
      :line="worklist?.summaryLine"
      @close="showOverview = false"
    />
    <AddReduceStockModal
      v-if="restockVariant && isHQ"
      :key="`dashboard-restock-add-${restockVariant.uid}`"
      :open="!!restockVariant"
      type="add"
      :variant-uid="restockVariant.uid"
      :product-name="restockVariant.name"
      :variant-attributes="restockVariant.attributes"
      :variant-cost-price="restockVariant.cost_price"
      :available-stock="restockVariant.sellable_stock ?? restockVariant.available_stock ?? 0"
      @success="handleRestockSuccess"
      @close="closeRestockFlow"
    />
    <TransferRequestStockDrawer
      v-if="restockVariant && activeLocationReady && !isHQ"
      :key="`dashboard-restock-request-${restockVariant.uid}`"
      :open="!!restockVariant"
      type="request"
      :variant-uid="restockVariant.uid"
      :product-name="restockVariant.name"
      :variant-attributes="restockVariant.attributes"
      :variant="restockVariant"
      @close="closeRestockFlow"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue"
import { useQueryClient } from "@tanstack/vue-query"
import PageHeader from "@components/PageHeader.vue"
import Icon from "@components/Icon.vue"
import { useGetDashboardHealth, useGetWorklist } from "../components/dashboard/api"
import DashboardGreeting from "../components/dashboard/DashboardGreeting.vue"
import QuickOverviewModal from "../components/dashboard/QuickOverviewModal.vue"
import HealthVitalsStrip from "../components/dashboard/HealthVitalsStrip.vue"
import QuickActionRow from "../components/dashboard/QuickActionRow.vue"
import Worklist from "../components/dashboard/Worklist.vue"
import AwarenessRail from "../components/dashboard/AwarenessRail.vue"
import AddReduceStockModal from "@modules/inventory/components/AddReduceStockModal.vue"
import TransferRequestStockDrawer from "@modules/inventory/components/TransferRequestStockDrawer.vue"
import { fetchProductVariant } from "@modules/inventory/api"
import { useSettingsStore } from "@modules/settings/store"
import type { IProductVariantDetails, IStockMutationSuccess } from "@modules/inventory/types"
import {
  removeWorklistTasks,
  stockAdditionClearsRestock,
} from "../components/dashboard/worklistCache"
import type { IRestockCondition, ITaskResolveEvent } from "../components/dashboard/types"

// Independent fetches: a slow worklist never blocks the health strip (DASH-19).
const healthQuery = useGetDashboardHealth()
const worklistQuery = useGetWorklist()
const health = computed(() => healthQuery.data.value)
const worklist = computed(() => worklistQuery.data.value)

const showOverview = ref(false)
const restockVariant = ref<IProductVariantDetails | null>(null)
const settingsStore = useSettingsStore()
const isHQ = computed(() => settingsStore.activeLocation?.is_hq || false)
const activeLocationReady = computed(() => !!settingsStore.activeLocation?.uid)
const queryClient = useQueryClient()
const restockCondition = ref<(IRestockCondition & { variantUid: string }) | null>(null)
let restockRequestToken = 0

async function resolveLocalTask(event: ITaskResolveEvent) {
  if (event.action !== "add_stock") throw new Error("This task action is unavailable")
  if (!activeLocationReady.value) throw new Error("Your active location is still loading")
  const task = worklist.value?.tasks.find((candidate) => candidate.id === event.targetId)
  if (!task?.restockCondition) throw new Error("This restock task is missing stock details")

  const requestToken = ++restockRequestToken
  let response: Awaited<ReturnType<typeof fetchProductVariant>>
  try {
    response = await fetchProductVariant(event.targetId)
  } catch (error) {
    if (requestToken !== restockRequestToken) return
    throw error
  }
  if (requestToken !== restockRequestToken) return
  restockCondition.value = { variantUid: event.targetId, ...task.restockCondition }
  restockVariant.value = response.data
}

function handleRestockSuccess(result: IStockMutationSuccess) {
  const condition = restockCondition.value
  if (
    result.type === "add" &&
    condition?.variantUid === result.variantUid &&
    stockAdditionClearsRestock(condition, result.quantity)
  ) {
    removeWorklistTasks(queryClient, [result.variantUid])
  }
}

function closeRestockFlow() {
  restockRequestToken++
  restockCondition.value = null
  restockVariant.value = null
}
</script>
