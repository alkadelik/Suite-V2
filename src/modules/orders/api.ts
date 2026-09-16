import { useMutation } from "@tanstack/vue-query"
import {
  IMemoPayload,
  IPaymentHistory,
  IPaymentPayload,
  IResolveMemoPayload,
  OrderDashboardStats,
  OrderPayload,
  TBookedShipment,
  TCreateShipmentPayload,
  TOrder,
  TOrderMemo,
  TOrderResponse,
  TShipbubbleShipmentResponse,
  TSuiteQuoteResponse,
} from "./types"
import baseApi, { TPaginatedResponse, useApiQuery } from "@/composables/baseApi"
import { MaybeRefOrGetter, computed, toValue } from "vue"

/** Create order api request */
export function useCreateOrder() {
  return useMutation({
    mutationFn: (body: OrderPayload) => baseApi.post("/orders/", body),
  })
}

/** Fetch orders */
export function useGetOrders(
  params?: MaybeRefOrGetter<Record<string, string | number | boolean> | undefined>,
  enabled?: MaybeRefOrGetter<boolean>,
) {
  return useApiQuery<TOrderResponse>({
    url: "/orders/",
    params,
    key: "orders",
    selectData: true,
    enabled,
  })
}

/** Book a ShipBubble shipment from its quote (shipping fee is paid via Paystack first) */
export function useCreateShipbubbleShipment() {
  return useMutation({
    mutationFn: (body: TCreateShipmentPayload): Promise<{ data: { data?: TBookedShipment } }> =>
      baseApi.post(`/shipping/orders/`, body),
  })
}

/** Fetch ShipBubble shipments */
export function useGetShipments(
  params?: MaybeRefOrGetter<Record<string, string | number | boolean> | undefined>,
  enabled?: MaybeRefOrGetter<boolean>,
) {
  return useApiQuery<TShipbubbleShipmentResponse>({
    url: "/shipping/orders/",
    params,
    key: "shipments",
    selectData: true,
    enabled,
  })
}

/**
 * Look up the ShipBubble shipment attached to a single order. There is no by-order
 * endpoint, so the shipments list is searched by order number — the caller still has
 * to match on the order uid since search is fuzzy.
 */
export function useFindOrderShipment() {
  return useMutation({
    mutationFn: (orderNumber: string): Promise<{ data: { data?: TShipbubbleShipmentResponse } }> =>
      baseApi.get(`/shipping/orders/`, { params: { search: orderNumber, limit: 10 } }),
  })
}

/**
 * Re-quote a suite shipment with ShipBubble. Quotes expire after a few days, so an
 * unbooked shipment needs a fresh token and courier list before it can be paid for.
 */
export function useGetSuiteOrderQuote() {
  return useMutation({
    mutationFn: (uid: string): Promise<{ data: { data?: TSuiteQuoteResponse } }> =>
      baseApi.post(`/shipping/orders/${uid}/get-suite-quote/`),
  })
}

/** Get Waybill document for a ShipBubble shipment */
export function useGetWaybillDocument() {
  return useMutation({
    mutationFn: (uid: string): Promise<{ data: { data?: { waybill_document_url?: string } } }> =>
      baseApi.get(`/shipping/orders/${uid}/waybill/`),
  })
}

/** Fetch order statistics */
export function useGetOrderDashboard() {
  return useApiQuery<OrderDashboardStats>({
    url: `/orders/dashboard/`,
    key: `orders-dashboard`,
    selectData: true,
  })
}

/** Fetch single order by ID, including IDs supplied reactively by deep links. */
export function useGetOrderById(id: MaybeRefOrGetter<string>) {
  return useApiQuery<TOrder>({
    url: computed(() => `/orders/${toValue(id)}/`),
    key: computed(() => `orders/${toValue(id)}`),
    selectData: true,
    enabled: computed(() => Boolean(toValue(id))),
  })
}

/** Fetch single order by ID - public */
export function useGetPublicOrderById(id: string) {
  return useApiQuery<TOrder>({
    url: `/orders/public/${id}/`,
    key: `orders-public/${id}`,
    selectData: true,
  })
}

/** Delete order api request */
export function useDeleteOrder() {
  return useMutation({
    mutationFn: (id: string) => baseApi.delete(`/orders/${id}/`),
  })
}

/** Void order api request */
export function useVoidOrder() {
  return useMutation({
    mutationFn: ({ id, void_reason }: { id: string; void_reason: string }) =>
      baseApi.post(`/orders/${id}/void/`, { void_reason }),
  })
}

/** Cancel order api request (offline orders) */
export function useCancelOrder() {
  return useMutation({
    mutationFn: (orderNumber: string) => baseApi.post(`/orders/public/${orderNumber}/cancel/`),
  })
}

/** Create order memo api request */
export function useCreateOrderMemo() {
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: IMemoPayload }) =>
      baseApi.post(`/orders/${id}/memos/new/`, body),
  })
}

/** Fetch order memos */
export function useGetOrderMemos(id: MaybeRefOrGetter<string>) {
  return useApiQuery<TPaginatedResponse<TOrderMemo>["data"]>({
    url: computed(() => `/orders/${toValue(id)}/memos/`),
    key: computed(() => `orderMemos_${toValue(id)}`),
    selectData: true,
  })
}

/** Resolve an open order memo, optionally recording how it was resolved */
export function useResolveOrderMemo() {
  return useMutation({
    mutationFn: ({ id, memoId, body }: { id: string; memoId: string; body: IResolveMemoPayload }) =>
      baseApi.post(`/orders/${id}/memos/${memoId}/resolve/`, body),
  })
}

/** Reopen a resolved order memo, clearing its resolution state */
export function useReopenOrderMemo() {
  return useMutation({
    mutationFn: ({ id, memoId }: { id: string; memoId: string }) =>
      baseApi.post(`/orders/${id}/memos/${memoId}/reopen/`, {}),
  })
}

export function useMarkAllFulfilled() {
  return useMutation({
    mutationFn: (orderId: string) => baseApi.post(`/orders/${orderId}/complete/`, {}),
  })
}

export function usePartiallyFulfill() {
  return useMutation({
    mutationFn: ({
      id,
      body,
    }: {
      id: string
      body: { items: { variant: string; qty: number }[] }
    }) => baseApi.post(`/orders/${id}/fulfill/`, body),
  })
}

export function useShareOrderReceipt() {
  return useMutation({
    mutationFn: (id: string) => baseApi.post(`/orders/${id}/send-receipt/`, {}),
  })
}

export function useShareOrderInvoice() {
  return useMutation({
    mutationFn: (id: string) => baseApi.post(`/orders/${id}/send-invoice/`, {}),
  })
}

/** Create order memo api request */
export function useAddUpdateOrderPayment() {
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: IPaymentPayload }) =>
      baseApi.post(`/orders/${id}/record-payment/`, body),
  })
}

/** Fetch order memos */
export function useGetOrderPaymentHistory(id: MaybeRefOrGetter<string>) {
  return useApiQuery<IPaymentHistory>({
    url: computed(() => `/orders/${toValue(id)}/payments/`),
    key: computed(() => `orderPayments/${toValue(id)}`),
    selectData: true,
  })
}

/** Initialize order payment */
export function useInitializeOrderPayment() {
  return useMutation({
    mutationFn: (uid: string) =>
      baseApi.post<{ data: { payment_link: string } }>(`/billings/orders/${uid}/initialize/`),
  })
}

/** Generate order receipt - returns a URL for sharing */
export function useGenerateReceipt() {
  return useMutation({
    mutationFn: (id: string) =>
      baseApi.post<{ data: { url: string } }>(`/orders/${id}/generate-receipt/`),
  })
}

/** Generate order invoice - returns a URL for sharing */
export function useGenerateInvoice() {
  return useMutation({
    mutationFn: (id: string) =>
      baseApi.post<{ data: { url: string } }>(`/orders/${id}/generate-invoice/`),
  })
}

/** Mark order as paid */
export function useMarkOrderAsPaid() {
  return useMutation({
    mutationFn: ({ id, payment_source }: { id: string; payment_source: string }) =>
      baseApi.post(`/orders/${id}/mark-paid/`, { payment_source }),
  })
}
