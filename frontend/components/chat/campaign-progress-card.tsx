"use client";

export interface CampaignProgressData {
  id?: string | null;
  name?: string | null;
  purpose?: string | null;
  initiatedBy?: string | null;
  createdAt?: string | Date | null;
  startedAt?: string | Date | null;
  status?: "running" | "paused" | "completed" | "failed" | "stopped" | null;
  targetCount?: number | null;
  metrics?: {
    totalCalls?: number | null;
    completedCalls?: number | null;
    inProgressCalls?: number | null;
    pendingCalls?: number | null;
    failedCalls?: number | null;
  } | null;
  recentActivities?: Array<{
    studentName?: string | null;
    studentIdentifier?: string | null;
    phone?: string | null;
    status?: "ongoing" | "ringing" | "speaking" | "completed" | "failed" | null;
    timestamp?: string | number | Date | null;
  }> | null;
}

export interface CampaignProgressCardProps {
  campaign?: CampaignProgressData | null;
  isLoading?: boolean;
  error?: string | null;
}

const numberFormat = new Intl.NumberFormat("en");
const number = (value?: number | null) =>
  numberFormat.format(typeof value === "number" && Number.isFinite(value) ? Math.max(0, value) : 0);

export function CampaignProgressCard({ campaign, isLoading, error }: CampaignProgressCardProps) {
  if (isLoading || error || !campaign) {
    return (
      <div className="w-full rounded-2xl border border-border bg-background p-5 text-sm text-muted-foreground" role={error ? "alert" : "status"}>
        {isLoading ? "Loading campaign progress…" : error || "Campaign progress is not available yet."}
      </div>
    );
  }

  const metrics = campaign.metrics;
  const total = Math.max(0, metrics?.totalCalls ?? 0);
  const completed = Math.max(0, metrics?.completedCalls ?? 0);
  const percent = total ? Math.min(100, Math.round((completed / total) * 100)) : 0;
  const counts = [
    { label: "Completed", value: metrics?.completedCalls },
    { label: "In progress", value: metrics?.inProgressCalls },
    { label: "Pending", value: metrics?.pendingCalls },
    { label: "Failed", value: metrics?.failedCalls },
  ];

  return (
    <section aria-label="Live campaign progress" className="w-full border-t border-border pt-5 text-foreground" data-no-chat-autoscroll="true" data-testid="campaign-progress-card">
      <h3 className="text-base font-semibold">Live progress</h3>
      <div className="mt-5 flex items-end justify-between gap-3">
        <span className="text-3xl font-semibold leading-none text-emerald-600 dark:text-emerald-400">{number(completed)}</span>
        <span className="text-right text-sm text-muted-foreground">of {number(total)} calls completed</span>
      </div>
      <div aria-label={`${percent}% of calls completed`} aria-valuemax={100} aria-valuemin={0} aria-valuenow={percent} className="mt-4 h-2.5 overflow-hidden rounded-full bg-muted" role="progressbar">
        <div className="h-full rounded-full bg-emerald-600 transition-[width] duration-500 dark:bg-emerald-500" style={{ width: `${percent}%` }} />
      </div>
      <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5">
        {counts.map((count) => (
          <div className="min-w-0 px-1" key={count.label}>
            <p className={`text-2xl font-semibold tabular-nums ${count.label === "Failed" ? "text-red-600 dark:text-red-400" : "text-foreground"}`}>{number(count.value)}</p>
            <p className="mt-1.5 text-sm text-muted-foreground">{count.label}</p>
          </div>
        ))}
      </div>
      <div className="mt-6 border-t border-border pt-4">
        <h4 className="text-sm font-semibold">Recent activity</h4>
        {campaign.recentActivities?.length ? (
          <div className="mt-3 h-40 overflow-auto overscroll-contain rounded-lg border border-border/50">
            <table className="w-full min-w-[520px] border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-muted text-[10px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Student</th>
                  <th className="px-3 py-2 font-medium">Student ID</th>
                  <th className="px-3 py-2 font-medium">Phone</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
            {campaign.recentActivities
              .slice()
              .sort((a, b) => {
                const timeA = a.timestamp
                  ? new Date(a.timestamp instanceof Date ? a.timestamp.getTime() : a.timestamp).getTime()
                  : 0;
                const timeB = b.timestamp
                  ? new Date(b.timestamp instanceof Date ? b.timestamp.getTime() : b.timestamp).getTime()
                  : 0;
                return timeB - timeA;
              })
              .slice(0, 5)
              .map((activity, index) => {
              const state = activity.status ?? "ongoing";
              const label = state === "ongoing" ? "ongoing" : state;
              const color = state === "completed"
                ? "text-emerald-600 dark:text-emerald-400"
                : state === "failed"
                  ? "text-red-600 dark:text-red-400"
                  : state === "speaking"
                    ? "text-emerald-700 dark:text-emerald-300"
                  : "text-muted-foreground";

              return (
                <tr className="text-foreground" key={`${activity.studentIdentifier ?? "student"}-${index}`}>
                  <td className="px-3 py-2 font-medium">{activity.studentName || "Student"}</td>
                  <td className="px-3 py-2 font-mono text-muted-foreground">{activity.studentIdentifier || "—"}</td>
                  <td className="px-3 py-2 font-mono text-muted-foreground">{activity.phone || "—"}</td>
                  <td className={`px-3 py-2 font-medium capitalize ${color}`}>{label}</td>
                </tr>
              );
              })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">No recent call activity.</p>
        )}
      </div>
    </section>
  );
}
