import { BadRequestException, Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { StorageService } from './storage.service';

const ALLOWED_PREFIXES = ['assets/images', 'assets/documents', 'users/photos', 'custodians/photos'];
const ALLOWED_CONTENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/csv',
];

@ApiTags('storage')
@ApiBearerAuth()
@Controller('storage')
export class StorageController {
  constructor(private readonly storage: StorageService) {}

  @Post('presign-put')
  presignPut(@Body() body: { prefix: string; fileName: string; contentType: string }) {
    if (!ALLOWED_PREFIXES.includes(body.prefix))
      throw new BadRequestException('Unknown upload prefix');
    if (!ALLOWED_CONTENT_TYPES.includes(body.contentType))
      throw new BadRequestException('Unsupported content type');
    return this.storage.presignPut(body.prefix, String(body.fileName ?? 'file'), body.contentType);
  }

  @Get('url')
  async url(@Query('key') key: string) {
    if (!key || !ALLOWED_PREFIXES.some((p) => key.startsWith(`${p}/`)))
      throw new BadRequestException('Unknown storage key');
    return { url: await this.storage.presignGet(key) };
  }
}
