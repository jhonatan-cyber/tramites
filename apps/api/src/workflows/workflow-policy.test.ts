import { describe, expect, it } from 'bun:test';
import { BadRequestException } from '@nestjs/common';
import { WorkflowConfiguration } from './workflow-configuration';
import { assertWorkflowTransition, validateWorkflowConfiguration } from './workflow-policy';

const configuration: WorkflowConfiguration = {
  initialStageKey: 'received',
  finalStageKey: 'closed',
  stages: [
    { key: 'received', label: 'Recibido' },
    { key: 'review', label: 'En revisión' },
    { key: 'closed', label: 'Cerrado' },
  ],
  transitions: { received: ['review'], review: ['closed'] },
};

describe('workflow policy', () => {
  it('acepta un flujo conectado con una ruta hasta el cierre', () => {
    expect(() => validateWorkflowConfiguration(configuration)).not.toThrow();
    expect(() => assertWorkflowTransition(configuration, 'received', 'review')).not.toThrow();
  });

  it('rechaza una transición no publicada', () => {
    expect(() => assertWorkflowTransition(configuration, 'received', 'closed')).toThrow(BadRequestException);
  });

  it('rechaza etapas que no pueden alcanzar el cierre', () => {
    const invalid = {
      ...configuration,
      stages: [...configuration.stages, { key: 'orphan', label: 'Sin ruta' }],
    };
    expect(() => validateWorkflowConfiguration(invalid)).toThrow(BadRequestException);
  });

  it('rechaza una etapa que no se alcanza desde el inicio aunque pueda cerrarse', () => {
    const invalid = {
      ...configuration,
      stages: [...configuration.stages, { key: 'detour', label: 'Desvío' }],
      transitions: { ...configuration.transitions, detour: ['closed'] },
    };
    expect(() => validateWorkflowConfiguration(invalid)).toThrow(BadRequestException);
  });

  it('rechaza plazos fuera de rango y destinos inexistentes', () => {
    expect(() => validateWorkflowConfiguration({
      ...configuration,
      stages: [{ ...configuration.stages[0], defaultDueDays: 0 }, ...configuration.stages.slice(1)],
    })).toThrow(BadRequestException);
    expect(() => validateWorkflowConfiguration({
      ...configuration,
      transitions: { received: ['missing'], review: ['closed'] },
    })).toThrow(BadRequestException);
  });
});