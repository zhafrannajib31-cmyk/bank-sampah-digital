import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  Get,
  Query,
  Res,
  Logger,
  HttpException,
  UseGuards,
  Patch,
  ConflictException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshDto } from './dto/refresh.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { CurrentUser } from './guards/current-user.decorator';
import { Public } from '../../common/public.decorator';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Registrasi nasabah baru (hanya role nasabah)' })
  @ApiResponse({ status: 201, description: 'Akun dibuat, token dikembalikan' })
  @ApiResponse({ status: 409, description: 'Email/telepon sudah terdaftar' })
  @ApiResponse({ status: 400, description: 'Validasi gagal' })
  async register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Post('login')
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login nasabah/petugas/admin' })
  @ApiResponse({ status: 200, description: 'Login berhasil, token dikembalikan' })
  @ApiResponse({ status: 401, description: 'Kredensial salah atau akun tidak aktif' })
  @ApiResponse({ status: 400, description: 'Validasi gagal' })
  async login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @Get('google')
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Mulai login dengan Google (redirect ke halaman izin Google)' })
  @ApiResponse({ status: 302, description: 'Redirect ke Google' })
  @ApiResponse({ status: 503, description: 'Kredensial Google belum dikonfigurasi' })
  async google(@Query('next') next: string | undefined, @Res() res: Response) {
    const frontend = this.frontendUrl();
    try {
      res.redirect(await this.auth.googleAuthUrl(next));
    } catch (error) {
      res.redirect(`${frontend}/login?google_error=${encodeURIComponent(this.errorMessage(error))}`);
    }
  }

  @Get('google/callback')
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Callback OAuth Google: verifikasi akun lalu redirect ke FE dengan sesi' })
  @ApiResponse({ status: 302, description: 'Redirect ke halaman callback FE atau login dengan pesan error' })
  async googleCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res() res: Response,
  ) {
    const frontend = this.frontendUrl();
    if (error || !code || !state) {
      res.redirect(`${frontend}/login?google_error=${encodeURIComponent('Login Google dibatalkan.')}`);
      return;
    }
    try {
      const { user, accessToken, refreshToken, next } = await this.auth.googleCallback(code, state);
      const payload = new URLSearchParams({
        accessToken,
        refreshToken,
        user: JSON.stringify(user),
        next: next ?? '',
      });
      res.redirect(`${frontend}/auth/google/callback#${payload.toString()}`);
    } catch (err) {
      const message = this.errorMessage(err);
      this.logger.warn(`Login Google gagal: ${message}`);
      res.redirect(`${frontend}/login?google_error=${encodeURIComponent(message)}`);
    }
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Logout (mencabut refresh token)' })
  @ApiResponse({ status: 200, description: 'Logout berhasil' })
  @ApiResponse({ status: 401, description: 'Belum login' })
  async logout(@CurrentUser('sub') userId: string, @Body('refreshToken') refreshToken?: string) {
    return this.auth.logout(userId, refreshToken);
  }

  @Post('refresh')
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Memperbarui access token dengan refresh token' })
  @ApiResponse({ status: 200, description: 'Token baru diterbitkan' })
  @ApiResponse({ status: 401, description: 'Refresh token tidak valid/kedaluwarsa' })
  @ApiResponse({ status: 400, description: 'Validasi gagal' })
  async refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @Post('forgot-password')
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Minta reset kata sandi (respons tidak membocorkan status akun)' })
  @ApiResponse({ status: 200, description: 'Respons generik selalu dikembalikan' })
  @ApiResponse({ status: 400, description: 'Validasi gagal' })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.auth.forgotPassword(dto.email);
  }

  @Post('reset-password')
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset kata sandi pakai token dari forgot-password (sekali pakai, kadaluarsa)' })
  @ApiResponse({ status: 200, description: 'Kata sandi berhasil direset' })
  @ApiResponse({ status: 400, description: 'Validasi gagal' })
  @ApiResponse({ status: 401, description: 'Token reset tidak valid/kedaluwarsa' })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto.token, dto.password);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Profil pengguna yang sedang login' })
  @ApiResponse({ status: 200, description: 'Data pengguna' })
  @ApiResponse({ status: 401, description: 'Belum login' })
  async me(@CurrentUser() identity: { sub: string }) {
    return this.auth.getProfile(identity.sub);
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Perbarui profil nasabah (nama, email, nomor telepon)' })
  @ApiResponse({ status: 200, description: 'Profil diperbarui' })
  @ApiResponse({ status: 400, description: 'Validasi gagal' })
  @ApiResponse({ status: 409, description: 'Email atau nomor telepon sudah terdaftar' })
  @ApiResponse({ status: 401, description: 'Belum login' })
  async updateProfile(@CurrentUser() identity: { sub: string }, @Body() dto: UpdateProfileDto) {
    return this.auth.updateProfile(identity.sub, dto);
  }

  /** Origin FE tujuan redirect setelah OAuth; hanya dari env, bukan dari parameter request. */
  private frontendUrl(): string {
    const configured = process.env['FRONTEND_URL'] ?? process.env['CORS_ORIGINS']?.split(',')[0];
    return (configured ?? 'http://localhost:3000').trim().replace(/\/+$/, '');
  }

  private errorMessage(err: unknown): string {
    if (err instanceof HttpException) {
      const response = err.getResponse();
      const message =
        typeof response === 'string' ? response : (response as { message?: unknown }).message;
      if (typeof message === 'string') return message;
    }
    return 'Login Google gagal. Silakan coba lagi.';
  }
}