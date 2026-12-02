import { ConfigService } from '@nestjs/config';

export function getAccessTokenSecret(configService: ConfigService): string {
  const secret = configService.get<string>('JWT_SECRET');
  if (secret) return secret;
  if (configService.get<string>('NODE_ENV') === 'production') {
    throw new Error('JWT_SECRET environment variable must be configured in production');
  }
  return 'gridsense-dev-access-secret';
}

export function getRefreshTokenSecret(configService: ConfigService): string {
  const secret = configService.get<string>('JWT_REFRESH_SECRET');
  if (secret) return secret;
  if (configService.get<string>('NODE_ENV') === 'production') {
    throw new Error('JWT_REFRESH_SECRET environment variable must be configured in production');
  }
  return 'gridsense-dev-refresh-secret';
}
