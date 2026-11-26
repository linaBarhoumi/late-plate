import { ApiProperty } from '@nestjs/swagger';

export class ShopDetailDto {
  @ApiProperty({ example: 'f794004c-2843-40ea-9e50-a4347b38a34f' })
  id: string;

  @ApiProperty({ example: 'Boulangerie Le Fournil' })
  name: string;

  @ApiProperty({ example: 'Pains et viennoiseries du jour', nullable: true })
  description: string | null;

  @ApiProperty({ example: 'bakery', nullable: true })
  category: string | null;

  @ApiProperty({ example: 'Avenue Habib Bourguiba, Tunis' })
  address: string;

  @ApiProperty({ example: 'https://example.com/logo.jpg', nullable: true })
  imageUrl: string | null;

  @ApiProperty({ example: 36.8065, nullable: true })
  latitude: number | null;

  @ApiProperty({ example: 10.1815, nullable: true })
  longitude: number | null;

  @ApiProperty({ description: 'Identifiant du commerçant propriétaire' })
  ownerId: string;

  @ApiProperty({ example: '2026-11-25T21:00:58.960Z' })
  createdAt: string;
}