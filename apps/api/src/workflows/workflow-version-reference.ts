import { WorkflowConfiguration } from './workflow-configuration';

export interface PinnedWorkflowVersion {
  workflowVersionId: string;
  version: number;
  configuration: WorkflowConfiguration;
}

export function pinWorkflowVersion(version: {
  id: string;
  version: number;
  configuration: WorkflowConfiguration;
}): PinnedWorkflowVersion {
  return {
    workflowVersionId: version.id,
    version: version.version,
    configuration: structuredClone(version.configuration),
  };
}