export type DemoCampaignResults = {
  simulation: true;
  totalCalls: number;
  completedCalls: number;
  failedCalls: number;
  outcomes: Array<{
    type: "understood" | "requested_follow_up" | "no_response";
    count: number;
    example: string;
  }>;
};

export function createDemoCampaignResults(totalCalls: number): DemoCampaignResults {
  const total = Math.max(0, Math.floor(totalCalls));
  const understood = Math.round(total * 0.68);
  const requestedFollowUp = Math.round(total * 0.16);
  const noResponse = Math.max(0, total - understood - requestedFollowUp);

  return {
    simulation: true,
    totalCalls: total,
    completedCalls: total,
    failedCalls: 0,
    outcomes: [
      {
        type: "understood",
        count: understood,
        example: "I understand the reminder. I’ll check the details today.",
      },
      {
        type: "requested_follow_up",
        count: requestedFollowUp,
        example: "Could you share the details again so I can review them?",
      },
      {
        type: "no_response",
        count: noResponse,
        example: "No response in this simulated call.",
      },
    ],
  };
}
