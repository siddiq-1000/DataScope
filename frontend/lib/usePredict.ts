"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import type { PredictResponse, RoundState } from "./types";

export function usePredict(state: RoundState | null, delay = 280) {
  const [result, setResult] = useState<PredictResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);

  const key = state ? JSON.stringify(state) : "";

  useEffect(() => {
    if (!state) return;
    const id = ++seq.current;
    setLoading(true);
    const timer = setTimeout(() => {
      api
        .predict(state)
        .then((res) => {
          if (id !== seq.current) return;
          setResult(res);
          setError(null);
        })
        .catch((e: Error) => {
          if (id !== seq.current) return;
          setError(e.message);
        })
        .finally(() => {
          if (id === seq.current) setLoading(false);
        });
    }, delay);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, delay]);

  return { result, error, loading, setResult };
}
