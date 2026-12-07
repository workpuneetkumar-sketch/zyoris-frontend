"use client";

import React from "react";
import Link from "next/link";
import { ShieldAlert, ArrowLeft } from "lucide-react";

interface FinanceAccessDeniedProps {
  title?: string;
  message?: string;
  backHref?: string;
  backLabel?: string;
}

export function FinanceAccessDenied({
  title = "Access Restricted",
  message = "Your current role does not have permission to view this Finance section. Contact an administrator if you need access.",
  backHref = "/dashboard",
  backLabel = "Back to Dashboard",
}: FinanceAccessDeniedProps) {
  return (
    <div className="min-h-[60vh] bg-[#f4f6fa] flex items-center justify-center p-6">
      <div className="bg-white rounded-2xl border border-[#dde2ee] shadow-sm p-8 max-w-md w-full text-center">
        <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert size={24} />
        </div>
        <h2 className="text-lg font-bold text-gray-900 mb-1">{title}</h2>
        <p className="text-sm text-gray-500 mb-6">{message}</p>
        <Link
          href={backHref}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#4f46e5] hover:bg-indigo-700 text-white text-sm font-semibold transition-colors"
        >
          <ArrowLeft size={15} />
          {backLabel}
        </Link>
      </div>
    </div>
  );
}
