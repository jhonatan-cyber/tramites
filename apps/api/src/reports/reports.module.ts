import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CaseFile } from '../cases/case-file.entity';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  imports: [TypeOrmModule.forFeature([CaseFile])],
  controllers: [ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}