const vi = jest;
import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException, BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { UserRole, UserStatus, SupportLevel } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';

describe('AuthService', () => {
  let service: AuthService;

  const mockPrisma = {
    user: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    passwordResetToken: {
      create: vi.fn(),
      findUnique: vi.fn(),
      updateMany: vi.fn(),
    },
    $transaction: vi.fn(),
    $executeRaw: vi.fn(),
  };

  const mockJwtService = {
    signAsync: vi.fn().mockResolvedValue('mock-jwt-token'),
  };

  const config = { get: vi.fn() };

  beforeEach(async () => {
    vi.clearAllMocks();
    config.get.mockReset();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: ConfigService, useValue: config },
        { provide: PrismaService, useValue: mockPrisma },
        { provide: JwtService, useValue: mockJwtService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('login', () => {
    it('should authenticate valid user from database and return JWT token', async () => {
      const hashedPassword = await bcrypt.hash('secret123', 10);
      mockPrisma.user.findFirst.mockResolvedValue({
        id: 'user-1',
        name: 'Tejas',
        email: 'tejas@inbox.io',
        password: hashedPassword,
        role: UserRole.Admin,
        status: UserStatus.Active,
        department: 'Engineering',
        supportLevels: [SupportLevel.L1],
        avatar: '',
        timezone: 'UTC',
      });

      const res = await service.login({ emailOrId: 'tejas@inbox.io', password: 'secret123' });

      expect(res).toBeDefined();
      expect(res.accessToken).toBe('mock-jwt-token');
      expect(res.user.id).toBe('user-1');
      expect(mockJwtService.signAsync).toHaveBeenCalled();
    });

    it('should reject invalid password with UnauthorizedException', async () => {
      const hashedPassword = await bcrypt.hash('secret123', 10);
      mockPrisma.user.findFirst.mockResolvedValue({
        id: 'user-1',
        name: 'Tejas',
        email: 'tejas@inbox.io',
        password: hashedPassword,
        role: UserRole.Admin,
        status: UserStatus.Active,
      });

      await expect(
        service.login({ emailOrId: 'tejas@inbox.io', password: 'wrongpassword' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should allow offline user to log in and transition presence to Active', async () => {
      const hashedPassword = await bcrypt.hash('secret123', 10);
      mockPrisma.user.findFirst.mockResolvedValue({
        id: 'user-8',
        email: 'vikram.r@inbox.GoldMine.io',
        password: hashedPassword,
        role: UserRole.Project_Manager,
        status: UserStatus.Offline,
      });
      mockPrisma.user.update.mockResolvedValue({
        id: 'user-8',
        status: UserStatus.Active,
      });

      const res = await service.login({ emailOrId: 'vikram.r@inbox.GoldMine.io', password: 'secret123' });
      expect(res).toBeDefined();
      expect(res.user.status).toBe(UserStatus.Active);
      expect(mockPrisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-8' },
        data: { status: UserStatus.Active },
      });
    });

    it.each(['stored password mismatch', 'missing account', 'lookup error'])(
      'never signs a JWT for legacy fallback credentials after %s',
      async (scenario) => {
        if (scenario === 'lookup error') {
          mockPrisma.user.findFirst.mockRejectedValueOnce(new Error('Lookup unavailable'));
        } else {
          mockPrisma.user.findFirst.mockResolvedValueOnce(
            scenario === 'missing account' ? null : {
              id: 'user-1',
              password: await bcrypt.hash('different-stored-password', 4),
              status: UserStatus.Offline,
            },
          );
        }

        await expect(service.login({
          emailOrId: 'user-1',
          password: 'admin123',
        })).rejects.toThrow();
        expect(mockJwtService.signAsync).not.toHaveBeenCalled();
        expect(mockPrisma.user.update).not.toHaveBeenCalled();
      },
    );
    it('should reject unknown user with UnauthorizedException', async () => {
      mockPrisma.user.findFirst.mockResolvedValue(null);

      await expect(
        service.login({ emailOrId: 'nonexistent@test.com', password: 'any' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should authenticate a matching legacy stored plaintext password', async () => {
      mockPrisma.user.findFirst.mockResolvedValueOnce({
        id: 'user-plain',
        email: 'plain@test.com',
        password: 'legacy-password',
        role: UserRole.Developer,
        status: UserStatus.Active,
      });
      const plainRes = await service.login({ emailOrId: 'plain@test.com', password: 'legacy-password' });
      expect(plainRes.user.id).toBe('user-plain');

    });
  });

  describe('getMe', () => {
    it('should return safe user by ID from database', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        name: 'Tejas',
        email: 'tejas@inbox.io',
        role: UserRole.Admin,
      });

      const user = await service.getMe('user-1');
      expect(user.id).toBe('user-1');
    });

    it('should reject failed lookups and unknown IDs instead of returning seeded profiles', async () => {
      const lookupError = new Error('Lookup unavailable');
      mockPrisma.user.findUnique.mockRejectedValueOnce(lookupError);
      await expect(service.getMe('user-1')).rejects.toBe(lookupError);

      mockPrisma.user.findUnique.mockResolvedValueOnce(null);
      await expect(service.getMe('user-unknown-999')).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('logout', () => {
    it('should acknowledge client logout', async () => {
      const res = await service.logout();
      expect(res.success).toBe(true);
      expect(res.message).toContain('Logged out');
    });
  });

  describe('forgotPassword', () => {
    const settings: Record<string, string> = {
      RESEND_API_KEY: 'unit-test-key',
      PASSWORD_RESET_FROM: 'support@example.test',
      PASSWORD_RESET_URL: 'https://ticketing.example.test/reset-password',
    };

    afterEach(() => vi.restoreAllMocks());

    it('returns unavailable before checking the account when delivery is unconfigured', async () => {
      await expect(service.forgotPassword({ email: 'ghost@test.com' }))
        .rejects.toThrow(ServiceUnavailableException);
      expect(mockPrisma.user.findFirst).not.toHaveBeenCalled();
      expect(mockPrisma.passwordResetToken.create).not.toHaveBeenCalled();
    });

    it.each([true, false])('uses the stored account email and handles provider acceptance=%s', async (accepted) => {
      config.get.mockImplementation((key: string) => settings[key]);
      mockPrisma.user.findFirst.mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 'user-1', email: 'tejas@test.com' });
      mockPrisma.passwordResetToken.updateMany.mockResolvedValue({ count: 1 });
      const send = vi.spyOn(global, 'fetch').mockResolvedValue({ ok: accepted } as Response);
      const unknown = await service.forgotPassword({ email: 'ghost@test.com' });
      expect(send).not.toHaveBeenCalled();
      mockPrisma.$transaction.mockImplementationOnce(async (run) => run(mockPrisma));

      expect(await service.forgotPassword({ email: 'tejas@test.com' })).toEqual(unknown);
      const [endpoint, request] = send.mock.calls[0];
      expect(endpoint).toBe('https://api.resend.com/emails');
      const { to, text } = JSON.parse(request!.body as string);
      const token = new URL(text.substring(text.lastIndexOf(' ') + 1)).searchParams.get('token');
      expect(to).toEqual(['tejas@test.com']);
      expect(token).toMatch(/^[a-f0-9]{64}$/);
      const tokenHash = crypto.createHash('sha256').update(token!).digest('hex');
      expect(mockPrisma.passwordResetToken.create).toHaveBeenCalledWith({
        data: { userId: 'user-1', tokenHash, expiresAt: expect.any(Date) },
      });
      expect(mockPrisma.passwordResetToken.updateMany).toHaveBeenCalledTimes(accepted ? 1 : 2);
      if (!accepted) {
        expect(mockPrisma.passwordResetToken.updateMany).toHaveBeenLastCalledWith({
          where: { tokenHash, used: false }, data: { used: true },
        });
      }
    });
  });

  describe('resetPassword', () => {
    it('should reject when new password and confirm password do not match', async () => {
      await expect(
        service.resetPassword({
          token: 'tok-123',
          newPassword: 'newPassword123',
          confirmPassword: 'differentPassword',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should successfully reset password when token is valid and unused', async () => {
      const token = 'valid-token';
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

      mockPrisma.passwordResetToken.findUnique.mockResolvedValue({
        id: 'tok-1',
        tokenHash,
        userId: 'user-1',
        used: false,
        expiresAt: new Date(Date.now() + 3600000),
        user: { email: 'tejas@test.com' },
      });
      const tx = {
        passwordResetToken: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
        user: { update: vi.fn().mockResolvedValue({ id: 'user-1' }) },
      };
      mockPrisma.$transaction.mockImplementationOnce(async (run) => run(tx));

      const res = await service.resetPassword({
        token,
        newPassword: 'newSecretPassword123',
        confirmPassword: 'newSecretPassword123',
      });

      expect(res.message).toContain('Password has been reset successfully');
      expect(tx.passwordResetToken.updateMany).toHaveBeenCalledWith({
        where: { tokenHash, used: false, expiresAt: { gte: expect.any(Date) } },
        data: { used: true },
      });
      expect(tx.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { password: expect.any(String) },
      });
      expect(mockPrisma.user.update).not.toHaveBeenCalled();
      expect(mockPrisma.passwordResetToken.updateMany).not.toHaveBeenCalled();
    });

    it('allows only the reset request that claims the token to update the password', async () => {
      mockPrisma.passwordResetToken.findUnique.mockResolvedValue({
        userId: 'user-1',
        used: false,
        expiresAt: new Date(Date.now() + 60_000),
        user: { email: 'test@example.com' },
      });
      const tx = {
        passwordResetToken: { updateMany: vi.fn()
          .mockResolvedValueOnce({ count: 1 })
          .mockResolvedValueOnce({ count: 0 }) },
        user: { update: vi.fn() },
      };
      mockPrisma.$transaction
        .mockImplementationOnce(async (run) => run(tx))
        .mockImplementationOnce(async (run) => run(tx));
      const request = { token: 'fixture-token', newPassword: 'fixture-password', confirmPassword: 'fixture-password' };

      const results = await Promise.allSettled([service.resetPassword(request), service.resetPassword(request)]);
      expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
      expect(results.find(({ status }) => status === 'rejected'))
        .toMatchObject({ reason: expect.any(BadRequestException) });
      expect(tx.user.update).toHaveBeenCalledTimes(1);
    });

    it('fails the transaction when the password write fails after the claim', async () => {
      mockPrisma.passwordResetToken.findUnique.mockResolvedValue({
        userId: 'user-1', used: false, expiresAt: new Date(Date.now() + 60_000),
      });
      const writeError = new Error('Password write failed');
      const tx = {
        passwordResetToken: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
        user: { update: vi.fn().mockRejectedValue(writeError) },
      };
      const commit = vi.fn();
      mockPrisma.$transaction.mockImplementationOnce(async (run) => {
        await run(tx);
        commit();
      });

      await expect(service.resetPassword({
        token: 'fixture-token', newPassword: 'fixture-password', confirmPassword: 'fixture-password',
      })).rejects.toBe(writeError);
      expect(tx.passwordResetToken.updateMany.mock.invocationCallOrder[0])
        .toBeLessThan(tx.user.update.mock.invocationCallOrder[0]);
      expect(commit).not.toHaveBeenCalled();
    });

    it('should reject when token is already used', async () => {
      const token = 'already-used-token';
      mockPrisma.passwordResetToken.findUnique.mockResolvedValue({
        id: 'tok-1',
        used: true,
        expiresAt: new Date(Date.now() + 3600000),
      });

      await expect(
        service.resetPassword({
          token,
          newPassword: 'pass',
          confirmPassword: 'pass',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject when token is expired', async () => {
      const token = 'expired-token';
      mockPrisma.passwordResetToken.findUnique.mockResolvedValue({
        id: 'tok-1',
        used: false,
        expiresAt: new Date(Date.now() - 3600000), // 1 hour ago
      });

      await expect(
        service.resetPassword({
          token,
          newPassword: 'pass',
          confirmPassword: 'pass',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});

