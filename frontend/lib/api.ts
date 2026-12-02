import type {
  GameFile,
  Grenade,
  HistoryEntry,
  HistoryStats,
  LoadoutFile,
  Material,
  ModelComparison,
  PredictResponse,
  RoundState,
  Weapon,
} from "./types";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "/api").replace(/\/$/, "");

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    cache: "no-store",
  });
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`;
    try {
      const body = await res.json();
      if (body?.detail) {
        detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
      }
    } catch {
      /* ignore */
    }
    throw new Error(detail);
  }
  return (await res.json()) as T;
}

export const api = {
  predict: (state: RoundState) =>
    request<PredictResponse>("/predict", { method: "POST", body: JSON.stringify(state) }),
  weapons: () => request<GameFile<Weapon>>("/weapons"),
  materials: () => request<GameFile<Material>>("/materials"),
  grenades: () => request<GameFile<Grenade>>("/grenades"),
  loadout: () => request<LoadoutFile>("/loadout"),
  models: () => request<ModelComparison>("/models"),
  meta: () => request<Record<string, unknown>>("/meta"),
  saveHistory: (payload: {
    kind: "prediction" | "scenario";
    label?: string;
    source?: string;
    request?: RoundState;
    response?: PredictResponse;
  }) =>
    request<HistoryEntry>("/history", { method: "POST", body: JSON.stringify(payload) }),
  history: (limit = 50) =>
    request<{ entries: HistoryEntry[]; stats: HistoryStats }>(`/history?limit=${limit}`),
  setOutcome: (id: string, actual_winner: "CT" | "T") =>
    request<HistoryEntry>("/outcome", {
      method: "POST",
      body: JSON.stringify({ id, actual_winner }),
    }),
};
