export function validateEnvironment(values: Record<string, unknown>): Record<string, unknown> {
  const databaseUrl = values.DATABASE_URL;
  const jwtSecret = values.JWT_SECRET;

  if (typeof databaseUrl !== 'string' || databaseUrl.length === 0) {
    throw new Error('DATABASE_URL es obligatorio.');
  }

  if (
    typeof jwtSecret !== 'string' ||
    jwtSecret.length < 32 ||
    jwtSecret.startsWith('replace-with-')
  ) {
    throw new Error('JWT_SECRET debe ser un secreto aleatorio de al menos 32 caracteres.');
  }

  return values;
}