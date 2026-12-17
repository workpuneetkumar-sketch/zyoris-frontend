"use client";

import React from "react";
import { RazorpayDataDashboard } from "@/components/razorpay/RazorpayDataDashboard";

export default function RazorpayIntegrationDashboardPage() {
  return (
    <div className="p-6 max-w-7xl mx-auto">
      <RazorpayDataDashboard variant="integrations" />
    </div>
  );
}
