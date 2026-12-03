"use server";

import { jwtDecode } from "jwt-decode";
import { isRedirectError } from "next/dist/client/components/redirect";
import { getAuthHeaders } from "@/lib/session";
import {
  normalizeActiveAdvertisement,
  type ActiveAdvertisement,
} from "@/lib/utils/startup-advertisement";

export async function getActiveAdvertisementAction(
  expectedViewerId: string,
): Promise<ActiveAdvertisement | null> {
  if (!/^[a-f\d]{24}$/i.test(expectedViewerId || "")) return null;
  try {
    const headers = await getAuthHeaders();
    const viewer = jwtDecode<{ sub?: string }>(
      headers.Authorization.slice("Bearer ".length),
    );
    if (viewer.sub !== expectedViewerId) return null;
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/advertisement/active`,
      {
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!response.ok) return null;
    const result = await response.json();
    return result?.status === "7400"
      ? normalizeActiveAdvertisement(result)
      : null;
  } catch (error) {
    if (isRedirectError(error)) throw error;
    // Advertising must never block opening the app when its service is down.
    return null;
  }
}
