import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { PICKUP_CODE_LENGTH } from '../pickup-code';

export class ValidatePickupQrCodeDto {
  @ApiProperty({
    description: 'Jeton aléatoire encodé dans le QR code du retrait',
    example: 'uHxuVzuXgLpyT0H7Xz3l9bLt5gZrwrzrYBS7Wv3HqYo',
  })
  @IsString()
  @MinLength(PICKUP_CODE_LENGTH)
  @MaxLength(PICKUP_CODE_LENGTH)
  @Matches(/^[A-Za-z0-9_-]+$/)
  qrToken: string;
}
