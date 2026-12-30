import { Body, Controller, Get, HttpCode, Module, NotFoundException, Param, Patch, Post, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { MediaCategory, ProductStatus, Role } from '@rently/shared';
import { compare, hash } from 'bcryptjs';
import { IsMongoId, IsOptional, IsString, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { Model } from 'mongoose';
import { CurrentUser, Public } from '../../common/auth';
import { demoRoleOf } from '../../common/env';
import { IdPipe } from '../../common/http';
import { AuthToken, Product, Review, User, UserDocument } from '../../database/schemas';
import { MediaService } from '../media/media.service';
import { privateUser, PUBLIC_USER } from './user.view';

export class UpdateProfileDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) name?: string;
  @IsOptional() @ValidateIf((_, v) => v !== '') @Matches(/^\+?[0-9 ]{8,16}$/, { message: 'Enter a valid phone number' }) phone?: string;
  @IsOptional() @IsString() @MaxLength(500) bio?: string;
  @IsOptional() @IsString() @MaxLength(60) city?: string;
  /** Id of an uploaded PROFILE image */
  @IsOptional() @IsMongoId() avatar?: string;
}
export class ChangePasswordDto {
  @IsOptional() @IsString() @MaxLength(72) currentPassword?: string;
  @IsString() @MaxLength(72) @Matches(/^(?=.*[A-Za-z])(?=.*\d).{8,}$/, { message: 'Use at least 8 characters, with a letter and a number' }) newPassword: string;
}

@ApiTags('Users')
@Controller('users')
export class UsersController {
  constructor(
    @InjectModel(User.name) private users: Model<User>, @InjectModel(Product.name) private products: Model<Product>,
    @InjectModel(Review.name) private reviews: Model<Review>, @InjectModel(AuthToken.name) private tokens: Model<AuthToken>, private media: MediaService,
  ) {}

  @ApiBearerAuth() @Patch('me')
  async update(@CurrentUser() user: UserDocument, @Body() dto: UpdateProfileDto) {
    const { avatar, ...fields } = dto;
    if (avatar) {
      const [m] = await this.media.claim([avatar], user, [MediaCategory.PROFILE]);
      user.avatarUrl = this.media.storage.url(m);
    }
    user.set(fields);
    await user.save();
    return privateUser(user);
  }

  @ApiBearerAuth() @Post('me/password') @HttpCode(200)
  async password(@CurrentUser() user: UserDocument, @Body() dto: ChangePasswordDto) {
    // Visitors share these two, so one of them must not be able to lock out the rest.
    if (['renter', 'owner'].includes(demoRoleOf(user.email) ?? '')) throw new ForbiddenException('The shared demo accounts keep their password');
    const full = await this.users.findById(user._id).select('+passwordHash');
    if (full!.passwordHash && !(await compare(dto.currentPassword ?? '', full!.passwordHash))) throw new UnauthorizedException('Your current password is incorrect');
    await this.users.updateOne({ _id: user._id }, { passwordHash: await hash(dto.newPassword, 10) });
    await this.tokens.deleteMany({ user: user._id });
    return { ok: true };
  }

  /** Adds the owner role to the same account, so nobody needs two logins. */
  @ApiBearerAuth() @Post('me/become-owner') @HttpCode(200)
  async becomeOwner(@CurrentUser() user: UserDocument) {
    const u = await this.users.findByIdAndUpdate(user._id, { $addToSet: { roles: Role.OWNER } }, { new: true });
    return privateUser(u);
  }

  @Public() @Get(':id')
  async profile(@Param('id', IdPipe) id: string) {
    const user = await this.users.findOne({ _id: id, deletedAt: null, suspended: false }).select(PUBLIC_USER).lean();
    if (!user) throw new NotFoundException('This profile is not available');
    const [products, reviews] = await Promise.all([
      this.products.find({ owner: id, status: ProductStatus.APPROVED, deletedAt: null }).populate('category', 'name slug').sort({ createdAt: -1 }).limit(24).lean(),
      this.reviews.find({ subject: id, subjectRole: 'OWNER', hidden: false }).populate('author', 'name avatarUrl').populate('product', 'name').sort({ createdAt: -1 }).limit(20).lean(),
    ]);
    return { user, products, reviews };
  }
}

@Module({ controllers: [UsersController] })
export class UsersModule {}
