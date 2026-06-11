import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { scanSubmitSchema } from '@smart-assets/shared';
import { ScansService } from './scans.service';
import { AuthUser, CurrentUser, RequireMenu } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';

@ApiTags('scans')
@ApiBearerAuth()
@Controller('scans')
export class ScansController {
  constructor(private readonly scans: ScansService) {}

  @Post()
  @RequireMenu('scan', 'edit')
  submit(@Body(new ZodPipe(scanSubmitSchema)) body: any, @CurrentUser() user: AuthUser) {
    return this.scans.submit(body, user);
  }

  @Get('progress/:batchId')
  @RequireMenu('scan', 'view')
  progress(@Param('batchId') batchId: string) {
    return this.scans.progress(batchId);
  }
}
