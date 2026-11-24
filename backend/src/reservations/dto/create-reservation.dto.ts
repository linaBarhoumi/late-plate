
import { ApiProperty } from '@nestjs/swagger';
import {
  IsUUID,
  IsInt,
  IsPositive,
} from 'class-validator';

export class CreateReservationDto {
  @ApiProperty({
    description: 'Identifiant de l’offre à réserver',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID()
  offerId: string;

  @ApiProperty({
    description: 'Nombre de paniers à réserver',
    example: 2,
  })
  @IsInt()
  @IsPositive()
  quantity: number;
}
