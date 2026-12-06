import { BadRequestException } from '@nestjs/common';

export function uniqueRoleKeys(roleKeys: string[]): string[] {
  const uniqueKeys = [...new Set(roleKeys)];
  if (uniqueKeys.length === 0 || uniqueKeys.length !== roleKeys.length) {
    throw new BadRequestException('Selecciona uno o más roles válidos.');
  }
  return uniqueKeys;
}

export function normalizeRoleLabel(label: string): string {
  const normalizedLabel = label.trim();
  if (normalizedLabel.length < 2 || normalizedLabel.length > 100) {
    throw new BadRequestException('El nombre del rol debe tener entre 2 y 100 caracteres.');
  }
  return normalizedLabel;
}