"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutGrid,
  FilePlus2,
  ClipboardCheck,
  FileSpreadsheet,
  ShoppingCart,
  PackageCheck,
  Scale,
  Building2,
} from "lucide-react";

const TABS = [
  { href: "/procurement", label: "Overview", icon: LayoutGrid, exact: true },
  { href: "/procurement/requisitions", label: "Requisitions", icon: FilePlus2 },
  { href: "/procurement/approvals", label: "Approval Inbox", icon: ClipboardCheck },
  { href: "/procurement/rfqs", label: "RFQs & Quotes", icon: FileSpreadsheet },
  { href: "/procurement/purchase-orders", label: "Purchase Orders", icon: ShoppingCart },
  { href: "/procurement/grns", label: "GRN & Returns", icon: PackageCheck },
  { href: "/procurement/three-way-match", label: "3-Way Match", icon: Scale },
  { href: "/procurement/vendors", label: "Vendors", icon: Building2 },
];

export function ProcurementSubNav() {
  const pathname = usePathname() || "";

  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-1.5 shadow-sm overflow-x-auto">
      <div className="flex items-center gap-1 min-w-max">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = tab.exact
            ? pathname === tab.href
            : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                active
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
              }`}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
