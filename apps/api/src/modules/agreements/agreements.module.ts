import { Body, Controller, Get, HttpCode, Module, Param, Post, Query, Req, Res } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@rently/shared';
import { Equals, IsString, MaxLength, MinLength } from 'class-validator';
import type { Request, Response } from 'express';
import { Model } from 'mongoose';
import { CurrentUser, Roles } from '../../common/auth';
import { IdPipe, PageQuery, paginate } from '../../common/http';
import { RentalAgreement, UserDocument } from '../../database/schemas';
import { AgreementsService } from './agreements.service';

export class SignDto {
  /** Your full name, exactly as on your account */
  @IsString() @MinLength(2) @MaxLength(80) name: string;
  @Equals(true, { message: 'Accept the terms to sign' }) accept: boolean;
}
const POP = [{ path: 'booking', select: 'reference startDate endDate status product', populate: { path: 'product', select: 'name images' } }, { path: 'owner', select: 'name' }, { path: 'renter', select: 'name' }];
const LIST = '-sections -auditTrail -ownerSignature.ip -ownerSignature.userAgent -renterSignature.ip -renterSignature.userAgent';

@ApiTags('Agreements') @ApiBearerAuth()
@Controller('agreements')
export class AgreementsController {
  constructor(private service: AgreementsService, @InjectModel(RentalAgreement.name) private model: Model<RentalAgreement>) {}
  @Get('mine') mine(@CurrentUser() u: UserDocument, @Query() q: PageQuery) { return paginate(this.model, { $or: [{ owner: u._id }, { renter: u._id }] }, q, { populate: POP, select: LIST }); }
  @Roles(Role.ADMIN) @Get() all(@Query() q: PageQuery) { return paginate(this.model, {}, q, { populate: POP, select: LIST }); }
  /** Create the agreement if it was not created automatically after payment. */
  @Post('booking/:bookingId') generate(@CurrentUser() u: UserDocument, @Param('bookingId', IdPipe) id: string) { return this.service.generate(id, u); }
  @Get(':id') get(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string) { return this.service.get(id, u); }
  /** Demo e-signature. Not a certified digital signature. */
  @Post(':id/sign') @HttpCode(200) sign(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string, @Body() dto: SignDto, @Req() req: Request) {
    return this.service.sign(id, u, dto.name, { ip: req.ip, userAgent: req.headers['user-agent'] });
  }
  @Get(':id/pdf') async pdf(@CurrentUser() u: UserDocument, @Param('id', IdPipe) id: string, @Res() res: Response) {
    const { name, buffer } = await this.service.pdf(id, u);
    res.setHeader('Content-Type', 'application/pdf').setHeader('Content-Disposition', `attachment; filename="${name}"`).setHeader('Cache-Control', 'private, no-store').send(buffer);
  }
}

@Module({ controllers: [AgreementsController], providers: [AgreementsService], exports: [AgreementsService] })
export class AgreementsModule {}
