import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Yassmine Ben Yedder' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  fullName?: string;

  @ApiPropertyOptional({
    example: '+216 22 123 456',
    nullable: true,
    description: 'Envoyer null pour effacer le numéro',
  })
  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9 ]{8,15}$/, {
    message: 'Numéro de téléphone invalide',
  })
  phone?: string | null;
}