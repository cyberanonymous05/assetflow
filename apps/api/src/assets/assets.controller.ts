import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';

function assertUpload(file: Express.Multer.File | undefined, allowedTypes: string[]): asserts file {
  if (!file) throw new BadRequestException('No file provided');
  if (!allowedTypes.includes(file.mimetype))
    throw new BadRequestException(`Unsupported file type ${file.mimetype}`);
}
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  advancedFilterSchema,
  assetModifySchema,
  assetUpsertSchema,
  bulkModifySchema,
  customFieldDefSchema,
  listQuerySchema,
} from '@smart-assets/shared';
import { AssetsService } from './assets.service';
import { AuthUser, CurrentUser, RequireMenu } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { AuditService } from '../audit/audit.service';
import { StorageService } from '../storage/storage.service';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('assets')
@ApiBearerAuth()
@Controller('assets')
export class AssetsController {
  constructor(
    private readonly assets: AssetsService,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  @RequireMenu('assets.register', 'view')
  list(@Query() raw: Record<string, unknown>) {
    const q = listQuerySchema.parse(raw);
    const adv = advancedFilterSchema.parse(
      raw.advanced ? JSON.parse(String(raw.advanced)) : {},
    );
    return this.assets.list(q, adv);
  }

  @Get('custom-fields')
  customFields() {
    return this.prisma.customFieldDef.findMany({ where: { isActive: true } });
  }

  @Post('custom-fields')
  @RequireMenu('assets.register', 'edit')
  createCustomField(@Body(new ZodPipe(customFieldDefSchema)) body: any) {
    return this.prisma.customFieldDef.create({
      data: { ...body, options: body.options ? JSON.stringify(body.options) : null },
    });
  }

  @Get('by-barcode/:barcode')
  byBarcode(@Param('barcode') barcode: string) {
    return this.assets.findByBarcode(barcode);
  }

  @Post('labels')
  @RequireMenu('assets.labels', 'view')
  labels(@Body() body: { assetIds: string[] }) {
    return this.assets.labelData(body.assetIds ?? []);
  }

  @Get(':id')
  @RequireMenu('assets.register', 'view')
  get(@Param('id') id: string) {
    return this.assets.get(id);
  }

  @Get(':id/history')
  @RequireMenu('assets.register', 'view')
  history(@Param('id') id: string) {
    return this.audit.historyFor('Asset', id);
  }

  @Get(':id/depreciation')
  @RequireMenu('assets.register', 'view')
  depreciation(@Param('id') id: string) {
    return this.assets.depreciation(id);
  }

  @Post()
  @RequireMenu('assets.register', 'edit')
  create(@Body(new ZodPipe(assetUpsertSchema)) body: any, @CurrentUser() user: AuthUser) {
    return this.assets.create(body, user);
  }

  @Put('bulk')
  @RequireMenu('assets.modify', 'edit')
  bulkModify(@Body(new ZodPipe(bulkModifySchema)) body: any, @CurrentUser() user: AuthUser) {
    return this.assets.bulkModify(body, user);
  }

  @Put(':id')
  @RequireMenu('assets.modify', 'edit')
  modify(
    @Param('id') id: string,
    @Body(new ZodPipe(assetModifySchema)) body: any,
    @CurrentUser() user: AuthUser,
  ) {
    return this.assets.modify(id, body, user);
  }

  @Post(':id/images')
  @RequireMenu('assets.images', 'edit')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  async uploadImage(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @Query('primary') primary: string | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    assertUpload(file, ['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
    const key = await this.storage.upload('assets/images', file.originalname, file.buffer, file.mimetype);
    return this.assets.addImage(id, key, file.originalname, user, primary === 'true');
  }

  @Post(':id/documents')
  @RequireMenu('assets.register', 'edit')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 25 * 1024 * 1024 } }))
  async uploadDocument(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthUser,
  ) {
    assertUpload(file, [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'text/csv',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
    ]);
    const key = await this.storage.upload('assets/documents', file.originalname, file.buffer, file.mimetype);
    return this.assets.addDocument(id, key, file.originalname, file.mimetype, user);
  }
}
