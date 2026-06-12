import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { listQuerySchema, loanIssueSchema, loanReturnSchema } from '@smart-assets/shared';
import { LoansService } from './loans.service';
import { AuthUser, CurrentUser, RequireMenu } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';

@ApiTags('check-in-out')
@ApiBearerAuth()
@Controller('loans')
export class LoansController {
  constructor(private readonly loans: LoansService) {}

  @Get()
  @RequireMenu('assets.checkinout', 'view')
  list(@Query() raw: Record<string, unknown>) {
    return this.loans.list(listQuerySchema.parse(raw));
  }

  @Post('issue')
  @RequireMenu('assets.checkinout', 'edit')
  issue(@Body(new ZodPipe(loanIssueSchema)) body: any, @CurrentUser() user: AuthUser) {
    return this.loans.issue(body, user);
  }

  @Post('return')
  @RequireMenu('assets.checkinout', 'edit')
  return(@Body(new ZodPipe(loanReturnSchema)) body: any, @CurrentUser() user: AuthUser) {
    return this.loans.return(body, user);
  }
}
