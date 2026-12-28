"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  Boxes,
  ClipboardCheck,
  Lock,
  Package,
  Scale,
  ShieldAlert,
  Warehouse,
} from "lucide-react";

const TABS = [
  { href: "/inventory", label: "Stock Overview", icon: Boxes, exact: true },
  { href: "/inventory/products", label: "Products / SKUs", icon: Package },
  { href: "/inventory/warehouses", label: "Warehouses & Bins", icon: Warehouse },
  { href: "/inventory/movements", label: "Movements & Operations", icon: ArrowLeftRight },
  { href: "/inventory/reservations", label: "Reservations", icon: Lock },
  { href: "/inventory/restricted-stock", label: "Restricted Stock", icon: ShieldAlert },
  { href: "/inventory/counts", label: "Stock Counts", icon: ClipboardCheck },
  { href: "/inventory/valuation", label: "Valuation & GL", icon: Scale },
];

export function InventorySubNav() {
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
