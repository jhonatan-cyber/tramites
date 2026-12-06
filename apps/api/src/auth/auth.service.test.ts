import { describe, expect, it } from 'bun:test';
import { UnauthorizedException } from '@nestjs/common';
import { compare, hash } from 'bcryptjs';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  it('emite un token para una cuenta activa con contraseña válida', async () => {
    const passwordHash = await hash('clave-segura-123', 4);
    const users = {
      findByEmail: async () => ({ id: 'user-1', isActive: true, passwordHash }),
    };
    const jwt = { signAsync: async () => 'signed-token' };
    const auth = new AuthService(users as never, jwt as never);

    await expect(auth.login(' User@Example.com ', 'clave-segura-123')).resolves.toEqual({
      accessToken: 'signed-token',
      tokenType: 'Bearer',
      expiresIn: 900,
    });
  });

  it('rechaza credenciales inválidas o cuentas inactivas', async () => {
    const users = {
      findByEmail: async () => ({ id: 'user-1', isActive: false, passwordHash: 'invalid' }),
    };
    const auth = new AuthService(users as never, { signAsync: async () => 'token' } as never);

    await expect(auth.login('user@example.com', 'incorrecta')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('registra un solicitante y devuelve una sesión', async () => {
    const users = {
      createRequester: async (email: string, passwordHash: string) => {
        expect(email).toBe('new@example.com');
        expect(await compare('clave-segura-123', passwordHash)).toBe(true);
        return { id: 'new-user' };
      },
    };
    const jwt = { signAsync: async () => 'registered-token' };
    const auth = new AuthService(users as never, jwt as never);

    await expect(auth.register(' New@Example.com ', 'clave-segura-123')).resolves.toEqual({
      accessToken: 'registered-token',
      tokenType: 'Bearer',
      expiresIn: 900,
    });
  });
});