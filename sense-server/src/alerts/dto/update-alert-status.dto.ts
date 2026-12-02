import { IsIn } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateAlertStatusDto {
  @ApiProperty({ enum: ['ACKNOWLEDGED', 'RESOLVED'] })
  @IsIn(['ACKNOWLEDGED', 'RESOLVED'])
  status!: 'ACKNOWLEDGED' | 'RESOLVED';
}
