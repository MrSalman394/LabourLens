import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

@Injectable()
export class EmailService {
  constructor(private readonly jwtService: JwtService) {
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
      throw new Error('JWT_SECRET must be configured with at least 32 characters');
    }
  }

  private get developmentLinksEnabled(): boolean {
    return process.env.NODE_ENV === 'development' && process.env.AUTH_DEV_EMAIL_LINKS === 'true';
  }

  /**
   * Generates a tamper-proof signed JWT for email verification.
   */
  generateEmailVerificationToken(userId: string, email: string): string {
    return this.jwtService.sign(
      { sub: userId, email, purpose: 'email-verification' },
      {
        secret: process.env.JWT_SECRET,
        expiresIn: '24h',
      },
    );
  }

  /**
   * Verifies an email verification token.
   */
  verifyEmailToken(token: string): { sub: string; email: string } {
    const payload = this.jwtService.verify(token, {
      secret: process.env.JWT_SECRET,
    });

    if (payload.purpose !== 'email-verification') {
      throw new Error('Invalid token purpose');
    }

    return { sub: payload.sub, email: payload.email };
  }

  /**
   * Sends or logs password reset instructions.
   */
  async sendPasswordResetEmail(_email: string, rawToken: string): Promise<string | null> {
    if (!this.developmentLinksEnabled) return null;
    return this.createDevelopmentLink('/reset-password', rawToken);
  }

  /**
   * Sends or logs email verification link.
   */
  async sendVerificationEmail(_email: string, verificationToken: string): Promise<string | null> {
    if (!this.developmentLinksEnabled) return null;
    return this.createDevelopmentLink('/verify-email', verificationToken);
  }

  private createDevelopmentLink(path: string, token: string): string {
    const baseUrl = process.env.WEB_APP_URL || 'http://localhost:3000';
    const url = new URL(path, baseUrl);
    url.searchParams.set('token', token);
    return url.toString();
  }
}
