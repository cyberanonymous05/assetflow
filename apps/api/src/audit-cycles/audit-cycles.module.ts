import { Module } from '@nestjs/common';
import { AuditCyclesController } from './audit-cycles.controller';
import { AuditCyclesService } from './audit-cycles.service';

@Module({
  controllers: [AuditCyclesController],
  providers: [AuditCyclesService],
})
export class AuditCyclesModule {}
