"use server";

import { getAuthHeaders } from "@/lib/session";
import { isRedirectError } from "next/dist/client/components/redirect";

const EMPTY_RESPONSE = {
  status: "400",
  message: "Failed to fetch data",
  response: [],
};

export async function getLanguagesAction() {
  try {
    const headers = await getAuthHeaders();
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/language`,
      {
        cache: "no-store",
        headers,
        signal: AbortSignal.timeout(15000),
      },
    );

    if (!response.ok) {
      return {
        ...EMPTY_RESPONSE,
        message: "Failed to fetch languages",
      };
    }

    const data = await response.json();
    if (!Array.isArray(data?.response))
      return { ...EMPTY_RESPONSE, message: "Failed to fetch languages" };
    return {
      ...EMPTY_RESPONSE,
      ...data,
      response: Array.isArray(data?.response) ? data.response : [],
    };
  } catch (error) {
    if (isRedirectError(error)) throw error;
    console.error(error);
    return {
      ...EMPTY_RESPONSE,
      message: "Failed to fetch languages",
    };
  }
}

export async function getProfessionsAction() {
  try {
    const headers = await getAuthHeaders();
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/private-info/professional`,
      {
        cache: "no-store",
        headers,
        signal: AbortSignal.timeout(15000),
      },
    );

    if (!response.ok) {
      return {
        ...EMPTY_RESPONSE,
        message: "Failed to fetch professions",
      };
    }

    const data = await response.json();
    if (!Array.isArray(data?.response))
      return { ...EMPTY_RESPONSE, message: "Failed to fetch professions" };
    return {
      ...EMPTY_RESPONSE,
      ...data,
      response: Array.isArray(data?.response) ? data.response : [],
    };
  } catch (error) {
    if (isRedirectError(error)) throw error;
    console.error(error);
    return {
      ...EMPTY_RESPONSE,
      message: "Failed to fetch professions",
    };
  }
}

export async function getMainCategoriesAction(shared = false) {
  try {
    const headers = await getAuthHeaders();
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/category/mainCategory${shared ? "/shared" : ""}`,
      {
        cache: "no-store",
        headers,
      },
    );

    if (!response.ok) {
      return {
        ...EMPTY_RESPONSE,
        message: "Failed to fetch main categories",
      };
    }

    const data = await response.json();
    return {
      ...EMPTY_RESPONSE,
      ...data,
      response: Array.isArray(data?.response) ? data.response : [],
    };
  } catch (error) {
    if (isRedirectError(error)) throw error;
    console.error(error);
    return {
      ...EMPTY_RESPONSE,
      message: "Failed to fetch main categories",
    };
  }
}

export async function getSubCategoriesAction(
  mainCategoryId: string,
  shared = false,
) {
  try {
    const headers = await getAuthHeaders();
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/category/subCategory/${shared ? "shared/" : ""}${encodeURIComponent(mainCategoryId)}`,
      {
        cache: "no-store",
        headers,
      },
    );

    if (!response.ok) {
      return {
        ...EMPTY_RESPONSE,
        message: "Failed to fetch sub categories",
      };
    }

    const data = await response.json();
    return {
      ...EMPTY_RESPONSE,
      ...data,
      response: Array.isArray(data?.response) ? data.response : [],
    };
  } catch (error) {
    if (isRedirectError(error)) throw error;
    console.error(error);
    return {
      ...EMPTY_RESPONSE,
      message: "Failed to fetch sub categories",
    };
  }
}

export async function getSkillsAction(subCategoryId: string, shared = false) {
  try {
    const headers = await getAuthHeaders();
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/category/skill/${shared ? "shared/" : ""}${encodeURIComponent(subCategoryId)}`,
      {
        cache: "no-store",
        headers,
      },
    );

    if (!response.ok) {
      return {
        ...EMPTY_RESPONSE,
        message: "Failed to fetch skills",
      };
    }

    const data = await response.json();
    return {
      ...EMPTY_RESPONSE,
      ...data,
      response: Array.isArray(data?.response) ? data.response : [],
    };
  } catch (error) {
    if (isRedirectError(error)) throw error;
    console.error(error);
    return {
      ...EMPTY_RESPONSE,
      message: "Failed to fetch skills",
    };
  }
}

export async function getCountriesAction() {
  try {
    const headers = await getAuthHeaders();
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/country/countries`,
      {
        cache: "no-store",
        headers,
      },
    );

    if (!response.ok) {
      return {
        ...EMPTY_RESPONSE,
        message: "Failed to fetch countries",
      };
    }

    const data = await response.json();
    return {
      ...EMPTY_RESPONSE,
      ...data,
      response: Array.isArray(data?.response) ? data.response : [],
    };
  } catch (error) {
    console.error(error);
    return {
      ...EMPTY_RESPONSE,
      message: "Failed to fetch countries",
    };
  }
}

export async function getStatesAction(country: string) {
  if (typeof country !== "string" || !country.trim()) {
    return { ...EMPTY_RESPONSE, message: "Choose a country first." };
  }
  try {
    const headers = await getAuthHeaders();
    const signal = AbortSignal.timeout(15000);
    // The form's legacy `state` field stores a town name. Current admin data
    // stores towns as cities, including countries that have no state records.
    for (const kind of ["cities", "states"]) {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/country/${kind}/${encodeURIComponent(country.trim())}`,
        { cache: "no-store", headers, signal },
      );
      // Older deployments only provided the states endpoint.
      if (kind === "cities" && response.status === 404) continue;
      if (!response.ok)
        return { ...EMPTY_RESPONSE, message: "Failed to fetch towns" };
      const data = await response.json();
      if (data?.status !== "7400" || !Array.isArray(data.response))
        return { ...EMPTY_RESPONSE, message: "Failed to fetch towns" };
      if (kind === "cities" && data.response.length === 0) continue;
      return { ...EMPTY_RESPONSE, ...data, response: data.response };
    }
    return { ...EMPTY_RESPONSE, message: "Failed to fetch towns" };
  } catch (error) {
    if (isRedirectError(error)) throw error;
    console.error(error);
    return {
      ...EMPTY_RESPONSE,
      message: "Failed to fetch towns",
    };
  }
}

export async function getEthnicAction() {
  try {
    const headers = await getAuthHeaders();
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_BACKEND_URL}/private-info/ethnic`,
      {
        cache: "no-store",
        headers,
      },
    );

    if (!response.ok) {
      return {
        ...EMPTY_RESPONSE,
        message: "Failed to fetch ethnicities",
      };
    }

    const data = await response.json();
    return {
      ...EMPTY_RESPONSE,
      ...data,
      response: Array.isArray(data?.response) ? data.response : [],
    };
  } catch (error) {
    console.error(error);
    return {
      ...EMPTY_RESPONSE,
      message: "Failed to fetch ethnicities",
    };
  }
}
