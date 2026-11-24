import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class AddFavoriteDto {
  @ApiProperty({ description: 'Identifiant de l’offre à mettre en favori' })
  @IsUUID()
  offerId: string;
}