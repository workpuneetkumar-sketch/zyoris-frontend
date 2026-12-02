import Link from "next/link";
import { FileQuestion, ArrowLeft } from "lucide-react";

export default function FinanceNotFound() {
  return (
    <div className="min-h-[70vh] bg-[#f4f6fa] flex items-center justify-center p-6">
      <div className="bg-white rounded-2xl border border-[#dde2ee] shadow-sm p-8 max-w-md w-full text-center">
        <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 text-[#4f46e5] flex items-center justify-center mx-auto mb-4">
          <FileQuestion size={24} />
        </div>
        <h1 className="text-xl font-bold text-gray-900 mb-1">Finance Page Not Found</h1>
        <p className="text-sm text-gray-500 mb-6">
          The Finance route you requested does not exist or has been moved.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/finance"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#4f46e5] hover:bg-indigo-700 text-white text-sm font-semibold transition-colors"
          >
            <ArrowLeft size={15} />
            Back to Finance Overview
          </Link>
          <Link
            href="/finance/invoices"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#dde2ee] bg-white hover:bg-gray-50 text-gray-700 text-sm font-medium transition-colors"
          >
            View Invoices
          </Link>
        </div>
      </div>
    </div>
  );
}
