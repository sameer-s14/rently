import { CanActivate, createParamDecorator, ExecutionContext, ForbiddenException, Injectable, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Role } from '@rently/shared';
import { Model } from 'mongoose';
import { User, UserDocument } from '../database/schemas';

const PUBLIC = 'public';
const ROLES = 'roles';

/** Opens a route to guests. A valid token is still read when one is sent. */
export const Public = () => SetMetadata(PUBLIC, true);
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): UserDocument => ctx.switchToHttp().getRequest().user);

/**
 * Runs on every route. The user is loaded per request so that suspensions and
 * role changes apply immediately rather than when the token expires.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private reflector: Reflector, private jwt: JwtService, private config: ConfigService,
    @InjectModel(User.name) private users: Model<User>,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC, targets);
    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES, targets);
    const req = ctx.switchToHttp().getRequest();
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');

    if (scheme === 'Bearer' && token) {
      try {
        const payload = await this.jwt.verifyAsync(token, { secret: this.config.get('JWT_ACCESS_SECRET') });
        const user = await this.users.findOne({ _id: payload.sub, deletedAt: null });
        if (user && !user.suspended) req.user = user;
      } catch { /* treated as signed out */ }
    }
    if (isPublic) return true;
    if (!req.user) throw new UnauthorizedException('Please sign in to continue');
    if (roles?.length && !roles.some((r) => req.user.roles.includes(r))) throw new ForbiddenException('You do not have access to this');
    return true;
  }
}

export const isAdmin = (u?: { roles: Role[] }) => !!u?.roles.includes(Role.ADMIN);
export const sameId = (a: any, b: any) => !!a && !!b && String(a._id ?? a) === String(b._id ?? b);
