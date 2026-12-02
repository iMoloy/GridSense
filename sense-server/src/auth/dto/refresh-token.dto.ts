import { IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class RefreshTokenDto {
  @ApiPropertyOptional({ description: 'Refresh JWT (can also be sent via HttpOnly cookie)' })
  @IsOptional()
  @IsString()
  refreshToken?: string;
}
