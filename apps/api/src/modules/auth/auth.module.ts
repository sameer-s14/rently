import { Body, Controller, Get, HttpCode, Module, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { CurrentUser, Public } from '../../common/auth';
import { demoRoles, isProduction } from '../../common/env';
import type { UserDocument } from '../../database/schemas';
import { privateUser } from '../users/user.view';
import { DemoLoginDto, EmailDto, GoogleDto, LoginDto, RegisterDto, ResetPasswordDto, TokenDto } from './auth.dto';
import { AuthService, REFRESH_TTL_MS } from './auth.service';

const COOKIE = 'rently_refresh';
const Strict = () => Throttle({ default: { limit: 10, ttl: 60_000 } });

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService, private config: ConfigService) {}

  /** Which sign-in methods this server offers. */
  @Public() @Get('config')
  options() { return { demo: demoRoles(this.config), google: !!this.config.get('GOOGLE_CLIENT_ID') }; }

  @Public() @Strict() @Post('register')
  async register(@Body() dto: RegisterDto, @Res({ passthrough: true }) res: Response) { return this.reply(res, await this.auth.register(dto)); }

  @Public() @Strict() @Post('login') @HttpCode(200)
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) { return this.reply(res, await this.auth.login(dto)); }

  /** One-click guest accounts. Set DEMO_MODE=false to remove them. Production never offers the admin one. */
  @Public() @Throttle({ default: { limit: 30, ttl: 60_000 } }) @Post('demo') @HttpCode(200)
  async demo(@Body() dto: DemoLoginDto, @Res({ passthrough: true }) res: Response) { return this.reply(res, await this.auth.demo(dto.role)); }

  @Public() @Strict() @Post('google') @HttpCode(200)
  async google(@Body() dto: GoogleDto, @Res({ passthrough: true }) res: Response) { return this.reply(res, await this.auth.google(dto.credential)); }

  /** Swaps the refresh cookie for a new access token. */
  @Public() @Throttle({ default: { limit: 300, ttl: 60_000 } }) @Post('refresh') @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) { return this.reply(res, await this.auth.refresh(req.cookies?.[COOKIE])); }

  @Public() @Post('logout') @HttpCode(200)
  logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    res.clearCookie(COOKIE, this.cookie());
    return this.auth.logout(req.cookies?.[COOKIE]);
  }

  @Public() @Strict() @Post('forgot-password') @HttpCode(200)
  forgot(@Body() dto: EmailDto) { return this.auth.forgotPassword(dto.email); }

  @Public() @Strict() @Post('reset-password') @HttpCode(200)
  reset(@Body() dto: ResetPasswordDto) { return this.auth.resetPassword(dto.token, dto.password); }

  @Public() @Strict() @Post('verify-email') @HttpCode(200)
  verify(@Body() dto: TokenDto) { return this.auth.verifyEmail(dto.token); }

  @ApiBearerAuth() @Strict() @Post('resend-verification') @HttpCode(200)
  async resend(@CurrentUser() user: UserDocument) { return { demoLink: await this.auth.sendVerification(user) }; }

  @ApiBearerAuth() @Get('me')
  me(@CurrentUser() user: UserDocument) { return privateUser(user); }

  private cookie() { return { httpOnly: true, secure: isProduction(this.config), sameSite: 'lax' as const, path: '/api/auth' }; }
  private reply<T extends { refreshToken: string }>(res: Response, session: T) {
    const { refreshToken, ...body } = session;
    res.cookie(COOKIE, refreshToken, { ...this.cookie(), maxAge: REFRESH_TTL_MS });
    return body;
  }
}

@Module({ controllers: [AuthController], providers: [AuthService] })
export class AuthModule {}
