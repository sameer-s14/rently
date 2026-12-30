import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Role } from '@rently/shared';
import { compare, hash, hashSync } from 'bcryptjs';
import { createHmac, randomBytes, randomUUID } from 'crypto';
import { OAuth2Client } from 'google-auth-library';
import { Model } from 'mongoose';
import { isAdmin } from '../../common/auth';
import { demoRoleOf, demoRoles, isDemo, isProduction } from '../../common/env';
import { AuthToken, User, UserDocument } from '../../database/schemas';
import { privateUser } from '../users/user.view';
import type { LoginDto, RegisterDto } from './auth.dto';

const HOUR = 3_600_000;
export const REFRESH_TTL_MS = 30 * 24 * HOUR;
/** Two tabs may refresh at the same moment. Within this window that is not treated as theft. */
const REUSE_GRACE_MS = 30_000;
const DUMMY_HASH = hashSync(randomUUID(), 10);

@Injectable()
export class AuthService {
  private log = new Logger('Auth');
  constructor(
    @InjectModel(User.name) private users: Model<User>, @InjectModel(AuthToken.name) private tokens: Model<AuthToken>,
    private jwt: JwtService, private config: ConfigService,
  ) {}

  async register(dto: RegisterDto) {
    if (await this.users.exists({ email: dto.email })) throw new ConflictException('An account with this email already exists. Try signing in.');
    const user = await this.users.create({ name: dto.name, email: dto.email, passwordHash: await hash(dto.password, 10), roles: [Role.RENTER] });
    const demoLink = await this.sendVerification(user);
    return { ...(await this.startSession(user)), demoLink };
  }

  async login(dto: LoginDto) {
    const user = await this.users.findOne({ email: dto.email, deletedAt: null }).select('+passwordHash');
    // Compare against something either way, so timing does not reveal which emails exist.
    const ok = await compare(dto.password, user?.passwordHash ?? DUMMY_HASH);
    // The sample admin password is published, so it must not open an administrator account online.
    const published = isProduction(this.config) && dto.password === 'Admin@123' && demoRoleOf(dto.email) === 'admin';
    if (!user || !user.passwordHash || !ok || published) throw new UnauthorizedException('Email or password is incorrect');
    return this.startSession(user);
  }

  async demo(role: string) {
    if (!demoRoles(this.config).includes(role)) throw new ForbiddenException('Demo sign-in is turned off');
    const user = await this.users.findOne({ email: `${role}.demo@rentmarket.test` });
    if (!user) throw new ServiceUnavailableException('The demo accounts have not been loaded into this database yet');
    return this.startSession(user);
  }

  async google(credential: string) {
    const audience = this.config.get<string>('GOOGLE_CLIENT_ID');
    if (!audience) throw new ServiceUnavailableException('Google sign-in is not configured on this server');
    let p;
    try {
      p = (await new OAuth2Client(audience).verifyIdToken({ idToken: credential, audience })).getPayload();
    } catch { /* handled below */ }
    if (!p?.sub || !p.email || !p.email_verified) throw new UnauthorizedException('Google could not confirm this account');
    let user = await this.users.findOne({ googleId: p.sub });
    if (!user) {
      const email = p.email.toLowerCase();
      user = await this.users.findOne({ email }).select('+passwordHash');
      if (user) {
        // Whoever set a password on an unverified email may not own it. Google just proved who does.
        if (!user.emailVerified) {
          user.passwordHash = undefined;
          await this.tokens.deleteMany({ user: user._id });
        }
        user.googleId = p.sub;
        user.emailVerified = true;
        user.avatarUrl ||= p.picture;
        await user.save();
      } else {
        user = await this.users.create({ email, name: p.name ?? email.split('@')[0], googleId: p.sub, emailVerified: true, avatarUrl: p.picture });
      }
    }
    return this.startSession(user);
  }

  async refresh(raw?: string) {
    if (!raw) throw new UnauthorizedException('Your session has ended');
    const token = await this.tokens.findOne({ hash: this.hashOf(raw), kind: 'REFRESH', expiresAt: { $gt: new Date() } });
    if (!token) throw new UnauthorizedException('Your session has ended');
    if (token.usedAt && Date.now() - token.usedAt.getTime() > REUSE_GRACE_MS) {
      await this.tokens.deleteMany({ family: token.family });
      throw new UnauthorizedException('Your session has ended');
    }
    const user = await this.users.findOne({ _id: token.user, deletedAt: null });
    if (!user) throw new UnauthorizedException('Your session has ended');
    await this.tokens.updateOne({ _id: token._id, usedAt: null }, { usedAt: new Date() });
    return this.startSession(user, token.family);
  }

  async logout(raw?: string) {
    const token = raw && (await this.tokens.findOne({ hash: this.hashOf(raw) }));
    if (token) await this.tokens.deleteMany({ family: token.family });
    return { ok: true };
  }

  async sendVerification(user: UserDocument) {
    if (user.emailVerified) return undefined;
    const raw = await this.issue(user, 'VERIFY_EMAIL', 48 * HOUR);
    return this.deliver(user, 'Verify your Rently email', `/verify-email?token=${raw}`);
  }

  async verifyEmail(raw: string) {
    const token = await this.consume(raw, 'VERIFY_EMAIL');
    await this.users.updateOne({ _id: token.user }, { emailVerified: true });
    return { ok: true };
  }

  async forgotPassword(email: string) {
    const user = await this.users.findOne({ email, deletedAt: null });
    let demoLink: string | undefined;
    if (user) {
      const link = await this.deliver(user, 'Reset your Rently password', `/reset-password?token=${await this.issue(user, 'RESET_PASSWORD', HOUR)}`);
      if (!isAdmin(user)) demoLink = link;
    }
    return { message: 'If that email has an account, a reset link is on its way.', demoLink };
  }

  async resetPassword(raw: string, password: string) {
    const token = await this.consume(raw, 'RESET_PASSWORD');
    await this.users.updateOne({ _id: token.user }, { passwordHash: await hash(password, 10), emailVerified: true });
    await this.tokens.deleteMany({ user: token.user });
    return { ok: true };
  }

  private async startSession(user: UserDocument, family: string = randomUUID()) {
    const guest = demoRoleOf(user.email);
    // Their passwords are published, so switching guests off has to close password sign-in and open sessions too.
    if (guest && guest !== 'admin' && !demoRoles(this.config).includes(guest)) throw new ForbiddenException('Demo sign-in is turned off');
    if (user.suspended) throw new ForbiddenException('This account is suspended. Contact support for help.');
    const accessToken = await this.jwt.signAsync({ sub: String(user._id) }, { secret: this.config.get('JWT_ACCESS_SECRET'), expiresIn: '15m' });
    return { accessToken, refreshToken: await this.issue(user, 'REFRESH', REFRESH_TTL_MS, family), user: privateUser(user) };
  }

  private async issue(user: UserDocument, kind: string, ttl: number, family?: string) {
    const raw = randomBytes(32).toString('base64url');
    await this.tokens.create({ user: user._id, kind, hash: this.hashOf(raw), family, expiresAt: new Date(Date.now() + ttl) });
    return raw;
  }

  private async consume(raw: string, kind: string) {
    const token = await this.tokens.findOneAndDelete({ hash: this.hashOf(raw), kind, expiresAt: { $gt: new Date() } });
    if (!token) throw new BadRequestException('This link is invalid or has expired. Request a new one.');
    return token;
  }

  private hashOf(raw: string) { return createHmac('sha256', this.config.get<string>('JWT_REFRESH_SECRET')!).update(String(raw)).digest('hex'); }

  /** No mail provider is connected yet. Replace this method to send real email. */
  private deliver(user: UserDocument, subject: string, path: string): string | undefined {
    if (!isDemo(this.config)) {
      this.log.warn(`Email "${subject}" was not sent: no mail provider is configured`);
      return undefined;
    }
    this.log.log(`[demo email] ${subject} -> ${user.email}: ${this.config.get('FRONTEND_URL')}${path}`);
    return path;
  }
}
