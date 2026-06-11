import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IMPORT_TARGET_FIELDS, importMappingSchema } from '@smart-assets/shared';
import { ImportsService } from './imports.service';
import { AuthUser, CurrentUser, RequireMenu } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';

@ApiTags('import')
@ApiBearerAuth()
@Controller('imports')
export class ImportsController {
  constructor(private readonly imports: ImportsService) {}

  @Get('target-fields')
  targetFields() {
    return IMPORT_TARGET_FIELDS;
  }

  @Post('upload')
  @RequireMenu('assets.import', 'edit')
  @UseInterceptors(FileInterceptor('file'))
  upload(@UploadedFile() file: Express.Multer.File) {
    return this.imports.storeUpload(file);
  }

  @Get(':uploadId/sheets')
  @RequireMenu('assets.import', 'view')
  sheets(@Param('uploadId') uploadId: string) {
    return this.imports.sheets(uploadId);
  }

  @Get(':uploadId/columns')
  @RequireMenu('assets.import', 'view')
  columns(
    @Param('uploadId') uploadId: string,
    @Query('sheet') sheet: string,
    @Query('headerRow') headerRow?: string,
  ) {
    return this.imports.columns(uploadId, sheet, headerRow ? Number(headerRow) : 1);
  }

  @Post('preview')
  @RequireMenu('assets.import', 'view')
  preview(@Body(new ZodPipe(importMappingSchema)) body: any) {
    return this.imports.preview(body);
  }

  @Post('commit')
  @RequireMenu('assets.import', 'edit')
  commit(@Body(new ZodPipe(importMappingSchema)) body: any, @CurrentUser() user: AuthUser) {
    return this.imports.commit(body, user);
  }
}
