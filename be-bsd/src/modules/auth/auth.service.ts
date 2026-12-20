import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../../common/prisma.service';
import type { UserRole, UserStatus } from '../../../generated/prisma/client';

const ACCESS_TTL = '15m';
const REFRESH_TTL_DAYS = 7;
const REFRESH_TTL_SECONDS = REFRESH_TTL_DAYS * 24 * 60 * 60;
const RESET_TTL_SECONDS = 30 * 60;
const SCRYPT_KEYLEN = 64;

function hashPassword(password: string, salt: string): string {
  return `scrypt$${salt}$${scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex')}`;
}

function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const stored = Buffer.from(keyHex, 'hex');
  if (stored.length !== SCRYPT_KEYLEN) return false;
  const computed = scryptSync(password, salt, SCRYPT_KEYLEN);
  return timingSafeEqual(computed, stored);
}

function generateSalt(): string {
  return randomBytes(16).toString('hex');
}

function generateRefreshToken(): string {
  return randomBytes(32).toString('hex');
}

function hashRefreshToken(token: string): string {
  return scryptSync(token, 'refresh-salt', 32).toString('hex');
}

function hashResetToken(token: string): string {
  return scryptSync(token, 'reset-salt', 32).toString('hex');
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async register(dto: { name: string; email: string; phone?: string; password: string }) {
    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email: dto.email }, ...(dto.phone ? [{ phone: dto.phone }] : [])] },
      select: { email: true, phone: true },
    });
    if (existing) {
      throw new ConflictException({
        message: 'Email atau nomor telepon sudah terdaftar',
        code: 'DUPLICATE_CREDENTIALS',
      });
    }

    const salt = generateSalt();
    const passwordHash = hashPassword(dto.password, salt);

    const user = await this.prisma.user.create({
      data: {
        name: dto.name,
        email: dto.email,
        phone: dto.phone ?? null,
        passwordHash,
        role: 'nasabah',
        status: 'active',
      },
      select: { id: true, email: true, name: true, role: true, status: true, createdAt: true },
    });

    const tokens = await this.issueTokens(user.id, user.role, user.status);
    return { user, ...tokens };
  }

  async login(dto: { email: string; phone?: string; password: string }) {
    const user = await this.prisma.user.findFirst({
      where: { OR: [{ email: dto.email }, ...(dto.phone ? [{ phone: dto.phone }] : [])] },
    });
    if (!user || !verifyPassword(dto.password, user.passwordHash)) {
      throw new UnauthorizedException({
        message: 'Email/telepon atau kata sandi salah',
        code: 'INVALID_CREDENTIALS',
      });
    }
    if (user.status !== 'active') {
      throw new UnauthorizedException({
        message: 'Akun tidak aktif. Hubungi administrator.',
        code: 'ACCOUNT_INACTIVE',
      });
    }

    const tokens = await this.issueTokens(user.id, user.role, user.status);
    return {
      user: { id: user.id, email: user.email, name: user.name, role: user.role, status: user.status },
      ...tokens,
    };
  }

  async forgotPassword(email: string) {
    const user = await this.prisma.user.findFirst({
      where: { email: email.trim().toLowerCase() },
      select: { id: true, status: true },
    });
    if (user && user.status === 'active') {
      const token = randomBytes(32).toString('hex');
      await this.prisma.passwordResetToken.deleteMany({ where: { userId: user.id } });
      await this.prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash: hashResetToken(token), expiresAt: new Date(Date.now() + RESET_TTL_SECONDS * 1000) },
      });
    }
    // Respons sama untuk email terdaftar maupun tidak, agar akun tidak bisa ditebak.
    return { sent: true };
  }

  async resetPassword(token: string, password: string) {
    const stored = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash: hashResetToken(token) }, include: { user: true } });
    if (!stored || stored.expiresAt < new Date()) {
      if (stored) await this.prisma.passwordResetToken.delete({ where: { id: stored.id } });
      throw new UnauthorizedException({ message: 'Token reset tidak valid atau kedaluwarsa', code: 'INVALID_RESET_TOKEN' });
    }
    await this.prisma.passwordResetToken.delete({ where: { id: stored.id } });
    const user = stored.user;
    if (user.status !== 'active') {
      throw new UnauthorizedException({ message: 'Akun tidak aktif', code: 'ACCOUNT_INACTIVE' });
    }
    const salt = generateSalt();
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(password, salt) },
    });
    // Reset kata sandi mengakhiri sesi lama (invalidate refresh token).
    await this.prisma.refreshToken.deleteMany({ where: { userId: user.id } });
    return { reset: true };
  }

  async logout(userId: string, refreshToken?: string) {
    if (refreshToken) {
      const hash = hashRefreshToken(refreshToken);
      await this.prisma.refreshToken.deleteMany({ where: { userId, tokenHash: hash } });
    }
    return { message: 'Berhasil logout' };
  }

  async refresh(refreshToken: string) {
    const hash = hashRefreshToken(refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hash },
      include: { user: true },
    });
    if (!stored || stored.expiresAt < new Date()) {
      if (stored) await this.prisma.refreshToken.delete({ where: { id: stored.id } });
      throw new UnauthorizedException({
        message: 'Refresh token tidak valid atau kedaluwarsa',
        code: 'INVALID_REFRESH_TOKEN',
      });
    }
    if (stored.user.status !== 'active') {
      await this.prisma.refreshToken.delete({ where: { id: stored.id } });
      throw new UnauthorizedException({
        message: 'Akun tidak aktif',
        code: 'ACCOUNT_INACTIVE',
      });
    }

    await this.prisma.refreshToken.delete({ where: { id: stored.id } });
    const tokens = await this.issueTokens(stored.user.id, stored.user.role, stored.user.status);
    return tokens;
  }

  /** Profil lengkap pengguna (digunakan /auth/me). */
  async getProfile(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        createdAt: true,
      },
    });
  }

  /** Perbarui profil nasabah: nama, email, nomor telepon. */
  async updateProfile(userId: string, data: { name?: string; email?: string; phone?: string }) {
    if (data.email) {
      const existing = await this.prisma.user.findFirst({
        where: { id: { not: userId }, email: data.email.toLowerCase() },
      });
      if (existing) {
        throw new ConflictException({
          message: 'Email sudah terdaftar',
          code: 'DUPLICATE_CREDENTIALS',
        });
      }
    }
    if (data.phone) {
      const existing = await this.prisma.user.findFirst({
        where: { id: { not: userId }, phone: data.phone },
      });
      if (existing) {
        throw new ConflictException({
          message: 'Nomor telepon sudah terdaftar',
          code: 'DUPLICATE_CREDENTIALS',
        });
      }
    }
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        name: data.name,
        email: data.email?.toLowerCase(),
        phone: data.phone ?? null,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        saldo: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  /** URL halaman izin Google dengan state bertanda tangan (anti-CSRF, berlaku 10 menit). */
  async googleAuthUrl(next?: string): Promise<string> {
    const { clientId, redirectUri } = this.googleConfig();
    const safeNext = next?.startsWith('/') && !next.startsWith('//') ? next : undefined;
    const state = await this.jwt.signAsync(
      { purpose: 'google', next: safeNext },
      { expiresIn: '10m' },
    );
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  /** Tukar code OAuth dengan profil Google terverifikasi, lalu terbitkan sesi aplikasi. */
  async googleCallback(code: string, state: string) {
    const config = this.googleConfig();
    let next: string | undefined;
    try {
      const payload = await this.jwt.verifyAsync<{ purpose?: string; next?: string }>(state);
      if (payload.purpose !== 'google') throw new Error('state tidak valid');
      next = payload.next;
    } catch {
      throw new UnauthorizedException({
        message: 'Sesi login Google kedaluwarsa. Silakan coba lagi.',
        code: 'INVALID_OAUTH_STATE',
      });
    }

    const identity = await this.fetchGoogleIdentity(code, config);
    const session = await this.loginWithGoogle(identity);
    return { ...session, next };
  }

  /** Tautkan email Google ke akun yang ada, atau buat akun nasabah baru. Role tidak pernah diambil dari Google. */
  async loginWithGoogle(identity: {
    email: string;
    name: string;
    emailVerified: boolean;
  }) {
    if (!identity.emailVerified) {
      throw new UnauthorizedException({
        message: 'Email Google belum terverifikasi.',
        code: 'GOOGLE_EMAIL_UNVERIFIED',
      });
    }
    const email = identity.email.trim().toLowerCase();
    const select = { id: true, email: true, name: true, role: true, status: true } as const;

    let user = await this.prisma.user.findFirst({ where: { email }, select });
    if (!user) {
      try {
        user = await this.prisma.user.create({
          data: {
            name: identity.name.trim() || email.split('@')[0],
            email,
            // Kata sandi acak: akun Google tidak punya kata sandi, login email/password tetap gagal.
            passwordHash: hashPassword(generateRefreshToken(), generateSalt()),
            role: 'nasabah',
            status: 'active',
          },
          select,
        });
      } catch {
        // Dua login bersamaan bisa balapan membuat akun; pakai akun yang sudah dibuat.
        user = await this.prisma.user.findFirst({ where: { email }, select });
        if (!user) throw new UnauthorizedException({
          message: 'Gagal masuk dengan Google. Silakan coba lagi.',
          code: 'GOOGLE_LOGIN_FAILED',
        });
      }
    }

    if (user.status !== 'active') {
      throw new UnauthorizedException({
        message: 'Akun tidak aktif. Hubungi administrator.',
        code: 'ACCOUNT_INACTIVE',
      });
    }

    const tokens = await this.issueTokens(user.id, user.role, user.status);
    return { user, ...tokens };
  }

  private googleConfig() {
    const clientId = process.env['GOOGLE_CLIENT_ID'];
    const clientSecret = process.env['GOOGLE_CLIENT_SECRET'];
    const redirectUri = process.env['GOOGLE_REDIRECT_URI'];
    if (!clientId || !clientSecret || !redirectUri) {
      throw new ServiceUnavailableException({
        message: 'Login Google belum dikonfigurasi',
        code: 'GOOGLE_NOT_CONFIGURED',
      });
    }
    return { clientId, clientSecret, redirectUri };
  }

  private async fetchGoogleIdentity(
    code: string,
    config: { clientId: string; clientSecret: string; redirectUri: string },
  ) {
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: config.redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    const tokenBody = (await tokenResponse.json().catch(() => ({}))) as { id_token?: string };
    if (!tokenResponse.ok || !tokenBody.id_token) {
      throw new UnauthorizedException({
        message: 'Gagal memverifikasi akun Google. Silakan coba lagi.',
        code: 'GOOGLE_TOKEN_EXCHANGE_FAILED',
      });
    }

    // tokeninfo memverifikasi tanda tangan, masa berlaku, dan audiens id_token di sisi Google.
    const infoResponse = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(tokenBody.id_token)}`,
    );
    const info = (await infoResponse.json().catch(() => ({}))) as {
      aud?: string;
      email?: string;
      email_verified?: string | boolean;
      name?: string;
    };
    if (!infoResponse.ok || info.aud !== config.clientId || !info.email) {
      throw new UnauthorizedException({
        message: 'Gagal memverifikasi akun Google. Silakan coba lagi.',
        code: 'GOOGLE_TOKEN_INVALID',
      });
    }

    return {
      email: info.email,
      name: info.name ?? '',
      emailVerified: info.email_verified === true || info.email_verified === 'true',
    };
  }

  private async issueTokens(userId: string, role: UserRole, status: UserStatus) {
    const accessToken = await this.jwt.signAsync(
      { sub: userId, role, status },
      { expiresIn: ACCESS_TTL },
    );
    const refreshToken = generateRefreshToken();
    const refreshHash = hashRefreshToken(refreshToken);
    const expiresAt = new Date(Date.now() + REFRESH_TTL_SECONDS * 1000);

    await this.prisma.refreshToken.create({
      data: { userId, tokenHash: refreshHash, expiresAt },
    });

    return { accessToken, refreshToken, expiresIn: 15 * 60 };
  }
}