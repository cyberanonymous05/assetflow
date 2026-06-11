import { Module } from '@nestjs/common';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';
import { ExcelService } from './excel.service';
import { ReportSchedulerService } from './report-scheduler.service';
import { AssetsModule } from '../assets/assets.module';

@Module({
  imports: [AssetsModule],
  controllers: [ReportsController],
  providers: [ReportsService, ExcelService, ReportSchedulerService],
  exports: [ReportsService, ExcelService],
})
export class ReportsModule {}
