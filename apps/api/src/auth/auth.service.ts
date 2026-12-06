import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare, hash } from 'bcryptjs';
import { UsersService } from '../users/users.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
  ) {}

  async login(email: string, password: string): Promise<{ accessToken: string; tokenType: 'Bearer'; expiresIn: number }> {
    const user = await this.users.findByEmail(email.trim().toLowerCase());
    if (!user || !user.isActive || !(await compare(password, user.passwordHash))) {
      throw new UnauthorizedException('Correo o contraseña incorrectos.');
    }

    return this.createSession(user.id);
  }

  async register(email: string, password: string): Promise<{ accessToken: string; tokenType: 'Bearer'; expiresIn: number }> {
    const normalizedEmail = email.trim().toLowerCase();
    const passwordHash = await hash(password, 12);
    const user = await this.users.createRequester(normalizedEmail, passwordHash);
    return this.createSession(user.id);
  }

  private async createSession(userId: string): Promise<{ accessToken: string; tokenType: 'Bearer'; expiresIn: number }> {
    return {
      accessToken: await this.jwt.signAsync({ sub: userId }),
      tokenType: 'Bearer',
      expiresIn: 900,
    };
  }
}