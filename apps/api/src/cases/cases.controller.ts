import {
  Body,
  BadRequestException,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { AuthenticatedUser } from '../common/authenticated-user';
import { CurrentUser } from '../common/current-user.decorator';
import { RequirePermissions } from '../common/permissions.decorator';
import { AssignCaseDto } from './dto/assign-case.dto';
import { CaseNoteDto } from './dto/case-note.dto';
import { CreateCaseDto } from './dto/create-case.dto';
import { TransitionCaseDto } from './dto/transition-case.dto';
import { CasesService } from './cases.service';
import { DocumentsService } from '../documents/documents.service';

@Controller('cases')
export class CasesController {
  constructor(
    private readonly cases: CasesService,
    private readonly documents: DocumentsService,
  ) {}

  @Post()
  @RequirePermissions('cases:create')
  create(@Body() body: CreateCaseDto, @CurrentUser() user: AuthenticatedUser) {
    return this.cases.create(body, user);
  }

  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.cases.list(user);
  }

  @Get(':id/attachments')
  listAttachments(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.cases.listAttachments(id, user);
  }

  @Post(':id/attachments')
  @UseInterceptors(FileInterceptor('file', {
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter: (_request, file, callback) => {
      const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png'];
      if (allowedTypes.includes(file.mimetype)) callback(null, true);
      else callback(new BadRequestException('Solo se aceptan documentos PDF, PNG o JPEG.'), false);
    },
  }))
  uploadAttachment(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.documents.upload(id, file, user);
  }

  @Get(':id/attachments/:attachmentId')
  async downloadAttachment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res() response: Response,
  ) {
    const { content, attachment } = await this.documents.download(id, attachmentId, user);
    response.setHeader('Content-Type', attachment.contentType);
    response.setHeader('Content-Length', content.length);
    response.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(attachment.originalName)}`);
    response.send(content);
  }

  @Get(':id')
  getById(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.cases.getById(id, user);
  }

  @Patch(':id/assignment')
  @RequirePermissions('cases:manage')
  assign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AssignCaseDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.cases.assign(id, body, user);
  }

  @Patch(':id/stage')
  @RequirePermissions('cases:manage')
  transition(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: TransitionCaseDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.cases.transition(id, body, user);
  }

  @Post(':id/information-requests')
  @RequirePermissions('cases:manage')
  requestInformation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CaseNoteDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.cases.requestInformation(id, body, user);
  }

  @Post(':id/observations')
  addObservation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CaseNoteDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.cases.addObservation(id, body, user);
  }

  @Post(':id/close')
  @RequirePermissions('cases:manage')
  close(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.cases.close(id, user);
  }
}