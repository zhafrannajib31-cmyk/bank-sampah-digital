import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import type { PrismaService } from '../../common/prisma.service';

const GOOGLE_KEYS = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI'] as const;

function setup(existing: Record<string, unknown> | null) {
  const created = {
    id: 'new-user',
    email: 'baru@contoh.test',
    name: 'Pengguna Baru',
    role: 'nasabah',
    status: 'active',
  };
  const prisma = {
    user: {
      findFirst: jest.fn(async () => existing),
      create: jest.fn(async () => created),
    },
    refreshToken: { create: jest.fn(async () => ({})) },
  };
  const service = new AuthService(
    prisma as unknown as PrismaService,
    new JwtService({ secret: 'test-secret' }),
  );
  return { service, prisma, created };
}

describe('AuthService.loginWithGoogle', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('creates a nasabah account for a new verified Google email', async () => {
    const { service, prisma } = setup(null);

    const result = await service.loginWithGoogle({
      email: 'Baru@Contoh.test',
      name: 'Pengguna Baru',
      emailVerified: true,
    });

    const data = (prisma.user.create.mock.calls[0] as unknown[])[0] as { data: Record<string, string> };
    expect(data.data.email).toBe('baru@contoh.test');
    expect(data.data.role).toBe('nasabah');
    expect(data.data.passwordHash).toMatch(/^scrypt\$/);
    expect(result.accessToken).toBeTruthy();
    expect(result.refreshToken).toBeTruthy();
  });

  it('links an existing account without changing its role or creating a duplicate', async () => {
    const { service, prisma } = setup({
      id: 'petugas-1',
      email: 'petugas@contoh.test',
      name: 'Petugas',
      role: 'petugas',
      status: 'active',
    });

    const result = await service.loginWithGoogle({
      email: 'petugas@contoh.test',
      name: 'Nama Google',
      emailVerified: true,
    });

    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(result.user.role).toBe('petugas');
    expect(result.user.name).toBe('Petugas');
  });

  it('rejects an unverified Google email', async () => {
    const { service, prisma } = setup(null);

    await expect(
      service.loginWithGoogle({ email: 'baru@contoh.test', name: '', emailVerified: false }),
    ).rejects.toMatchObject({ status: 401 });
    expect(prisma.user.findFirst).not.toHaveBeenCalled();
  });

  it('rejects an inactive existing account', async () => {
    const { service } = setup({
      id: 'user-1',
      email: 'nonaktif@contoh.test',
      name: 'Nonaktif',
      role: 'nasabah',
      status: 'inactive',
    });

    await expect(
      service.loginWithGoogle({ email: 'nonaktif@contoh.test', name: 'X', emailVerified: true }),
    ).rejects.toMatchObject({ status: 401 });
  });
});

describe('AuthService.googleAuthUrl', () => {
  const saved = new Map<string, string | undefined>();

  beforeEach(() => {
    for (const key of GOOGLE_KEYS) {
      saved.set(key, process.env[key]);
      delete process.env[key];
    }
  });

  afterEach(() => {
    for (const key of GOOGLE_KEYS) {
      const value = saved.get(key);
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('fails clearly when Google credentials are missing', async () => {
    const { service } = setup(null);
    await expect(service.googleAuthUrl()).rejects.toMatchObject({ status: 503 });
  });

  it('builds a Google consent URL with a signed state and ignores an external next', async () => {
    process.env['GOOGLE_CLIENT_ID'] = 'client-id';
    process.env['GOOGLE_CLIENT_SECRET'] = 'client-secret';
    process.env['GOOGLE_REDIRECT_URI'] = 'http://localhost:3001/auth/google/callback';
    const { service } = setup(null);

    const url = new URL(await service.googleAuthUrl('https://jahat.example'));
    expect(url.hostname).toBe('accounts.google.com');
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:3001/auth/google/callback');
    expect(url.searchParams.get('state')).toBeTruthy();
  });
});
