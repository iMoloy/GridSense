import { IsInt, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateFloorDto {
  @ApiProperty({ description: 'Parent Building ID' })
  @IsString()
  buildingId!: string;

  @ApiProperty({ example: 'Level 4 • Robotics & Control Lab' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: 4 })
  @IsInt()
  level!: number;
}

export class UpdateFloorDto {
  @ApiPropertyOptional({ example: 'Level 4 • Robotics Lab' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ example: 4 })
  @IsOptional()
  @IsInt()
  level?: number;
}
