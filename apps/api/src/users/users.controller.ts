import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  listQuerySchema,
  userGroupUpsertSchema,
  userUpsertSchema,
} from '@smart-assets/shared';
import { UsersService } from './users.service';
import { AuthUser, CurrentUser, RequireMenu } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { AuditService } from '../audit/audit.service';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @RequireMenu('masters.users', 'view')
  list(@Query() raw: Record<string, unknown>) {
    return this.users.list(listQuerySchema.parse(raw));
  }

  @Get(':id')
  @RequireMenu('masters.users', 'view')
  get(@Param('id') id: string) {
    return this.users.get(id);
  }

  @Get(':id/history')
  @RequireMenu('masters.users', 'view')
  history(@Param('id') id: string) {
    return this.audit.historyFor('User', id);
  }

  @Post()
  @RequireMenu('masters.users', 'edit')
  create(@Body(new ZodPipe(userUpsertSchema)) body: any, @CurrentUser() user: AuthUser) {
    return this.users.create(body, user);
  }

  @Put(':id')
  @RequireMenu('masters.users', 'edit')
  update(
    @Param('id') id: string,
    @Body(new ZodPipe(userUpsertSchema)) body: any,
    @CurrentUser() user: AuthUser,
  ) {
    return this.users.update(id, body, user);
  }

  @Delete(':id')
  @RequireMenu('masters.users', 'edit')
  deactivate(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.users.deactivate(id, user);
  }
}

@ApiTags('user-groups')
@ApiBearerAuth()
@Controller('user-groups')
export class UserGroupsController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @RequireMenu('masters.user-groups', 'view')
  list(@Query() raw: Record<string, unknown>) {
    return this.users.listGroups(listQuerySchema.parse(raw));
  }

  @Get('options')
  options() {
    return this.users.groupOptions();
  }

  @Get(':id')
  @RequireMenu('masters.user-groups', 'view')
  get(@Param('id') id: string) {
    return this.users.getGroup(id);
  }

  @Post()
  @RequireMenu('masters.user-groups', 'edit')
  create(@Body(new ZodPipe(userGroupUpsertSchema)) body: any, @CurrentUser() user: AuthUser) {
    return this.users.createGroup(body, user);
  }

  @Put(':id')
  @RequireMenu('masters.user-groups', 'edit')
  update(
    @Param('id') id: string,
    @Body(new ZodPipe(userGroupUpsertSchema)) body: any,
    @CurrentUser() user: AuthUser,
  ) {
    return this.users.updateGroup(id, body, user);
  }
}
