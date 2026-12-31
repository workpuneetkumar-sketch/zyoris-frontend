export type RequisitionStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "CHANGES_REQUESTED"
  | "APPROVED"
  | "REJECTED"
  | "CONVERTED_TO_RFQ"
  | "CONVERTED_TO_PO"
  | "CANCELLED";

export type RfqStatus =
  | "DRAFT"
  | "OPEN"
  | "EVALUATING"
  | "AWARDED"
  | "CLOSED"
  | "CANCELLED";

export type VendorInvitationStatus =
  | "INVITED"
  | "VIEWED"
  | "QUOTED"
  | "DECLINED"
  | "EXPIRED";

export type PurchaseOrderStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "ISSUED"
  | "PARTIALLY_RECEIVED"
  | "COMPLETED"
  | "CLOSED"
  | "CANCELLED";

export type ThreeWayMatchStatus =
  | "PENDING_GRN"
  | "PENDING_BILL"
  | "MATCHED"
  | "QUANTITY_MISMATCH"
  | "PRICE_MISMATCH"
  | "TAX_MISMATCH"
  | "VENDOR_MISMATCH"
  | "MULTI_MISMATCH";

export type PayableApprovalStatus =
  | "PENDING_MATCH"
  | "ELIGIBLE"
  | "HOLD"
  | "MISMATCH_HOLD"
  | "APPROVED_OVERRIDE"
  | "PARTIALLY_PAID"
  | "REJECTED"
  | "BLOCKED"
  | "APPROVED"
  | "PAID";

export interface AttachmentRef {
  fileUploadId: string;
  fileName: string;
  fileType?: string;
  fileSize?: number;
  url?: string;
}

export interface Vendor {
  id: string;
  vendorCode?: string;
  name: string;
  email?: string;
  phone?: string;
  contactPerson?: string;
  gstin?: string | null;
  pan?: string | null;
  state?: string | null;
  tdsSection?: string | null;
  deducteeCategory?: string | null;
  tdsExemption?: { reason: string; reference: string; validTo?: string | null } | null;
  paymentTerms?: string;
  currency?: string;
  address?: string;
  status: "ACTIVE" | "INACTIVE" | "BLOCKED";
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateVendorPayload {
  vendorCode?: string;
  name: string;
  email?: string | null;
  phone?: string;
  contactPerson?: string;
  gstin?: string | null;
  pan?: string | null;
  state?: string | null;
  tdsSection?: string | null;
  deducteeCategory?: string | null;
  tdsExemption?: { reason: string; reference: string; validTo?: string | null } | null;
  paymentTerms?: string;
  currency?: string;
  address?: string;
  status?: "ACTIVE" | "INACTIVE" | "BLOCKED";
}

export interface RequisitionLine {
  id?: string;
  productId: string;
  productCode?: string;
  productName?: string;
  quantity: number;
  unit: string;
  estimatedUnitPrice?: number;
  notes?: string;
}

export interface ApprovalHistoryEntry {
  id: string;
  action: "CREATED" | "SUBMITTED" | "APPROVED" | "REJECTED" | "CHANGES_REQUESTED" | "AWARDED" | "AMENDED" | "ISSUED" | "CLOSED" | "CANCELLED" | string;
  actorId?: string;
  actorName?: string;
  actorRole?: string;
  comment?: string;
  createdAt: string;
}

export interface PurchaseRequisition {
  id: string;
  requisitionNumber: string;
  requesterId?: string;
  requesterName?: string;
  department: string;
  costCenter?: string;
  requiredByDate: string;
  reason: string;
  status: RequisitionStatus;
  nextStep?: string;
  lines: RequisitionLine[];
  attachments: AttachmentRef[];
  approvalHistory: ApprovalHistoryEntry[];
  latestComment?: string;
  canApprove?: boolean;
  linkedRfqId?: string;
  linkedPoId?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CreateRequisitionPayload {
  department: string;
  costCenter?: string;
  requiredByDate: string;
  reason: string;
  submitImmediately?: boolean;
  lines: Array<{
    productId: string;
    quantity: number;
    unit: string;
    estimatedUnitPrice?: number;
    notes?: string;
  }>;
  attachments?: AttachmentRef[];
}

export type RequisitionAction = "SUBMIT" | "APPROVE" | "REJECT" | "REQUEST_CHANGES" | "CANCEL";

export interface RfqInvitation {
  id?: string;
  vendorId: string;
  vendorCode?: string;
  vendorName?: string;
  vendorEmail?: string;
  status: VendorInvitationStatus;
  invitedAt?: string;
  respondedAt?: string;
}

export interface VendorQuotationLine {
  id?: string;
  rfqLineId?: string;
  productId: string;
  productCode?: string;
  productName?: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  taxRate?: number;
  taxAmount?: number;
  lineTotal?: number;
  normalizedUnitPrice?: number;
  normalizedUnit?: string;
  normalizedCurrency?: string;
  unitMismatch?: boolean;
  notes?: string;
}

export interface VendorQuotation {
  id: string;
  rfqId: string;
  quoteNumber?: string;
  vendorId: string;
  vendorName?: string;
  currency: string;
  baseCurrency?: string;
  taxAmount?: number;
  subtotal?: number;
  totalAmount?: number;
  normalizedTotalAmount?: number;
  deliveryDays?: number;
  deliveryTerms?: string;
  warranty?: string;
  validUntil: string;
  isExpired?: boolean;
  hasUnitMismatch?: boolean;
  notes?: string;
  lines: VendorQuotationLine[];
  attachments: AttachmentRef[];
  submittedAt?: string;
}

export interface Rfq {
  id: string;
  rfqNumber: string;
  requisitionId: string;
  requisitionNumber?: string;
  title?: string;
  responseDeadline: string;
  status: RfqStatus;
  notes?: string;
  lines: RequisitionLine[];
  invitations: RfqInvitation[];
  quotations: VendorQuotation[];
  selectedQuoteId?: string;
  selectedVendorId?: string;
  selectedVendorName?: string;
  selectionReason?: string;
  selectedByName?: string;
  selectedAt?: string;
  approvalHistory?: ApprovalHistoryEntry[];
  linkedPoId?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CreateRfqPayload {
  requisitionId: string;
  title?: string;
  vendorIds: string[];
  responseDeadline: string;
  notes?: string;
}

export interface SubmitQuotationPayload {
  vendorId: string;
  quoteNumber?: string;
  currency: string;
  deliveryDays?: number;
  deliveryTerms?: string;
  warranty?: string;
  validUntil: string;
  notes?: string;
  lines: Array<{
    productId: string;
    quantity: number;
    unit: string;
    unitPrice: number;
    taxRate?: number;
    taxAmount?: number;
    notes?: string;
  }>;
  attachments?: AttachmentRef[];
}

export interface PurchaseOrderLine {
  id?: string;
  productId: string;
  productCode?: string;
  productName?: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  discountPercent?: number;
  discountAmount?: number;
  taxRate?: number;
  taxAmount?: number;
  lineTotal?: number;
  receivedQuantity?: number;
  acceptedQuantity?: number;
  rejectedQuantity?: number;
  returnedQuantity?: number;
  remainingQuantity?: number;
  notes?: string;
}

export interface PurchaseOrderVersion {
  version: number;
  amendedAt: string;
  amendedByName?: string;
  reason: string;
  previousTotal?: number;
  previousDeliveryDate?: string;
  previousTerms?: string;
  previousLines?: PurchaseOrderLine[];
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  version: number;
  vendorId: string;
  vendorCode?: string;
  vendorName?: string;
  requisitionId?: string;
  requisitionNumber?: string;
  rfqId?: string;
  rfqNumber?: string;
  quoteId?: string;
  currency: string;
  deliveryAddress: string;
  expectedDeliveryDate: string;
  paymentTerms?: string;
  deliveryTerms?: string;
  notes?: string;
  status: PurchaseOrderStatus;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  grandTotal: number;
  lines: PurchaseOrderLine[];
  versionHistory: PurchaseOrderVersion[];
  approvalHistory: ApprovalHistoryEntry[];
  grns?: GoodsReceivedNote[];
  returns?: PurchaseReturn[];
  vendorBills?: VendorBill[];
  createdAt: string;
  updatedAt?: string;
}

export interface CreatePurchaseOrderPayload {
  vendorId: string;
  requisitionId?: string;
  rfqId?: string;
  quoteId?: string;
  currency?: string;
  deliveryAddress: string;
  expectedDeliveryDate: string;
  paymentTerms?: string;
  deliveryTerms?: string;
  notes?: string;
  submitImmediately?: boolean;
  lines: Array<{
    productId: string;
    quantity: number;
    unit: string;
    unitPrice: number;
    discountPercent?: number;
    taxRate?: number;
    notes?: string;
  }>;
}

export type PurchaseOrderAction = "SUBMIT" | "APPROVE" | "ISSUE" | "AMEND" | "CLOSE" | "CANCEL";

export interface GrnLine {
  id?: string;
  poLineId?: string;
  productId: string;
  productCode?: string;
  productName?: string;
  unit: string;
  orderedQuantity: number;
  previouslyReceivedQuantity?: number;
  receivedQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  returnedQuantity?: number;
  returnableAccepted?: number;
  returnableRejected?: number;
  remainingQuantity: number;
  warehouseId: string;
  warehouseName?: string;
  locationId?: string;
  locationCode?: string;
  batchNumber?: string;
  serialNumbers?: string[];
  expiryDate?: string;
  rejectionReason?: string;
}

export interface GoodsReceivedNote {
  id: string;
  grnNumber: string;
  poId: string;
  poNumber?: string;
  vendorId: string;
  vendorName?: string;
  receivedDate: string;
  receivedByName?: string;
  deliveryNoteNumber?: string;
  notes?: string;
  status: "RECORDED" | "PARTIAL" | "COMPLETED";
  receiptStatus?: "PARTIALLY_RECEIVED" | "FULLY_RECEIVED" | "PARTIALLY_REJECTED" | "RETURNED";
  overReceiptReason?: string | null;
  lines: GrnLine[];
  createdAt: string;
}

export interface CreateGrnPayload {
  poId: string;
  receivedDate: string;
  deliveryNoteNumber?: string;
  notes?: string;
  idempotencyKey?: string;
  /** Needed, with permission, to accept more than was ordered */
  overReceiptReason?: string;
  lines: Array<{
    poLineId?: string;
    productId: string;
    receivedQuantity: number;
    acceptedQuantity: number;
    rejectedQuantity: number;
    warehouseId: string;
    locationId?: string;
    batchNumber?: string;
    serialNumbers?: string[];
    expiryDate?: string;
    rejectionReason?: string;
  }>;
}

export interface PurchaseReturnLine {
  id?: string;
  grnLineId?: string;
  productId: string;
  productCode?: string;
  productName?: string;
  unit?: string;
  returnQuantity: number;
  /** Part of returnQuantity that was rejected on receipt and never entered stock */
  rejectedQuantity?: number;
  reason: string;
}

export interface PurchaseReturn {
  id: string;
  returnNumber: string;
  grnId: string;
  grnNumber?: string;
  poId: string;
  poNumber?: string;
  vendorId: string;
  vendorName?: string;
  warehouseId?: string;
  reason: string;
  status: "RECORDED" | "DISPATCHED" | "CREDITED";
  lines: PurchaseReturnLine[];
  createdByName?: string;
  createdAt: string;
}

export interface CreatePurchaseReturnPayload {
  grnId: string;
  poId: string;
  warehouseId?: string;
  reason: string;
  idempotencyKey?: string;
  lines: Array<{
    grnLineId?: string;
    productId: string;
    returnQuantity: number;
    reason: string;
  }>;
}

export interface ThreeWayMatchLine {
  productId: string;
  productCode?: string;
  productName?: string;
  unit?: string;
  poQuantity: number;
  receivedQuantity: number;
  grnAcceptedQuantity: number;
  rejectedQuantity: number;
  returnedQuantity: number;
  previouslyBilledQuantity: number;
  /** Accepted, not returned and not billed before */
  billableQuantity: number;
  billedQuantity: number;
  poUnitPrice: number;
  billedUnitPrice: number;
  poTaxRate: number;
  billedTaxRate: number;
  lineMatchStatus: ThreeWayMatchStatus;
  mismatchReasons: string[];
}

export interface VendorBill {
  id: string;
  billNumber: string;
  poId: string;
  poNumber?: string;
  grnId?: string;
  grnNumber?: string;
  vendorId: string;
  vendorName?: string;
  billDate: string;
  dueDate: string;
  currency: string;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount?: number;
  balanceDue?: number;
  tdsAmount?: number;
  tdsSection?: string | null;
  taxBreakdown?: { placeOfSupply: string | null; taxable: number; cgst: number; sgst: number; igst: number; tax: number } | null;
  matchStatus: ThreeWayMatchStatus;
  mismatchReasons: string[];
  payableStatus: PayableApprovalStatus;
  holdReason?: string | null;
  matchOverrideReason?: string | null;
  matchOverriddenAt?: string | null;
  matchLines: ThreeWayMatchLine[];
  attachments?: AttachmentRef[];
  notes?: string;
  createdAt: string;
}

export interface CreateVendorBillPayload {
  billNumber: string;
  poId: string;
  grnId?: string;
  vendorId: string;
  billDate: string;
  dueDate: string;
  currency?: string;
  notes?: string;
  idempotencyKey?: string;
  placeOfSupply?: string;
  tdsSection?: string;
  lines: Array<{
    poItemId?: string;
    description: string;
    quantity: number;
    unitPrice: number;
    taxRate?: number;
    taxCode?: string;
    taxCategory?: string;
  }>;
}
