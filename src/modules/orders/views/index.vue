<script setup lang="ts">
import AppButton from "@components/AppButton.vue"
import DataTable from "@components/DataTable.vue"
import EmptyState from "@components/EmptyState.vue"
import TextField from "@components/form/TextField.vue"
import SectionHeader from "@components/SectionHeader.vue"
import PageHeader from "@components/PageHeader.vue"
import { useMediaQuery } from "@vueuse/core"
import { computed, ref, watch } from "vue"
import DropdownMenu from "@components/DropdownMenu.vue"
import Chip from "@components/Chip.vue"
import { TOrder, TShipmentRow } from "../types"
import { TableColumn } from "@components/DataTable.vue"
import { toShipmentRow } from "../utilities"
import ShipmentDetailsDrawer from "../components/shipments/ShipmentDetailsDrawer.vue"
import CreateOrderDrawer from "../components/CreateOrderDrawer.vue"
import VoidDeleteOrder from "../components/VoidDeleteOrder.vue"
import ConfirmationModal from "@components/ConfirmationModal.vue"
import {
  useCancelOrder,
  useDeleteOrder,
  useFindOrderShipment,
  useGenerateInvoice,
  useGenerateReceipt,
  useGetOrderDashboard,
  useGetOrderById,
  useGetOrders,
  useMarkOrderAsPaid,
  useVoidOrder,
} from "../api"
import { displayError } from "@/utils/error-handler"
import { toast } from "@/composables/useToast"
import {
  anonymousCustomer,
  ORDER_COLUMNS,
  ORDER_PAYMENT_METHODS,
  ORDER_STATUS_TAB,
} from "../constants"
import { startCase } from "@/utils/format-strings"
import OrderCard from "../components/OrderCard.vue"
import FulfilOrderModal from "../components/FulfilOrderModal.vue"
import OrderMemoDrawer from "../components/OrderMemoDrawer.vue"
import OrderPaymentDrawer from "../components/OrderPaymentDrawer.vue"
import Tabs from "@components/Tabs.vue"
import { useFormatCurrency } from "@/composables/useFormatCurrency"
import { useRoute, useRouter } from "vue-router"
import { useDebouncedRef } from "@/composables/useDebouncedRef"
import ProductAvatar from "@components/ProductAvatar.vue"
import { usePremiumAccess } from "@/composables/usePremiumAccess"
import { useQueryClient } from "@tanstack/vue-query"
import OrderDetailsDrawer from "../components/OrderDetailsDrawer.vue"
import StatCard from "@components/StatCard.vue"
import OrderFiltersDrawer from "../components/OrderFiltersDrawer.vue"
import SelectField from "@components/form/SelectField.vue"
import Icon from "@components/Icon.vue"

const openCreate = ref(false)
const openVoid = ref(false)
const openDelete = ref(false)
const openMemo = ref(false)
const openFulfil = ref(false)
const openPayment = ref(false)
const openDetails = ref(false)
const openMarkPaid = ref(false)
const openCancel = ref(false)
const markPaidMethod = ref(ORDER_PAYMENT_METHODS[0])
const selectedOrder = ref<TOrder | null>(null)
const status = ref(ORDER_STATUS_TAB[0].key)

/** Open-memo flag sits in its own unlabelled column, just before Actions */
const orderColumns = computed(() => {
  const columns = ORDER_COLUMNS.filter((v) =>
    status.value === "voided" ? v.accessor !== "actions" : true,
  )
  const actionsIndex = columns.findIndex((v) => v.accessor === "actions")
  const memoColumn: TableColumn<TOrder> = { header: "", accessor: "open_memos" }

  return actionsIndex === -1
    ? [...columns, memoColumn]
    : [...columns.slice(0, actionsIndex), memoColumn, ...columns.slice(actionsIndex)]
})

const openMemoCount = (order: TOrder) => order.open_memos_count ?? 0

const { format } = useFormatCurrency()
const queryClient = useQueryClient()

const {
  data: orderDashboard,
  isPending: isLoadingStats,
  refetch: refetchStats,
} = useGetOrderDashboard()

const orderMetrics = computed(() => {
  const { current, change } = orderDashboard?.value || {}

  return [
    {
      label: "Orders",
      value: current?.order_count || 0,
      icon: "user-octagon",
      iconClass: "md:text-green-700",
      percentage: change?.order_count_pct || 0,
    },
    {
      label: "Receivables",
      value: format(current?.total_outstanding || 0),
      icon: "user-octagon",
      iconClass: "md:text-bloom-700",
      percentage: change?.total_outstanding_pct || 0,
    },
    {
      label: "Volume",
      value: format(current?.total_amount || 0),
      icon: "user-circle-add",
      iconClass: "md:text-bloom-700",
      percentage: change?.total_amount_pct || 0,
    },
    {
      label: "Fulfilled",
      value: current?.fulfilled_count || 0,
      icon: "user-circle-add",
      iconClass: "md:text-bloom-700",
      percentage: change?.fulfilled_count_pct || 0,
    },
  ]
})

const showFilter = ref(false)
const isMobile = useMediaQuery("(max-width: 768px)")

const page = ref(1)
const itemsPerPage = ref(10)
const searchQuery = ref("")
const debouncedSearch = useDebouncedRef(searchQuery, 750)
const activeFilters = ref<Record<string, string>>({})

const activeFilterCount = computed(() => Object.keys(activeFilters.value).length)

const handleApplyFilters = (filters: Record<string, string>) => {
  activeFilters.value = filters
  page.value = 1
}

const computedParams = computed(() => {
  const params: Record<string, string> = {}
  if (debouncedSearch.value) params.search = debouncedSearch.value
  if (status.value && status.value !== "all") {
    if (status.value === "offline") {
      params.payment_source = "offline"
      params.payment_status = "unpaid"
    } else if (status.value.includes("paid")) {
      params.payment_status = status.value
    } else {
      params.fulfilment_status = status.value
    }
  }
  params.offset = ((debouncedSearch.value ? 0 : page.value - 1) * itemsPerPage.value).toString()
  params.limit = itemsPerPage.value.toString()
  Object.assign(params, activeFilters.value)
  return params
})

const { data: orders, isPending, isFetching, refetch } = useGetOrders(computedParams)
const { checkPremiumAccess } = usePremiumAccess()

// Function to handle opening create order drawer
const handleOpenCreate = () => {
  // Check premium access before opening drawer
  if (!checkPremiumAccess()) return

  // if (isMobile.value) openCreate.value = true
  // else
  router.push("/orders/add")
}

const handleRefresh = () => {
  // Invalidate every orders list query — all status tabs share the ["orders", params]
  // prefix — plus the dashboard, so inactive tabs and stat cards refresh too (not just
  // the currently active tab). See LYW-2615.
  queryClient.invalidateQueries({ queryKey: ["orders"] })
  queryClient.invalidateQueries({ queryKey: ["orders-dashboard"] })
  refetch()
  refetchStats()
}

// An offline order is an unpaid order whose payment source is offline. The list
// response may omit payment_source, so fall back to the active "Offline" tab.
const isOfflineOrder = (item: TOrder) =>
  item.payment_status === "unpaid" &&
  (item.payment_source === "offline" || status.value === "offline")

const getActionItems = (item: TOrder) => [
  {
    label: "View memos",
    icon: "eye",
    action: () => {
      selectedOrder.value = item
      openMemo.value = true
    },
  },
  // Mark as Paid - only for unpaid or partially paid orders
  ...(item.payment_status !== "paid"
    ? [
        {
          label: "Mark as Paid",
          icon: "money-add",
          action: () => {
            selectedOrder.value = item
            openMarkPaid.value = true
          },
        },
      ]
    : []),
  // Share receipt - only for partially paid or paid orders
  ...(item.payment_status === "paid" || item.payment_status === "partially_paid"
    ? [
        {
          label: "Share receipt",
          icon: "share",
          action: () => handleShareReceipt(item),
        },
      ]
    : []),
  // Share invoice - only for partially paid or unpaid orders
  ...(item.payment_status === "unpaid" || item.payment_status === "partially_paid"
    ? [
        {
          label: "Share invoice",
          icon: "share",
          action: () => handleShareInvoice(item),
        },
      ]
    : []),
  // Share payment link - only for partially paid or unpaid orders
  ...(item.payment_status === "unpaid" || item.payment_status === "partially_paid"
    ? [
        {
          label: "Share payment link",
          icon: "share",
          action: () => handleSharePaymentLink(item),
        },
      ]
    : []),
  // Update Payment - only for unpaid or partially paid orders
  ...(item.payment_status !== "paid"
    ? [
        {
          label: "Update Payment",
          icon: "money-add",
          action: () => {
            selectedOrder.value = item
            openPayment.value = true
          },
        },
      ]
    : []),
  ...(item.fulfilment_status !== "fulfilled"
    ? [
        {
          label: "Fulfill Order",
          icon: "money-add",
          action: () => {
            selectedOrder.value = item
            openFulfil.value = true
          },
        },
      ]
    : []),
  // { divider: true },
  ...((item.fulfilment_status === "fulfilled" || item.payment_status !== "unpaid") &&
  !item.source?.includes("storefront")
    ? [
        {
          label: "Void Order",
          icon: "trash",
          class: "text-red-600 hover:bg-red-50",
          iconClass: "text-red-600",
          action: () => {
            selectedOrder.value = item
            openVoid.value = true
          },
        },
      ]
    : []),
  // Cancel Order - offline (unpaid) orders only
  ...(isOfflineOrder(item)
    ? [
        {
          label: "Cancel Order",
          icon: "trash",
          class: "text-red-600 hover:bg-red-50",
          iconClass: "text-red-600",
          action: () => {
            selectedOrder.value = item
            openCancel.value = true
          },
        },
      ]
    : []),
  ...(item.fulfilment_status !== "fulfilled" &&
  item.payment_status === "unpaid" &&
  !item.source?.includes("storefront")
    ? [
        {
          label: "Delete Order",
          icon: "trash",
          class: "text-red-600 hover:bg-red-50",
          iconClass: "text-red-600",
          action: () => {
            selectedOrder.value = item
            openDelete.value = true
          },
        },
      ]
    : []),
]

const onCloseVoidDel = () => {
  openVoid.value = false
  openDelete.value = false
}

const { mutate: voidOrder, isPending: isVoiding } = useVoidOrder()
const { mutate: deleteOrder, isPending: isDeleting } = useDeleteOrder()
const { mutate: generateReceipt } = useGenerateReceipt()
const { mutate: generateInvoice } = useGenerateInvoice()
const { mutate: markAsPaid, isPending: isMarkingPaid } = useMarkOrderAsPaid()
const { mutate: cancelOrder, isPending: isCancelling } = useCancelOrder()

// Get invoice link for an order. The /pay/:id route is served by this same app, so the link is
// derived from the current origin — correct on localhost, staging and production alike. The old
// hardcoded staging host (suite-v2.vercel.app) leaked into production payment links.
const getInvoiceLink = (order: TOrder) => `${window.location.origin}/pay/${order.order_number}`

// Share payment link using Web Share API
const handleSharePaymentLink = async (order: TOrder) => {
  const link = getInvoiceLink(order)
  if (navigator.share) {
    try {
      // Share the bare URL only. Picking "Copy" in the native share sheet concatenates
      // title/text with the url, which would put extra prose on the clipboard instead of
      // just the link.
      await navigator.share({ url: link })
    } catch {
      // User cancelled or share failed, fallback to copy
      navigator.clipboard.writeText(link).then(() => {
        toast.info("Payment link copied to clipboard!")
      })
    }
  } else {
    // Fallback for browsers that don't support Web Share API
    navigator.clipboard.writeText(link).then(() => {
      toast.info("Payment link copied to clipboard!")
    })
  }
}

// Share receipt using Web Share API
const handleShareReceipt = (order: TOrder): Promise<void> => {
  return new Promise((resolve, reject) => {
    generateReceipt(order.uid, {
      onSuccess: (response) => {
        const receiptUrl = response.data?.data.url as string | undefined
        if (receiptUrl && navigator.share) {
          // Share the bare URL only — see handleSharePaymentLink: title/text would end up on
          // the clipboard alongside the link when the user picks "Copy".
          navigator.share({ url: receiptUrl }).catch(() => {
            navigator.clipboard.writeText(receiptUrl).then(() => {
              toast.info("Receipt link copied to clipboard!")
            })
          })
        } else if (receiptUrl) {
          navigator.clipboard.writeText(receiptUrl).then(() => {
            toast.info("Receipt link copied to clipboard!")
          })
        }
        resolve()
      },
      onError: (error) => {
        displayError(error)
        reject(error)
      },
    })
  })
}

// Share invoice using Web Share API
const handleShareInvoice = (order: TOrder): Promise<void> => {
  return new Promise((resolve, reject) => {
    generateInvoice(order.uid, {
      onSuccess: (response) => {
        const invoiceUrl = response.data?.data.url as string | undefined
        if (invoiceUrl && navigator.share) {
          // Share the bare URL only — see handleSharePaymentLink: title/text would end up on
          // the clipboard alongside the link when the user picks "Copy".
          navigator.share({ url: invoiceUrl }).catch(() => {
            navigator.clipboard.writeText(invoiceUrl).then(() => {
              toast.info("Invoice link copied to clipboard!")
            })
          })
        } else if (invoiceUrl) {
          navigator.clipboard.writeText(invoiceUrl).then(() => {
            toast.info("Invoice link copied to clipboard!")
          })
        }
        resolve()
      },
      onError: (error) => {
        displayError(error)
        reject(error)
      },
    })
  })
}

const handleVoidDelete = ({ action, reason }: { action: string; reason: string }) => {
  if (action === "void") {
    voidOrder(
      { id: selectedOrder.value?.uid || "", void_reason: reason },
      {
        onSuccess: () => {
          toast.success("Order voided successfully")
          onCloseVoidDel()
          handleRefresh()
        },
        onError: displayError,
      },
    )
  } else if (action === "delete") {
    deleteOrder(selectedOrder.value?.uid || "", {
      onSuccess: () => {
        toast.success("Order deleted successfully")
        onCloseVoidDel()
        handleRefresh()
      },
      onError: displayError,
    })
  }
}

const handleMarkAsPaid = () => {
  markAsPaid(
    { id: selectedOrder.value?.uid || "", payment_source: markPaidMethod.value.value },
    {
      onSuccess: () => {
        toast.success("Order marked as paid successfully")
        openMarkPaid.value = false
        handleRefresh()
      },
      onError: displayError,
    },
  )
}

const handleCancelOrder = () => {
  cancelOrder(selectedOrder.value?.order_number || "", {
    onSuccess: () => {
      toast.success("Order cancelled successfully")
      openCancel.value = false
      handleRefresh()
    },
    onError: displayError,
  })
}

const route = useRoute()

const router = useRouter()

const linkedOrderId = computed(() =>
  typeof route.query.order_id === "string" ? route.query.order_id : "",
)
const { data: linkedOrder } = useGetOrderById(linkedOrderId)

// Watch for route query to open create modal/drawer
watch(
  () => route.query.create,
  (newVal) => {
    if (newVal === "true") {
      handleOpenCreate()
    }
  },
  { immediate: true },
)

// A direct lookup makes dashboard/notification links work even when the order is
// not present on the current table page. `view=memos` reuses the normal memo drawer.
watch(
  [linkedOrderId, () => route.query.view, linkedOrder],
  ([orderId, view, order]) => {
    if (!orderId || !order || order.uid !== orderId) {
      openMemo.value = false
      openDetails.value = false
      return
    }

    selectedOrder.value = order
    if (view === "memos") {
      openDetails.value = false
      openMemo.value = true
      return
    }

    openMemo.value = false
    openDetails.value = true
  },
  { immediate: true },
)

const handleMemoClose = () => {
  openMemo.value = false
  if (route.query.order_id) {
    router.replace({ query: { ...route.query, order_id: undefined, view: undefined } })
  }
}

const handleAction = (action: string, order: TOrder) => {
  selectedOrder.value = order
  switch (action) {
    case "click":
      router.replace({ query: { ...route.query, order_id: order.uid } })
      break
    case "view-memos":
      openMemo.value = true
      break
    case "mark-as-paid":
      openMarkPaid.value = true
      break
    case "share-receipt":
      handleShareReceipt(order)
      break
    case "share-invoice":
      handleShareInvoice(order)
      break
    case "share-payment-link":
      handleSharePaymentLink(order)
      break
    case "update-payment":
      openPayment.value = true
      break
    case "fulfill":
      openFulfil.value = true
      break
    case "void-order":
      openVoid.value = true
      break
    case "delete-order":
      openDelete.value = true
      break
    case "cancel-order":
      openCancel.value = true
      break
  }
}

// Handlers for OrderDetailsDrawer actions
const handleDetailsViewMemos = () => {
  openDetails.value = false
  openMemo.value = true
}

const handleDetailsShareReceipt = () => {
  openDetails.value = false
  if (selectedOrder.value) handleShareReceipt(selectedOrder.value)
}

const handleDetailsShareInvoice = () => {
  openDetails.value = false
  if (selectedOrder.value) handleShareInvoice(selectedOrder.value)
}

const handleDetailsSharePaymentLink = () => {
  openDetails.value = false
  if (selectedOrder.value) handleSharePaymentLink(selectedOrder.value)
}

const handleDetailsUpdatePayment = () => {
  openDetails.value = false
  openPayment.value = true
}

const handleDetailsFulfill = () => {
  openDetails.value = false
  openFulfil.value = true
}

const handleDetailsVoidOrder = () => {
  openDetails.value = false
  openVoid.value = true
}

const handleDetailsDeleteOrder = () => {
  openDetails.value = false
  openDelete.value = true
}

const handleDetailsMarkAsPaid = () => {
  openDetails.value = false
  openMarkPaid.value = true
}

// --- Shipment details, opened in place from the order drawer ---
const openShipmentDetails = ref(false)
const shipmentRow = ref<TShipmentRow | null>(null)
const { mutate: findOrderShipment, isPending: isFindingShipment } = useFindOrderShipment()

const handleDetailsViewShipment = () => {
  const order = selectedOrder.value
  if (!order) return
  findOrderShipment(order.order_number, {
    onSuccess: (response) => {
      // Search is fuzzy, so match the order back by uid rather than trusting the first row
      const shipment = (response.data?.data?.results ?? []).find((s) => s.order?.uid === order.uid)
      if (!shipment) {
        toast.info("Shipment details are not available for this order.")
        return
      }
      shipmentRow.value = toShipmentRow(shipment)
      openDetails.value = false
      openShipmentDetails.value = true
    },
    onError: displayError,
  })
}

// Closing the shipment drawer steps back to the order it was opened from.
const handleCloseShipmentDetails = () => {
  openShipmentDetails.value = false
  if (selectedOrder.value) openDetails.value = true
}
</script>

<template>
  <PageHeader title="Orders" :count="orders?.count" count-label="orders" />

  <div class="flex flex-col gap-6 p-6">
    <div class="hidden lg:block">
      <SectionHeader
        title="Orders"
        subtitle="Track, manage, and fulfil every order in one place."
      />
    </div>

    <EmptyState
      v-if="
        !orders?.results?.length &&
        status === 'all' &&
        !debouncedSearch &&
        !isPending &&
        !activeFilterCount
      "
      title="No Orders Yet"
      description="You haven't received any orders. Once you start receiving orders, they will appear here."
      action-label="Add an order"
      action-icon="add"
      :loading="isPending"
      @action="handleOpenCreate"
    />

    <section v-else>
      <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          v-for="item in orderMetrics"
          :key="item.label"
          :stat="item"
          :loading="isLoadingStats"
        />
      </div>

      <div class="mt-8 mb-4">
        <Tabs v-model="status" :tabs="ORDER_STATUS_TAB" />
      </div>

      <div class="space-y-4 overflow-hidden rounded-xl border-gray-200 pt-3 md:border md:bg-white">
        <div class="flex flex-col justify-between md:flex-row md:items-center md:px-4">
          <h3 v-if="!isMobile" class="mb-2 flex items-center gap-1 text-lg font-semibold md:mb-0">
            {{ ORDER_STATUS_TAB.find((tab) => tab.key === status)?.title }} Orders
            <Chip v-if="orders?.count" :label="orders?.count" />
          </h3>
          <div class="flex items-center gap-2">
            <TextField
              left-icon="search-lg"
              size="sm"
              class="w-full md:min-w-64"
              placeholder="Search by customer or order ID"
              v-model="searchQuery"
            />

            <AppButton
              icon="filter-lines"
              size="sm"
              color="alt"
              class="relative flex-shrink-0"
              :label="isMobile ? '' : 'Filter'"
              :badge="activeFilterCount ? activeFilterCount : ''"
              @click="showFilter = true"
            />

            <AppButton
              icon="add"
              size="sm"
              class="flex-shrink-0"
              :label="isMobile ? '' : 'Add Order'"
              @click="handleOpenCreate"
            />
          </div>
        </div>

        <DataTable
          :key="status"
          :data="orders?.results ?? []"
          :columns="orderColumns"
          fix-last-column
          :loading="isFetching"
          :enable-row-selection="false"
          :empty-state="{
            title: 'No Order Found',
            description:
              searchQuery || status !== 'all' || activeFilterCount
                ? 'Try adjusting your filters or search query'
                : `You haven't received any orders. Once you start receiving orders, they will appear here.`,
          }"
          :show-pagination="true"
          :items-per-page="itemsPerPage"
          :total-items-count="orders?.count || 0"
          :total-page-count="Math.ceil((orders?.count || 0) / itemsPerPage) || 1"
          :server-pagination="true"
          @pagination-change="
            (d) => {
              page = d.currentPage
              itemsPerPage = d.itemsPerPage
            }
          "
          @row-click="
            (row) => {
              router.replace({ query: { ...route.query, order_id: row.uid } })
            }
          "
        >
          <template #cell:items="{ item }">
            <div class="flex items-center gap-2">
              <ProductAvatar
                :name="item.items?.[0].product_name"
                :url="undefined"
                :variants-count="item.items.length > 1 ? item.items.length : undefined"
                :variants-count-text="`+ ${item.items.length - 1}`"
                shape="rounded"
                class="!gap-2"
                max-width="100px"
              />
              <Icon v-if="item.memos_count" name="note-2" size="20" class="text-primary-600" />
            </div>
          </template>
          <template #cell:open_memos="{ item }">
            <Chip v-if="openMemoCount(item)" :label="`${openMemoCount(item)} open`" color="blue" />
          </template>
          <template #cell:fulfilment_status="{ item }">
            <Chip
              :color="item.fulfilment_status === 'fulfilled' ? 'success' : 'primary'"
              :label="item.fulfilment_status === 'fulfilled' ? 'Yes' : 'No'"
            />
          </template>
          <!--  -->
          <template #cell:payment_status="{ item }">
            <Chip
              :icon="item.payment_status === 'paid' ? 'card-tick' : 'card-pos'"
              :label="startCase(item.payment_status)"
              :color="
                item.payment_status === 'paid'
                  ? 'success'
                  : item.payment_status === 'partially_paid'
                    ? 'warning'
                    : 'error'
              "
            />
          </template>
          <!--  -->
          <template #cell:customer_info="{ item }">
            <span>
              {{ item.customer_name || anonymousCustomer.full_name }}
            </span>
          </template>
          <template #cell:actions="{ item }">
            <div class="inline-flex items-center gap-1">
              <DropdownMenu
                :items="getActionItems(item)"
                size="sm"
                @toggle="selectedOrder = item"
              />
            </div>
          </template>
          <template #mobile="{ item }">
            <OrderCard
              :order="item"
              :show-cancel="isOfflineOrder(item)"
              @cancel-order="handleAction('cancel-order', item)"
              @click="handleAction('click', item)"
              @view-memos="handleAction('view-memos', item)"
              @mark-as-paid="handleAction('mark-as-paid', item)"
              @share-receipt="handleAction('share-receipt', item)"
              @share-invoice="handleAction('share-invoice', item)"
              @share-payment-link="handleAction('share-payment-link', item)"
              @update-payment="handleAction('update-payment', item)"
              @fulfill="handleAction('fulfill', item)"
              @void-order="handleAction('void-order', item)"
              @delete-order="handleAction('delete-order', item)"
            />
          </template>
        </DataTable>
      </div>
    </section>

    <!--  -->
    <VoidDeleteOrder
      v-if="selectedOrder"
      :open="openVoid || openDelete"
      :action="openVoid ? 'void' : 'delete'"
      :loading="isVoiding || isDeleting"
      :order="selectedOrder"
      @close="onCloseVoidDel"
      @action="handleVoidDelete"
    />

    <ConfirmationModal
      v-if="selectedOrder"
      v-model="openMarkPaid"
      header="Mark Order as Paid"
      action-label="Mark as Paid"
      variant="success"
      info-message=""
      :loading="isMarkingPaid"
      @confirm="handleMarkAsPaid"
    >
      <template #paragraph>
        <div class="space-y-4">
          <p class="text-sm">
            Are you sure you want to mark order
            <span class="font-medium">#{{ selectedOrder.order_number }}</span> as fully paid? This
            will update the payment status to <span class="font-medium">'Paid'</span>.
          </p>

          <SelectField
            v-model="markPaidMethod"
            label="Select Payment Method"
            :options="ORDER_PAYMENT_METHODS"
          />
        </div>
      </template>
    </ConfirmationModal>

    <ConfirmationModal
      v-if="selectedOrder"
      v-model="openCancel"
      header="Cancel Order"
      action-label="Yes, Cancel Order"
      variant="error"
      info-message=""
      :loading="isCancelling"
      @confirm="handleCancelOrder"
    >
      <template #paragraph>
        <p class="text-sm">
          Are you sure you want to cancel order
          <span class="font-medium">#{{ selectedOrder.order_number }}</span
          >? This action cannot be undone.
        </p>
      </template>
    </ConfirmationModal>

    <CreateOrderDrawer
      v-if="openCreate"
      :open="openCreate"
      @close="
        () => {
          openCreate = false
          $router.replace({ name: 'Orders', query: {} })
        }
      "
      @refresh="handleRefresh"
    />
    <FulfilOrderModal
      v-if="selectedOrder"
      :open="openFulfil"
      @close="openFulfil = false"
      :order-id="selectedOrder?.uid"
      :items="selectedOrder?.items || []"
      @refresh="handleRefresh"
    />

    <OrderMemoDrawer
      v-if="selectedOrder"
      :order="selectedOrder"
      :open="openMemo"
      @close="handleMemoClose"
      @refresh="handleRefresh"
    />

    <OrderPaymentDrawer
      v-if="selectedOrder"
      :open="openPayment"
      @close="openPayment = false"
      :order="selectedOrder"
      @refresh="handleRefresh"
    />

    <OrderDetailsDrawer
      v-if="selectedOrder"
      :open="openDetails"
      :order="selectedOrder"
      @close="
        () => {
          openDetails = false
          router.replace({ query: { ...route.query, order_id: undefined } })
        }
      "
      :loading-shipment="isFindingShipment"
      @view-memos="handleDetailsViewMemos"
      @view-shipment="handleDetailsViewShipment"
      @mark-as-paid="handleDetailsMarkAsPaid"
      @share-receipt="handleDetailsShareReceipt"
      @share-invoice="handleDetailsShareInvoice"
      @share-payment-link="handleDetailsSharePaymentLink"
      @update-payment="handleDetailsUpdatePayment"
      @fulfill="handleDetailsFulfill"
      @void-order="handleDetailsVoidOrder"
      @delete-order="handleDetailsDeleteOrder"
    />

    <ShipmentDetailsDrawer
      v-if="shipmentRow"
      :open="openShipmentDetails"
      :item="shipmentRow"
      readonly
      @close="handleCloseShipmentDetails"
      @refresh="handleRefresh"
      @view-order="handleCloseShipmentDetails"
    />

    <OrderFiltersDrawer
      :open="showFilter"
      @close="showFilter = false"
      @apply="handleApplyFilters"
    />
  </div>
</template>
