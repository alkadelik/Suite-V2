// salt serves these under `/api/v2/accounts/`: `GET profile/` (once per session,
// carries `flags`) and `POST flags/` (idempotent).

import baseApi from "@/composables/baseApi"

export interface MeResponse {
  created_at: string
  onboarding_complete: boolean
  flags: string[]
}

type MeEnvelope = MeResponse | { data: MeResponse }

function unwrap(payload: MeEnvelope): MeResponse {
  return "data" in payload ? payload.data : payload
}

export async function fetchMe(): Promise<MeResponse> {
  const { data } = await baseApi.get<MeEnvelope>("/accounts/profile/")
  const me = unwrap(data)
  return {
    created_at: me.created_at,
    onboarding_complete: Boolean(me.onboarding_complete),
    flags: Array.isArray(me.flags) ? me.flags : [],
  }
}

export async function postFlag(key: string): Promise<void> {
  await baseApi.post("/accounts/flags/", { key })
}
