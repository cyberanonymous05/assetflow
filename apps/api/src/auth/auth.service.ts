import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ChangePasswordInput, LoginInput, SignupInput } from '@smart-assets/shared';
import * as argon2 from 'argon2';
import { authenticator } from 'otplib';
import { createHash, randomBytes } from 'crypto';
import * as QRCode from 'qrcode';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/decorators';

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
  ) {}

  private refreshTtlMs() {
    return Number(process.env.JWT_REFRESH_TTL ?? 2592000) * 1000;
  }

  async login(input: LoginInput) {
    const user = await this.prisma.user.findFirst({ 
      where: { 
        OR: [
          { userId: input.userId },
          { email: input.userId }
        ]
      } 
    });
    console.log('[DEBUG] Login attempt:', { input, foundUser: !!user, isActive: user?.isActive });
    if (!user || !user.isActive) return { error: 'Invalid credentials user', debug: { input, foundUser: !!user, isActive: user?.isActive } };
    const ok = await argon2.verify(user.passwordHash, input.password).catch((e) => {
      console.error('[DEBUG] Argon2 verify error:', e);
      return false;
    });
    console.log('[DEBUG] Argon2 match:', ok);
    if (!ok) return { error: 'Invalid credentials pw', debug: { input, foundUser: !!user, isActive: user?.isActive, ok } };

    if (user.twoFactorEnabled) {
      if (!input.totp) return { requiresTotp: true };
      const valid = authenticator.verify({ token: input.totp, secret: user.twoFactorSecret! });
      if (!valid) throw new UnauthorizedException('Invalid 2FA code');
    }

    this.audit.log({
      entityType: 'Auth',
      entityId: user.userId,
      action: 'LOGIN',
      user: { userId: user.userId, fullName: user.fullName },
    });
    return this.issueTokens(user.id);
  }

  async signup(input: SignupInput) {
    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [{ userId: input.userId }, { email: input.email }],
      },
    });
    if (existing) {
      throw new BadRequestException('User with that ID or email already exists');
    }

    // Assign to a default group or create one
    let defaultGroup = await this.prisma.userGroup.findFirst({
      where: { name: 'Default Group' },
    });
    if (!defaultGroup) {
      defaultGroup = await this.prisma.userGroup.create({
        data: { name: 'Default Group', description: 'Auto-created default group' },
      });
    }

    const passwordHash = await argon2.hash(input.password);
    const user = await this.prisma.user.create({
      data: {
        userId: input.userId,
        email: input.email,
        fullName: input.fullName,
        passwordHash,
        userType: 'EMPLOYEE',
        userGroupId: defaultGroup.id,
      },
    });

    this.audit.log({
      entityType: 'Auth',
      entityId: user.userId,
      action: 'CREATE',
      user: { userId: user.userId, fullName: user.fullName },
    });
    return this.issueTokens(user.id);
  }

  private async issueTokens(userDbId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userDbId } });
    const payload = this.toAuthUser(user);
    const accessToken = await this.jwt.signAsync(payload);

    const refreshToken = randomBytes(48).toString('base64url');
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: sha256(refreshToken),
        expiresAt: new Date(Date.now() + this.refreshTtlMs()),
      },
    });
    return { accessToken, refreshToken, user: payload };
  }

  async refresh(refreshToken: string) {
    const row = await this.prisma.refreshToken.findFirst({
      where: { tokenHash: sha256(refreshToken), revokedAt: null, expiresAt: { gt: new Date() } },
    });
    if (!row) throw new UnauthorizedException('Invalid refresh token');
    // rotate: revoke the old token, issue a new pair
    await this.prisma.refreshToken.update({
      where: { id: row.id },
      data: { revokedAt: new Date() },
    });
    return this.issueTokens(row.userId);
  }

  async logout(refreshToken: string | undefined) {
    if (!refreshToken) return { ok: true };
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: sha256(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  }

  async me(authUser: AuthUser) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: authUser.id },
      include: { userGroup: { include: { permissions: true } }, department: true, custodian: true },
    });
    const { passwordHash, twoFactorSecret, ...safe } = user;
    return safe;
  }

  async changePassword(authUser: AuthUser, input: ChangePasswordInput) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: authUser.id } });
    const ok = await argon2.verify(user.passwordHash, input.currentPassword).catch(() => false);
    if (!ok) throw new BadRequestException('Current password is incorrect');
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await argon2.hash(input.newPassword) },
    });
    // revoke all refresh tokens after a password change
    await this.prisma.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    this.audit.log({ entityType: 'User', entityId: user.userId, action: 'UPDATE', user: authUser, after: { passwordChanged: true } });
    return { ok: true };
  }

  // ── 2FA ──
  async setupTotp(authUser: AuthUser) {
    const secret = authenticator.generateSecret();
    await this.prisma.user.update({
      where: { id: authUser.id },
      data: { twoFactorSecret: secret, twoFactorEnabled: false },
    });
    const otpauth = authenticator.keyuri(authUser.userId, 'Smart Assets', secret);
    const qrDataUrl = await QRCode.toDataURL(otpauth);
    return { secret, qrDataUrl };
  }

  async enableTotp(authUser: AuthUser, token: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: authUser.id } });
    if (!user.twoFactorSecret) throw new BadRequestException('Run setup first');
    if (!authenticator.verify({ token, secret: user.twoFactorSecret }))
      throw new BadRequestException('Invalid code');
    await this.prisma.user.update({ where: { id: user.id }, data: { twoFactorEnabled: true } });
    return { ok: true };
  }

  async disableTotp(authUser: AuthUser, password: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: authUser.id } });
    const ok = await argon2.verify(user.passwordHash, password).catch(() => false);
    if (!ok) throw new BadRequestException('Password is incorrect');
    await this.prisma.user.update({
      where: { id: user.id },
      data: { twoFactorEnabled: false, twoFactorSecret: null },
    });
    return { ok: true };
  }

  toAuthUser(user: {
    id: string;
    userId: string;
    fullName: string;
    email: string;
    userType: string;
    role: string;
    approveLevel: number;
    userGroupId: string;
    canModify: boolean;
    canDelete: boolean;
  }): AuthUser {
    return {
      id: user.id,
      userId: user.userId,
      fullName: user.fullName,
      email: user.email,
      userType: user.userType,
      role: user.role,
      approveLevel: user.approveLevel,
      userGroupId: user.userGroupId,
      canModify: user.canModify,
      canDelete: user.canDelete,
    };
  }
}
