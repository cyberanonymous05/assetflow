import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiParam, ApiTags } from '@nestjs/swagger';
import {
  FLAT_MASTER_ENTITIES,
  FlatMasterEntity,
  flatMasterSchemas,
  listQuerySchema,
} from '@smart-assets/shared';
import { MASTER_CONFIGS } from './masters.config';
import { MastersService } from './masters.service';
import { AuthUser, CurrentUser } from '../common/decorators';
import { PermissionsService } from '../auth/permissions.service';
import { AuditService } from '../audit/audit.service';

@ApiTags('masters')
@ApiBearerAuth()
@Controller('masters/:entity')
export class MastersController {
  constructor(
    private readonly masters: MastersService,
    private readonly perms: PermissionsService,
    private readonly audit: AuditService,
  ) {}

  private cfg(entity: string) {
    if (!FLAT_MASTER_ENTITIES.includes(entity as FlatMasterEntity))
      throw new BadRequestException(`Unknown master entity: ${entity}`);
    return MASTER_CONFIGS[entity as FlatMasterEntity];
  }

  private async assertMenu(user: AuthUser, entity: string, mode: 'view' | 'edit') {
    if (user.userType === 'ADMIN') return;
    const cfg = this.cfg(entity);
    const ok = await this.perms.hasMenu(user.userGroupId, cfg.menuKey, mode);
    if (!ok) throw new ForbiddenException(`Missing ${mode} permission for ${cfg.menuKey}`);
  }

  @Get()
  @ApiParam({ name: 'entity', enum: FLAT_MASTER_ENTITIES })
  async list(
    @Param('entity') entity: string,
    @Query() raw: Record<string, unknown>,
    @CurrentUser() user: AuthUser,
  ) {
    await this.assertMenu(user, entity, 'view');
    return this.masters.list(this.cfg(entity), listQuerySchema.parse(raw));
  }

  @Get('options')
  async options(@Param('entity') entity: string) {
    return this.masters.options(this.cfg(entity));
  }

  @Get(':id')
  async get(
    @Param('entity') entity: string,
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.assertMenu(user, entity, 'view');
    return this.masters.get(this.cfg(entity), id);
  }

  @Get(':id/history')
  async history(
    @Param('entity') entity: string,
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.assertMenu(user, entity, 'view');
    return this.audit.historyFor(this.cfg(entity).entityType, id);
  }

  @Post()
  async create(
    @Param('entity') entity: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthUser,
  ) {
    await this.assertMenu(user, entity, 'edit');
    const schema = flatMasterSchemas[entity as FlatMasterEntity];
    const parsed = schema.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException({
        message: 'Validation failed',
        errors: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      });
    return this.masters.create(this.cfg(entity), parsed.data, user);
  }

  @Put(':id')
  async update(
    @Param('entity') entity: string,
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthUser,
  ) {
    await this.assertMenu(user, entity, 'edit');
    const schema = flatMasterSchemas[entity as FlatMasterEntity];
    const parsed = schema.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException({
        message: 'Validation failed',
        errors: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      });
    return this.masters.update(this.cfg(entity), id, parsed.data as Record<string, unknown>, user);
  }

  @Delete(':id')
  async deactivate(
    @Param('entity') entity: string,
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.assertMenu(user, entity, 'edit');
    if (!user.canDelete && user.userType !== 'ADMIN')
      throw new ForbiddenException('Your account cannot delete records');
    return this.masters.deactivate(this.cfg(entity), id, user);
  }
}
