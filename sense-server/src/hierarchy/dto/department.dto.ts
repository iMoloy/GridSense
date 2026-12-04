import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateDepartmentDto {
  @ApiProperty({ description: 'Parent Floor ID' })
  @IsString()
  floorId!: string;

  @ApiProperty({ example: 'High-Voltage Testing Bay' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({ example: 'LAB' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  type?: string;
}

export class UpdateDepartmentDto {
  @ApiPropertyOptional({ example: 'High-Voltage Testing Bay' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ example: 'SERVER_ROOM' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  type?: string;
}
