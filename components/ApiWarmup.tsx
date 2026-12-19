"use client";

import { useEffect } from "react";
import { warmUpApi } from "@/lib/apiClient";

/** Free hosting puts an idle API to sleep — wake it as soon as the app opens. */
export function ApiWarmup() {
  useEffect(() => warmUpApi(), []);
  return null;
}
