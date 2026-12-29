import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Global, Module, Param, Post, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { MediaCategory } from '@rently/shared';
import type { Response } from 'express';
import { CurrentUser, Public } from '../../common/auth';
import { IdPipe } from '../../common/http';
import type { UserDocument } from '../../database/schemas';
import { MAX_UPLOAD_BYTES, MediaService } from './media.service';
import { StorageService } from './storage';

const MIME: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', pdf: 'application/pdf' };

@ApiTags('Media')
@Controller('media')
export class MediaController {
  constructor(private media: MediaService) {}

  /** Upload one file. Attach the returned id to a listing, report, dispute or KYC form. */
  @Post() @ApiBearerAuth() @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', required: ['file', 'category'], properties: { file: { type: 'string', format: 'binary' }, category: { type: 'string', enum: Object.values(MediaCategory) } } } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
  upload(@CurrentUser() user: UserDocument, @UploadedFile() file: Express.Multer.File, @Body('category') category: MediaCategory) {
    if (!file) throw new BadRequestException('Choose a file to upload');
    if (!Object.values(MediaCategory).includes(category) || category === MediaCategory.AGREEMENT) throw new BadRequestException('Unknown upload category');
    return this.media.store(user, category, file);
  }

  /** Delete your own upload while it is not part of any record. */
  @Delete(':id') @ApiBearerAuth()
  remove(@CurrentUser() user: UserDocument, @Param('id', IdPipe) id: string) { return this.media.remove(id, user); }

  /** Serves locally stored files. Private ones need the signed link handed out with the record. */
  @Public() @Get('file/:id')
  async file(@Param('id', IdPipe) id: string, @Query('exp') exp: string, @Query('sig') sig: string, @Res() res: Response) {
    const m = await this.media.get(id);
    if (m.provider !== 'local') throw new BadRequestException('Not a local file');
    const isPrivate = m.access === 'PRIVATE';
    if (isPrivate && !this.media.storage.verify(id, exp, sig)) throw new ForbiddenException('This link has expired');
    res.setHeader('Content-Type', MIME[m.format] ?? 'application/octet-stream');
    res.setHeader('Cache-Control', isPrivate ? 'private, no-store' : 'public, max-age=31536000, immutable');
    res.sendFile(this.media.storage.localPath(m), { dotfiles: 'allow', cacheControl: false });
  }
}

@Global()
@Module({ controllers: [MediaController], providers: [MediaService, StorageService], exports: [MediaService] })
export class MediaModule {}
