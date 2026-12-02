import { IsEmail, IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({ example: 'admin@gridsense.internal' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'GridSense@2026', minLength: 6 })
  @IsString()
  @MinLength(6)
  password!: string;
}
