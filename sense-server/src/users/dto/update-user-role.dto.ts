import { Role } from '@prisma/client';
import { IsEnum } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateUserRoleDto {
  @ApiProperty({ enum: Role, example: Role.BUILDING_MANAGER })
  @IsEnum(Role)
  role!: Role;
}
