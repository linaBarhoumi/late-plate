import { ApiProperty } from '@nestjs/swagger';

export class PickupQrCodeResponseDto {
  @ApiProperty({ example: '7f8b2a2e-8c40-4b4b-b2a8-67ed3120d43b' })
  reservationId: string;

  @ApiProperty({
    description: 'Image PNG du QR code, au format data URI',
    example: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...',
  })
  qrCodeDataUrl: string;

  @ApiProperty({ example: 'image/png' })
  format: string;
}
