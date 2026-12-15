"use client";

import { useEffect, useState } from "react";
import type { CampaignPreviewData } from "@/lib/campaign";
import { createDemoCampaignResults, type DemoCampaignResults } from "@/lib/campaign-demo-results";
import { CampaignPreviewCard } from "./campaign-preview-card";
import { CampaignProgressCard, type CampaignProgressData } from "./campaign-progress-card";

export function CampaignDemoWorkflow({
  campaign,
  isReadonly,
  onDemoResultsReady,
}: {
  campaign: CampaignPreviewData;
  isReadonly?: boolean;
  onDemoResultsReady?: (results: DemoCampaignResults) => void;
}) {
  const [approved, setApproved] = useState(campaign.status === "approved");
  const [tick, setTick] = useState(0);
  const [stopped, setStopped] = useState(false);
  const total = campaign.targetCount;

  useEffect(() => {
    if (approved && tick >= total) {
      onDemoResultsReady?.(createDemoCampaignResults(total));
    }
  }, [approved, onDemoResultsReady, tick, total]);

  useEffect(() => {
    if (!approved || stopped || tick >= total) return;
    const timer = window.setTimeout(() => setTick((value) => value + 1), 1800);
    return () => window.clearTimeout(timer);
  }, [approved, stopped, tick, total]);

  const completed = Math.min(tick, total);
  const isRunning = approved && !stopped && completed < total;
  const progress: CampaignProgressData = {
    id: `CAMP-${campaign.id.replace(/[^a-z0-9]/gi, "").slice(-4).toUpperCase() || "1024"}`,
    name: `${campaign.department} Campaign`,
    purpose: campaign.summary,
    initiatedBy: `${campaign.department} Clerk`,
    status: stopped ? "stopped" : completed >= total ? "completed" : "running",
    targetCount: total,
    metrics: {
      totalCalls: total,
      completedCalls: completed,
      inProgressCalls: isRunning ? 1 : 0,
      pendingCalls: Math.max(total - completed - (isRunning ? 1 : 0), 0),
      failedCalls: 0,
    },
    recentActivities: campaign.students
      .slice(0, Math.min(completed + (isRunning ? 1 : 0), 5))
      .map((student, index) => ({
      studentName: student.name,
      studentIdentifier: student.idNumber,
      phone: student.phone,
      status:
        index < completed
          ? "completed"
          : tick % 2 === 0
            ? "ringing"
            : "speaking",
      timestamp: Date.now() - Math.max(completed - index, 0) * 60_000,
      })),
  };

  if (approved) {
    return (
      <div className="w-full rounded-2xl border border-border bg-background p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-[10px] font-medium uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
            Demo simulation · no real calls
          </p>
          <button
            aria-label={isRunning ? "Stop campaign simulation" : undefined}
            className="shrink-0 rounded-lg border border-red-600/40 px-3 py-1.5 font-medium text-red-700 text-xs transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-400/40 dark:text-red-300 dark:hover:bg-red-950/30"
            disabled={!isRunning || isReadonly}
            onClick={() => setStopped(true)}
            title={isRunning ? "Stop this demo campaign" : "Campaign is no longer running"}
            type="button"
          >
            Stop campaign
          </button>
        </div>
        <CampaignProgressCard campaign={progress} />
      </div>
    );
  }

  return (
    <CampaignPreviewCard
      campaign={campaign}
      demoProgress
      isReadonly={isReadonly}
      onApprove={() => setApproved(true)}
    />
  );
}
