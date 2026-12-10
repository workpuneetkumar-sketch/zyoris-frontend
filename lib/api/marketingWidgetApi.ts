import api from "@/lib/api/api";
import {
  AiStudioSocialWidgetData,
  MarketingAttributionWidgetData,
  MetaAdsSpendWidgetData,
  normalizeAiStudioSocialWidget,
  normalizeMarketingAttributionWidget,
  normalizeMetaAdsSpendWidget,
} from "@/lib/utils/marketingWidgetHelpers";

export const MARKETING_WIDGET_ENDPOINTS = {
  META_ADS_SPEND: "/dashboard/widgets/marketing-meta-ads",
  AI_STUDIO_SOCIAL: "/dashboard/widgets/marketing-ai-social",
  ATTRIBUTION_ANALYTICS: "/dashboard/widgets/marketing-attribution",
} as const;

export async function fetchMetaAdsSpendWidget(): Promise<MetaAdsSpendWidgetData> {
  const res = await api.get(MARKETING_WIDGET_ENDPOINTS.META_ADS_SPEND);
  return normalizeMetaAdsSpendWidget(res.data);
}

export async function fetchAiStudioSocialWidget(): Promise<AiStudioSocialWidgetData> {
  const res = await api.get(MARKETING_WIDGET_ENDPOINTS.AI_STUDIO_SOCIAL);
  return normalizeAiStudioSocialWidget(res.data);
}

export async function fetchMarketingAttributionWidget(): Promise<MarketingAttributionWidgetData> {
  const res = await api.get(MARKETING_WIDGET_ENDPOINTS.ATTRIBUTION_ANALYTICS);
  return normalizeMarketingAttributionWidget(res.data);
}
