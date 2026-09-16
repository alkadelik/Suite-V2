<template>
  <Modal
    :open="open"
    max-width="xl"
    :variant="isMobile ? 'bottom-nav' : 'centered'"
    :title="`${type === 'add' ? 'Add' : 'Reduce'} Stock (Manual Entry)`"
    @close="emit('close')"
  >
    <div class="space-y-4">
      <IconHeader icon-name="shop-add" subtext="Record a stock-in movement to update inventory.">
        <template #header-content>
          <div class="min-w-0 space-y-1">
            <p class="text-core-800 truncate font-medium">{{ productName }}</p>
            <div
              v-if="variantAttributes && variantAttributes.length > 0"
              class="flex flex-wrap gap-1"
            >
              <Chip
                v-for="attr in variantAttributes"
                :key="attr.uid"
                :label="attr.attribute_value"
                color="primary"
                size="sm"
              />
            </div>
          </div>
        </template>
      </IconHeader>

      <FormField
        name="quantity"
        :label="type === 'add' ? 'Quantity to add' : 'Quantity to remove'"
        type="number"
        placeholder="Enter quantity"
        required
      />

      <template v-if="type === 'add'">
        <FormField
          name="unit_cost"
          label="Unit Cost"
          type="number"
          format="currency"
          step="0.01"
          placeholder="Enter unit cost"
          required
        />

        <FormField
          name="note"
          label="Reason for Manual Entry"
          type="textarea"
          placeholder="Enter reason"
          required
        />

        <ExpenseRecordCard
          v-model="recordExpense"
          :quantity="values.quantity"
          :unit-cost="values.unit_cost"
        />
      </template>

      <template v-else>
        <FormField
          name="loss_type"
          label="Loss Type/Reason"
          type="select"
          placeholder="Select loss type"
          :options="lossTypeOptions"
          required
        />

        <FormField
          name="note"
          label="Additional Notes"
          type="textarea"
          placeholder="Enter additional notes"
        />
      </template>
    </div>

    <template #footer>
      <AppButton
        :label="`${type === 'add' ? 'Add' : 'Remove'} Stock`"
        :loading="isPending"
        class="w-full"
        @click="onSubmit"
      />
    </template>
  </Modal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue"
import { useForm } from "vee-validate"
import * as yup from "yup"
import { useMediaQuery } from "@vueuse/core"
import Modal from "@components/Modal.vue"
import AppButton from "@components/AppButton.vue"
import FormField from "@components/form/FormField.vue"
import IconHeader from "@components/IconHeader.vue"
import Chip from "@components/Chip.vue"
import ExpenseRecordCard from "@modules/shared/components/ExpenseRecordCard.vue"
import { useAddStock, useReduceStock } from "../api"
import { useQueryClient } from "@tanstack/vue-query"
import { inventoryCache } from "../cache"
import { displayError } from "@/utils/error-handler"
import { toast } from "@/composables/useToast"
import type {
  IAddStockPayload,
  IReduceStockPayload,
  IProductVariantAttribute,
  IStockMutationSuccess,
} from "../types"
import { useSettingsStore } from "@modules/settings/store"
import { getAddStockDefaults } from "../stock-form"

interface Props {
  open: boolean
  type: "add" | "reduce"
  variantUid: string
  productName: string
  productUid?: string
  variantAttributes?: IProductVariantAttribute[]
  variantCostPrice?: string
  availableStock?: number
}

interface Emits {
  (e: "close"): void
  (e: "success", payload: IStockMutationSuccess): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const isMobile = useMediaQuery("(max-width: 768px)")

const { mutate: addStock, isPending: isAdding } = useAddStock()
const { mutate: reduceStock, isPending: isReducing } = useReduceStock()
const queryClient = useQueryClient()

const isPending = computed(() => isAdding.value || isReducing.value)

const settingsStore = useSettingsStore()

const isHQ = computed(() => settingsStore.activeLocation?.is_hq ?? true)

const lossTypeOptions = [
  { label: "Damage", value: "damage" },
  { label: "Wastage", value: "wastage" },
  { label: "Manual Adjustment Out", value: "manual_adjustment_out" },
]

interface FormValues {
  quantity: number
  unit_cost: string
  note: string
  loss_type: { label: string; value: string } | null
}

// Whether the stock purchase should also be recorded as an expense (default on, per design)
const getInitialValues = (): FormValues => {
  const defaults = getAddStockDefaults(props.variantCostPrice)
  return {
    quantity: 0,
    unit_cost: props.type === "add" ? defaults.unitCost : "",
    note: props.type === "add" ? defaults.note : "",
    loss_type: null,
  }
}

const recordExpense = ref(getAddStockDefaults().recordExpense)

const { handleSubmit, resetForm, values } = useForm<FormValues>({
  validationSchema: computed(() =>
    yup.object({
      quantity: yup
        .number()
        .typeError("Please enter a valid number")
        .required("Quantity is required")
        .positive("Quantity must be positive")
        .test("max-stock", "Quantity cannot exceed available stock", function (value) {
          if (props.type === "reduce" && props.availableStock !== undefined) {
            return value <= props.availableStock
          }
          return true
        }),
      ...(props.type === "add"
        ? {
            unit_cost: yup.string().required("Unit cost is required"),
            note: yup.string().required("Reason is required"),
          }
        : {
            loss_type: yup
              .object()
              .shape({
                label: yup.string().required(),
                value: yup.string().required(),
              })
              .required("Loss type is required"),
            note: yup.string().optional(),
          }),
    }),
  ),
  initialValues: getInitialValues(),
})

// Reset form when modal opens
watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      const defaults = getAddStockDefaults(props.variantCostPrice)
      resetForm({ values: getInitialValues() })
      recordExpense.value = defaults.recordExpense
    }
  },
)

const onSubmit = handleSubmit((values) => {
  if (!isHQ.value) {
    toast.error("Only HQ locations can manually add or reduce stock")
    emit("close")
    return
  }

  if (props.type === "add") {
    const payload: IAddStockPayload & { uid: string } = {
      uid: props.variantUid,
      quantity: values.quantity,
      unit_cost: values.unit_cost,
      note: values.note,
      create_expense: recordExpense.value,
    }

    const onSuccess = () => {
      toast.success("Stock added successfully")
      inventoryCache.stockChanged(queryClient, props.productUid)
      emit("success", { type: "add", variantUid: props.variantUid, quantity: payload.quantity })
      emit("close")
    }

    addStock(payload, { onSuccess, onError: displayError })
  } else {
    if (!values.loss_type) return

    const reducePayload: IReduceStockPayload & { uid: string } = {
      uid: props.variantUid,
      quantity: values.quantity,
      reason: values.loss_type.value,
      note: values.note,
    }

    const onSuccess = () => {
      toast.success("Stock reduced successfully")
      inventoryCache.stockChanged(queryClient, props.productUid)
      emit("success", {
        type: "reduce",
        variantUid: props.variantUid,
        quantity: reducePayload.quantity,
      })
      emit("close")
    }

    reduceStock(reducePayload, { onSuccess, onError: displayError })
  }
})
</script>
