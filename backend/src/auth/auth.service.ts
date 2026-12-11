import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { UserRole, SupportLevel, UserStatus } from '@prisma/client';

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  supportLevels: SupportLevel[];
  avatar: string;
  timezone: string;
  status: UserStatus;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface LoginResponse {
  accessToken: string;
  user: SafeUser;
}

export interface LogoutResponse {
  success: boolean;
  message: string;
}

export interface ForgotPasswordResponse {
  message: string;
}

export interface ResetPasswordResponse {
  message: string;
}

// Password reset token TTL in milliseconds (1 hour)
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

const SALT_ROUNDS = 10;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Authenticates user with emailOrId and password, returns signed JWT and safe user object.
   */
  async login(dto: LoginDto): Promise<LoginResponse> {
    const identifier = dto.emailOrId.trim();
    const dbUser = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: identifier.toLowerCase(), mode: 'insensitive' } },
          { id: identifier },
        ],
      },
    });

    if (!dbUser) {
      throw new UnauthorizedException('Invalid credentials. Please verify your email/ID and password.');
    }

    const isBcryptHash = dbUser.password.startsWith('$2b$') || dbUser.password.startsWith('$2a$');
    const passwordMatched = isBcryptHash
      ? await bcrypt.compare(dto.password, dbUser.password)
      : dbUser.password === dto.password;
    if (!passwordMatched) {
      throw new UnauthorizedException('Invalid credentials. Please verify your email/ID and password.');
    }

    if (dbUser.status === UserStatus.Offline) {
      try {
        await this.prisma.user.update({
          where: { id: dbUser.id },
          data: { status: UserStatus.Active },
        });
        dbUser.status = UserStatus.Active;
      } catch {
        // Presence updates are best-effort after successful authentication.
      }
    }
    const { password, ...userRecord } = dbUser;
    const payload = {
      sub: userRecord.id,
      email: userRecord.email,
      role: userRecord.role,
    };

    const accessToken = await this.jwtService.signAsync(payload);

    return {
      accessToken,
      user: userRecord,
    };
  }

  /**
   * Retrieves profile of current authenticated user by id.
   */
  async getMe(userId: string): Promise<SafeUser> {
    const dbUser = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!dbUser) {
      throw new UnauthorizedException('User account could not be found.');
    }

    const { password, ...safe } = dbUser;
    return safe;
  }
  /**
   * Acknowledges client logout.
   */
  async logout(): Promise<LogoutResponse> {
    return {
      success: true,
      message: 'Logged out successfully.',
    };
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<ForgotPasswordResponse> {
    const apiKey = this.config.get<string>('RESEND_API_KEY')?.trim();
    const from = this.config.get<string>('PASSWORD_RESET_FROM')?.trim();
    const resetUrl = this.config.get<string>('PASSWORD_RESET_URL')?.trim();
    const link = URL.canParse(resetUrl ?? '') ? new URL(resetUrl!) : undefined;
    if (!apiKey || !from || link?.protocol !== 'https:' || link.username || link.password) {
      throw new ServiceUnavailableException('Password recovery is temporarily unavailable.');
    }

    // A neutral response avoids disclosing account existence or implying delivery.
    const response = {
      message: 'If the address is registered and delivery succeeds, a reset link will arrive by email.',
    };
    const user = await this.prisma.user.findFirst({
      where: { email: { equals: dto.email.toLowerCase().trim(), mode: 'insensitive' } },
    });
    if (!user) return response;

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
    await this.prisma.$transaction(async (tx) => {
      // Serialize token replacement for this user across concurrent requests.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${user.id}), 1)`;
      await tx.passwordResetToken.updateMany({
        where: { userId: user.id, used: false },
        data: { used: true },
      });
      await tx.passwordResetToken.create({ data: { userId: user.id, tokenHash, expiresAt } });
    });

    link.searchParams.set('token', rawToken);
    try {
      const delivery = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from,
          to: [user.email],
          subject: 'Reset your ticketing workspace password',
          text: 'Open this link within one hour to reset your password: ' + link,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!delivery.ok) throw new Error('Email provider rejected the request');
    } catch {
      this.logger.error('Password reset email submission failed.');
      await this.prisma.passwordResetToken.updateMany({
        where: { tokenHash, used: false },
        data: { used: true },
      }).catch(() => this.logger.error('Failed to invalidate undelivered reset token.'));
    }
    return response;
  }

  /**
   * POST /api/auth/reset-password
   *
   * Validates the reset token and sets a new password.
   * - Token is consumed (marked used) after a successful reset.
   * - Expired and already-used tokens are rejected.
   */
  async resetPassword(dto: ResetPasswordDto): Promise<ResetPasswordResponse> {
    if (dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException('Passwords do not match.');
    }

    const tokenHash = crypto.createHash('sha256').update(dto.token.trim()).digest('hex');

    let resetRecord: Awaited<ReturnType<typeof this.prisma.passwordResetToken.findUnique>> & { user?: any } | null;
    try {
      resetRecord = await this.prisma.passwordResetToken.findUnique({
        where: { tokenHash },
        include: { user: true },
      }) as any;
    } catch (err) {
      this.logger.error(`resetPassword DB lookup error: ${err instanceof Error ? err.message : String(err)}`);
      throw new BadRequestException('Password reset failed. Please request a new reset link.');
    }

    if (!resetRecord) {
      throw new BadRequestException('Invalid or expired reset link. Please request a new password reset.');
    }

    if (resetRecord.used) {
      throw new BadRequestException('This reset link has already been used. Please request a new password reset.');
    }

    if (new Date() > resetRecord.expiresAt) {
      throw new BadRequestException('This reset link has expired (valid for 1 hour). Please request a new password reset.');
    }

    const hashedPassword = await bcrypt.hash(dto.newPassword, SALT_ROUNDS);

    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.passwordResetToken.updateMany({
        where: { tokenHash, used: false, expiresAt: { gte: new Date() } },
        data: { used: true },
      });
      if (claimed.count !== 1) {
        throw new BadRequestException('Invalid or expired reset link. Please request a new password reset.');
      }
      await tx.user.update({
        where: { id: resetRecord.userId },
        data: { password: hashedPassword },
      });
    });

    this.logger.log(`Password reset successfully for user: ${resetRecord.user.email}`);
    return { message: 'Password has been reset successfully. You may now sign in with your new password.' };
  }
}
