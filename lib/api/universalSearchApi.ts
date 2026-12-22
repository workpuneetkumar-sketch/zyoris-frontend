import api from "@/lib/api/api";
import type {
  UniversalSearchApiResponse,
  UniversalSearchData,
  UniversalSearchParams,
} from "@/lib/search/universalSearchHelpers";

export * from "@/lib/search/universalSearchHelpers";

export async function universalSearchApi(
  params: UniversalSearchParams,
  signal?: AbortSignal
): Promise<UniversalSearchData> {
  const queryParams: Record<string, string | number> = {
    q: params.q.trim(),
  };
  if (params.modules && params.modules.length > 0) {
    queryParams.modules = params.modules.join(",");
  }
  if (params.types && params.types.length > 0) {
    queryParams.types = params.types.join(",");
  }
  if (params.limit !== undefined) {
    queryParams.limit = params.limit;
  }
  if (params.perTypeLimit !== undefined) {
    queryParams.perTypeLimit = params.perTypeLimit;
  }

  const res = await api.get<UniversalSearchApiResponse>("/api/v1/search", {
    params: queryParams,
    signal,
  });

  return res.data?.data ?? (res.data as unknown as UniversalSearchData);
}
