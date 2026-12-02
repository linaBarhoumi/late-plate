import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class UpdateUserStatusDto {
  @ApiProperty({
    description: 'false pour suspendre le compte, true pour le réactiver',
  })
  @IsBoolean()
  isActive: boolean;
}