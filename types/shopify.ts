export interface ShopifyStoreMetadata {
  name: string;
  myshopifyDomain: string | null;
  primaryDomain: string | null;
  email: string | null;
  currency: string;
  timezone: string | null;
  planName: string | null;
  shopifyPlus: boolean;
  taxesIncluded: boolean;
  weightUnit: string | null;
}

export interface ShopifyIntegrationMeta {
  id: string;
  name: string;
  status: string;
  enabled: boolean;
  shopDomain: string | null;
  apiVersion: string;
  accessMode: string;
  grantedScopes: string[];
  expiringOfflineToken: boolean;
  lastSyncedAt: string | null;
  errorCount: number;
  errorMessage: string | null;
}

export interface ShopifyOverviewCounts {
  products: number;
  variants: number;
  customers: number;
  orders: number;
  locations: number;
  inventoryItems: number;
  inventoryLevels: number;
  transactions: number;
  payments: number;
  refunds: number;
  fulfillments: number;
  fulfillmentOrders: number;
  collections: number;
  discounts: number;
}

export interface ShopifyCurrencySales {
  grossSales: number;
  refunds: number;
  netSales: number;
  orderCount: number;
}

export interface ShopifySyncRunSummary {
  id: string;
  entityType: string;
  direction: string;
  trigger: string;
  status: string;
  startedAt: string;
  completedAt: string | null;
  totalRecords: number;
  processedRecords: number;
  successfulRecords: number;
  failedRecords: number;
  skippedRecords: number;
  errorMessage: string | null;
}

export interface ShopifyOverviewResponse {
  integration: ShopifyIntegrationMeta;
  store: ShopifyStoreMetadata;
  counts: ShopifyOverviewCounts;
  metrics: {
    salesByCurrency: Record<string, ShopifyCurrencySales>;
    webhooks: {
      activeSubscriptions: number;
      totalEvents: number;
      failedEvents: number;
    };
  };
  cursors: Array<{
    entityType: string;
    cursorKey: string;
    lastSyncedAt: string | null;
  }>;
  recentSyncRuns: ShopifySyncRunSummary[];
}

export interface ShopifyRecordsPage<T = Record<string, unknown>> {
  entityType: string;
  page: number;
  limit: number;
  total: number;
  data: T[];
}

export interface ShopifyVariantRecord {
  id: string;
  title: string;
  sku: string | null;
  barcode: string | null;
  barcodes?: Array<{ type: string | null; value: string }>;
  price: number;
  compareAtPrice: number | null;
  inventoryQuantity: number;
  inventoryItemId?: string;
  erpProductId?: string;
  imageUrl?: string | null;
}

export interface ShopifyProductRecord {
  id: string;
  externalId: string;
  internalId: string | null;
  title: string;
  handle: string | null;
  vendor: string | null;
  productType: string | null;
  status: string;
  totalInventory: number;
  minPrice: number;
  maxPrice: number;
  variantCount: number;
  variants: ShopifyVariantRecord[];
  images: Array<{ id: string; url: string | null; altText: string | null }>;
  syncedAt: string;
}

export interface ShopifyCustomerRecord {
  id: string;
  externalId: string;
  internalId: string | null;
  name: string;
  email: string | null;
  phone: string | null;
  ordersCount: number;
  totalSpent: number;
  currency: string;
  tags: string[];
  state: string | null;
  emailMarketingConsent?: {
    marketingState?: string;
    state?: string;
    marketingOptInLevel?: string;
    consentUpdatedAt?: string | null;
    collectedFrom?: string | null;
  } | null;
  smsMarketingConsent?: {
    marketingState?: string;
    state?: string;
    marketingOptInLevel?: string;
    consentUpdatedAt?: string | null;
    collectedFrom?: string | null;
  } | null;
  defaultAddress?: Record<string, unknown> | null;
  syncedAt: string;
}

export interface ShopifyOrderRecord {
  id: string;
  externalId: string;
  internalId: string | null;
  orderNumber: string;
  email: string | null;
  customerName: string | null;
  financialStatus: string | null;
  fulfillmentStatus: string | null;
  erpStatus?: string | null;
  erpOrderNumber?: string | null;
  currency: string;
  subtotalPrice: number;
  totalDiscounts: number;
  totalTax: number;
  totalShipping: number;
  totalPrice: number;
  totalRefunded: number;
  netPayment: number;
  lineItemCount: number;
  createdAt: string | null;
  cancelledAt: string | null;
  syncedAt: string;
}

export interface ShopifyOrderDetailResponse {
  order: ShopifyOrderRecord & {
    billingAddress?: Record<string, unknown> | null;
    shippingAddress?: Record<string, unknown> | null;
    lineItems?: Array<Record<string, unknown>>;
    note?: string | null;
    cancelReason?: string | null;
  };
  erpSalesOrder: {
    id: string;
    orderNumber: string;
    status: string;
    totalAmount: string | number;
    items?: Array<Record<string, unknown>>;
  } | null;
  transactions: Array<Record<string, unknown>>;
  refunds: Array<Record<string, unknown>>;
  fulfillments: Array<Record<string, unknown>>;
  fulfillmentOrders: Array<Record<string, unknown>>;
}

export interface ShopifyWarehouseMapping {
  shopifyLocationId: string;
  name: string;
  isActive: boolean;
  fulfillsOnlineOrders: boolean;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  warehouse: {
    id: string;
    code: string;
    name: string;
    status: string;
  } | null;
  stockSummary: {
    skuCount: number;
    onHand: number;
    reserved: number;
    damaged: number;
    stockValue: number;
  };
  syncedAt: string;
}

export interface ShopifyFinanceResponse {
  totalsByCurrency: Record<
    string,
    { captured: number; refunded: number; net: number; pending: number }
  >;
  reconciliation: {
    checkedOrders: number;
    mismatchCount: number;
    mismatches: Array<{
      externalOrderId: string;
      orderNumber: string;
      currency: string;
      orderTotal: number;
      netPayment: number;
      variance: number;
    }>;
  };
  transactions: ShopifyRecordsPage;
  payments: ShopifyRecordsPage;
  refunds: ShopifyRecordsPage;
}

export interface ShopifyWebhookSubscription {
  id: string;
  topic: string;
  format: string;
  callbackUrl: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface ShopifyWebhookEventItem {
  id: string;
  eventId: string | null;
  eventType: string;
  status: string;
  errorMessage: string | null;
  retryCount: number;
  receivedAt: string;
  processedAt: string | null;
}

export interface ShopifyWebhookStatusResponse {
  callbackUrl: string | null;
  supportedTopics: string[];
  complianceTopics: string[];
  subscriptions: ShopifyWebhookSubscription[];
  webhooksSyncedAt: string | null;
  stats: {
    totalEvents: number;
    failedEvents: number;
    activeSubscriptions: number;
    expectedSubscriptions: number;
  };
  events: ShopifyWebhookEventItem[];
}

export type ShopifyTabKey =
  | "overview"
  | "products"
  | "orders"
  | "customers"
  | "inventory"
  | "finance"
  | "fulfillments"
  | "collections"
  | "discounts"
  | "sync"
  | "webhooks"
  | "settings";
