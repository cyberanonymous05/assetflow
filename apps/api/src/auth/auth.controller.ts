import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { changePasswordSchema, loginSchema, signupSchema } from '@smart-assets/shared';
import { AuthService } from './auth.service';
import { AuthUser, CurrentUser, Public } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 10 } }) // brute-force protection
  @Post('login')
  login(@Body(new ZodPipe(loginSchema)) body: any) {
    return this.auth.login(body);
  }

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Post('signup')
  signup(@Body(new ZodPipe(signupSchema)) body: any) {
    return this.auth.signup(body);
  }

  @Public()
  @Post('refresh')
  refresh(@Body() body: { refreshToken: string }) {
    return this.auth.refresh(body.refreshToken);
  }

  @Public()
  @Post('logout')
  logout(@Body() body: { refreshToken?: string }) {
    return this.auth.logout(body.refreshToken);
  }

  @ApiBearerAuth()
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user);
  }

  @ApiBearerAuth()
  @Post('change-password')
  changePassword(
    @CurrentUser() user: AuthUser,
    @Body(new ZodPipe(changePasswordSchema)) body: any,
  ) {
    return this.auth.changePassword(user, body);
  }

  @ApiBearerAuth()
  @Post('2fa/setup')
  setup2fa(@CurrentUser() user: AuthUser) {
    return this.auth.setupTotp(user);
  }

  @ApiBearerAuth()
  @Throttle({ default: { ttl: 60_000, limit: 5 } }) // TOTP guess protection
  @Post('2fa/enable')
  enable2fa(@CurrentUser() user: AuthUser, @Body() body: { token: string }) {
    return this.auth.enableTotp(user, String(body?.token ?? ''));
  }

  @ApiBearerAuth()
  @Post('2fa/disable')
  disable2fa(@CurrentUser() user: AuthUser, @Body() body: { password: string }) {
    return this.auth.disableTotp(user, body.password);
  }
}
