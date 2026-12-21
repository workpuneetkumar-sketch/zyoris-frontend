import React, { Suspense } from "react";
import { SlackIntegrationDashboard } from "@/components/slack/SlackIntegrationDashboard";

export default function SlackIntegrationPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-sm text-slate-500">
          Loading Slack integration...
        </div>
      }
    >
      <SlackIntegrationDashboard />
    </Suspense>
  );
}
