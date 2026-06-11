import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  approvalDecisionSchema,
  disposalRequestSchema,
  movementRequestSchema,
} from '@smart-assets/shared';
import { ApprovalsService } from './approvals.service';
import { AuthUser, CurrentUser, RequireMenu } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';

@ApiTags('workflow')
@ApiBearerAuth()
@Controller()
export class ApprovalsController {
  constructor(private readonly approvals: ApprovalsService) {}

  @Post('movements')
  @RequireMenu('assets.movement', 'edit')
  submitMovement(
    @Body(new ZodPipe(movementRequestSchema)) body: any,
    @CurrentUser() user: AuthUser,
  ) {
    return this.approvals.submitMovement(body, user);
  }

  @Post('disposals')
  @RequireMenu('assets.disposal', 'edit')
  submitDisposal(
    @Body(new ZodPipe(disposalRequestSchema)) body: any,
    @CurrentUser() user: AuthUser,
  ) {
    return this.approvals.submitDisposal(body, user);
  }

  @Get('approvals/pending')
  @RequireMenu('approvals', 'view')
  pending(@Query('type') type: 'MOVEMENT' | 'DISPOSAL', @CurrentUser() user: AuthUser) {
    return this.approvals.pending(type === 'DISPOSAL' ? 'DISPOSAL' : 'MOVEMENT', user);
  }

  @Post('approvals/decide')
  @RequireMenu('approvals', 'approve')
  decide(@Body(new ZodPipe(approvalDecisionSchema)) body: any, @CurrentUser() user: AuthUser) {
    return this.approvals.decide(body, user);
  }

  @Get('approvals/history')
  @RequireMenu('approvals', 'view')
  history(@Query('type') type: 'MOVEMENT' | 'DISPOSAL', @Query('status') status?: string) {
    return this.approvals.history(type === 'DISPOSAL' ? 'DISPOSAL' : 'MOVEMENT', status);
  }
}
