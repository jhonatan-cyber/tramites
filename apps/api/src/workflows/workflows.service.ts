import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuthenticatedUser } from '../common/authenticated-user';
import { CreateWorkflowDto } from './dto/create-workflow.dto';
import { PublishWorkflowVersionDto } from './dto/publish-workflow-version.dto';
import { WorkflowDefinition } from './workflow-definition.entity';
import { WorkflowVersion } from './workflow-version.entity';
import { validateWorkflowConfiguration } from './workflow-policy';

@Injectable()
export class WorkflowsService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(WorkflowDefinition) private readonly workflows: Repository<WorkflowDefinition>,
    @InjectRepository(WorkflowVersion) private readonly versions: Repository<WorkflowVersion>,
  ) {}

  async list() {
    const workflows = await this.workflows.find({ where: { isActive: true }, order: { label: 'ASC' } });
    return Promise.all(
      workflows.map(async (workflow) => {
        const version = await this.versions.findOneBy({
          workflowId: workflow.id,
          version: workflow.currentVersion,
        });
        return { ...workflow, configuration: version?.configuration ?? null };
      }),
    );
  }

  async create(dto: CreateWorkflowDto, actor: AuthenticatedUser) {
    this.assertCanManage(actor);
    validateWorkflowConfiguration(dto.configuration);
    if (await this.workflows.findOneBy({ key: dto.key })) {
      throw new ConflictException(`Ya existe el flujo ${dto.key}.`);
    }

    return this.dataSource.transaction(async (manager) => {
      const workflows = manager.getRepository(WorkflowDefinition);
      const versions = manager.getRepository(WorkflowVersion);
      const workflow = await workflows.save(
        workflows.create({
          key: dto.key,
          label: dto.label.trim(),
          currentVersion: 1,
          isActive: true,
          createdByUserId: actor.id,
        }),
      );
      const version = await versions.save(
        versions.create({
          workflowId: workflow.id,
          version: 1,
          configuration: dto.configuration,
          createdByUserId: actor.id,
        }),
      );
      return { ...workflow, configuration: version.configuration };
    });
  }

  async publishVersion(key: string, dto: PublishWorkflowVersionDto, actor: AuthenticatedUser) {
    this.assertCanManage(actor);
    validateWorkflowConfiguration(dto.configuration);

    return this.dataSource.transaction(async (manager) => {
      const workflows = manager.getRepository(WorkflowDefinition);
      const versions = manager.getRepository(WorkflowVersion);
      const workflow = await workflows.findOne({
        where: { key, isActive: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!workflow) throw new NotFoundException('No se encontró el tipo de trámite activo.');

      const versionNumber = workflow.currentVersion + 1;
      const version = await versions.save(
        versions.create({
          workflowId: workflow.id,
          version: versionNumber,
          configuration: dto.configuration,
          createdByUserId: actor.id,
        }),
      );
      workflow.currentVersion = versionNumber;
      workflow.label = dto.label.trim();
      await workflows.save(workflow);
      return { ...workflow, configuration: version.configuration };
    });
  }

  async getActiveVersion(key: string): Promise<{ workflow: WorkflowDefinition; version: WorkflowVersion }> {
    const workflow = await this.workflows.findOneBy({ key, isActive: true });
    if (!workflow) throw new NotFoundException('No se encontró el tipo de trámite activo.');
    const version = await this.versions.findOneBy({ workflowId: workflow.id, version: workflow.currentVersion });
    if (!version) throw new NotFoundException('El tipo de trámite no tiene una versión publicada.');
    return { workflow, version };
  }

  async getVersion(id: string): Promise<WorkflowVersion> {
    const version = await this.versions.findOneBy({ id });
    if (!version) throw new NotFoundException('No se encontró la versión del flujo.');
    return version;
  }

  private assertCanManage(actor: AuthenticatedUser): void {
    if (!actor.permissions.includes('workflows:manage')) throw new ForbiddenException();
  }
}