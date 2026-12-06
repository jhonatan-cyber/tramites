import { describe, expect, it } from 'bun:test';
import { WorkflowConfiguration } from './workflow-configuration';
import { pinWorkflowVersion } from './workflow-version-reference';

const configuration: WorkflowConfiguration = {
  initialStageKey: 'received',
  finalStageKey: 'closed',
  stages: [
    { key: 'received', label: 'Recibido' },
    { key: 'closed', label: 'Cerrado' },
  ],
  transitions: { received: ['closed'] },
};

describe('pinWorkflowVersion', () => {
  it('conserva una referencia y configuración propias de la versión activa', () => {
    const activeVersion = { id: 'workflow-version-1', version: 1, configuration };
    const pinned = pinWorkflowVersion(activeVersion);
    activeVersion.configuration.stages[0].label = 'Editado en otra versión';

    expect(pinned.workflowVersionId).toBe('workflow-version-1');
    expect(pinned.version).toBe(1);
    expect(pinned.configuration.stages[0].label).toBe('Recibido');
  });
});