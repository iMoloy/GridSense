import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RegisterDto {
  @ApiProperty({ example: 'Dr. Tanvir Ahmed' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiProperty({ example: 'tanvir@dhaka-campus.edu.bd' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'StrongPass@2026', minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @ApiPropertyOptional({
    example: 'North South Smart Campus',
    description: 'Create a new organization and become its ORG_ADMIN',
  })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  organizationName?: string;

  @ApiPropertyOptional({
    example: 'dhaka-campus',
    description: 'Join an existing organization by slug as VIEWER',
  })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  orgSlug?: string;
}
