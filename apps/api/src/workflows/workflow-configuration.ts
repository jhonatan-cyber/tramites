export interface WorkflowStage {
  key: string;
  label: string;
  defaultDueDays?: number;
}

export interface WorkflowConfiguration {
  initialStageKey: string;
  finalStageKey: string;
  stages: WorkflowStage[];
  transitions: Record<string, string[]>;
}