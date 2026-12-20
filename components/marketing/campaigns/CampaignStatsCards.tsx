"use client";

import React, { useMemo } from "react";
import { Campaign } from "@/lib/api/marketingApi";
import { Megaphone, TrendingUp, IndianRupee, Activity, Wallet } from "lucide-react";

interface Props {
  campaigns: Campaign[];
}

const CampaignStatsCards: React.FC<Props> = ({ campaigns }) => {
  const stats = useMemo(() => {
    const total = campaigns.length;
    const active = campaigns.filter((c) => c.status === "ACTIVE").length;
    const totalBudget = campaigns.reduce((sum, c) => sum + c.budget, 0);
    const totalSpent = campaigns.reduce((sum, c) => sum + (c.spent || 0), 0);
    const remaining = totalBudget - totalSpent;
    return { total, active, totalBudget, totalSpent, remaining };
  }, [campaigns]);

  const cards = [
    {
      label: "Total Campaigns",
      value: stats.total,
      icon: Megaphone,
      iconBg: "bg-blue-50",
      iconColor: "text-blue-600",
    },
    {
      label: "Active",
      value: stats.active,
      icon: TrendingUp,
      iconBg: "bg-emerald-50",
      iconColor: "text-emerald-600",
    },
    {
      label: "Total Budget",
      value: `₹${stats.totalBudget.toLocaleString("en-IN")}`,
      icon: IndianRupee,
      iconBg: "bg-violet-50",
      iconColor: "text-violet-600",
    },
    {
      label: "Total Spent",
      value: `₹${stats.totalSpent.toLocaleString("en-IN")}`,
      icon: Activity,
      iconBg: "bg-amber-50",
      iconColor: "text-amber-600",
    },
    {
      label: "Remaining",
      value: `₹${stats.remaining.toLocaleString("en-IN")}`,
      icon: Wallet,
      iconBg: "bg-cyan-50",
      iconColor: "text-cyan-600",
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-5">
      {cards.map((card) => (
        <div
          key={card.label}
          className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <p className="text-xs font-medium text-gray-500 mb-1 truncate">
              {card.label}
            </p>
            <p className="text-2xl sm:text-3xl font-bold text-gray-900 leading-none tracking-tight">
              {card.value}
            </p>
            <p className="text-xs text-gray-400 mt-1.5">All time</p>
          </div>
          <div
            className={`w-11 h-11 rounded-full ${card.iconBg} flex items-center justify-center shrink-0`}
          >
            <card.icon size={20} className={card.iconColor} />
          </div>
        </div>
      ))}
    </div>
  );
};

export default CampaignStatsCards;
