import { BadRequestException } from '@nestjs/common';
import { WorkflowConfiguration, WorkflowStage } from './workflow-configuration';

export function validateWorkflowConfiguration(configuration: WorkflowConfiguration): void {
  if (
    !configuration ||
    !Array.isArray(configuration.stages) ||
    configuration.stages.length < 2 ||
    configuration.stages.length > 20
  ) {
    throw new BadRequestException('El flujo debe tener entre 2 y 20 etapas.');
  }

  const stages = new Map<string, WorkflowStage>();
  for (const stage of configuration.stages) {
    if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(stage.key) || !stage.label?.trim()) {
      throw new BadRequestException('Cada etapa requiere una clave y un nombre válidos.');
    }
    if (stages.has(stage.key)) throw new BadRequestException(`La etapa ${stage.key} está repetida.`);
    if (
      stage.defaultDueDays !== undefined &&
      (!Number.isInteger(stage.defaultDueDays) || stage.defaultDueDays < 1 || stage.defaultDueDays > 365)
    ) {
      throw new BadRequestException(`El plazo de ${stage.key} debe estar entre 1 y 365 días.`);
    }
    stages.set(stage.key, stage);
  }

  if (!stages.has(configuration.initialStageKey) || !stages.has(configuration.finalStageKey)) {
    throw new BadRequestException('Las etapas inicial y final deben pertenecer al flujo.');
  }
  if (configuration.initialStageKey === configuration.finalStageKey) {
    throw new BadRequestException('Las etapas inicial y final deben ser distintas.');
  }
  if (!configuration.transitions || typeof configuration.transitions !== 'object') {
    throw new BadRequestException('Define las transiciones permitidas para el flujo.');
  }

  const outgoing = new Map<string, string[]>();
  for (const [source, targets] of Object.entries(configuration.transitions)) {
    if (!stages.has(source) || source === configuration.finalStageKey || !Array.isArray(targets)) {
      throw new BadRequestException(`La transición de origen ${source} no es válida.`);
    }
    if (targets.some((target) => !stages.has(target) || target === source)) {
      throw new BadRequestException(`La etapa ${source} tiene un destino desconocido o una auto-transición.`);
    }
    if (new Set(targets).size !== targets.length) {
      throw new BadRequestException(`La etapa ${source} tiene destinos duplicados.`);
    }
    outgoing.set(source, targets);
  }

  const canReachFinal = (stage: string, visited = new Set<string>()): boolean => {
    if (stage === configuration.finalStageKey) return true;
    if (visited.has(stage)) return false;
    const nextVisited = new Set(visited).add(stage);
    return (outgoing.get(stage) ?? []).some((target) => canReachFinal(target, nextVisited));
  };

  for (const stage of stages.keys()) {
    if (stage !== configuration.finalStageKey && !canReachFinal(stage)) {
      throw new BadRequestException(`No hay una ruta desde ${stage} hasta la etapa final.`);
    }
  }

  const reachable = new Set([configuration.initialStageKey]);
  const pending = [configuration.initialStageKey];
  while (pending.length > 0) {
    const stage = pending.shift()!;
    for (const target of outgoing.get(stage) ?? []) {
      if (!reachable.has(target)) {
        reachable.add(target);
        pending.push(target);
      }
    }
  }
  for (const stage of stages.keys()) {
    if (!reachable.has(stage)) throw new BadRequestException(`La etapa ${stage} no se alcanza desde el inicio.`);
  }
}

export function assertWorkflowTransition(
  configuration: WorkflowConfiguration,
  fromStage: string,
  toStage: string,
): void {
  const targets = Object.prototype.hasOwnProperty.call(configuration.transitions, fromStage)
    ? configuration.transitions[fromStage]
    : [];
  if (!targets.includes(toStage)) {
    throw new BadRequestException(`No se permite pasar de ${fromStage} a ${toStage}.`);
  }
}

export function findWorkflowStage(configuration: WorkflowConfiguration, key: string): WorkflowStage {
  const stage = configuration.stages.find((candidate) => candidate.key === key);
  if (!stage) throw new BadRequestException(`La etapa ${key} no pertenece a la versión del flujo.`);
  return stage;
}