import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsIn,
  IsPositive,
  IsString,
  IsUUID,
  IsBoolean,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { PaymentMethod } from '../../payments/payment-method.enum';
import { FulfillmentType } from '../fulfillment-type.enum';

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

  @ApiPropertyOptional({
    enum: FulfillmentType,
    default: FulfillmentType.PICKUP,
    description: 'Retrait en magasin (défaut) ou livraison',
  })
  @IsOptional()
  @IsEnum(FulfillmentType)
  fulfillmentType?: FulfillmentType;

  @ApiPropertyOptional({
    description: 'Obligatoire si fulfillmentType = delivery',
    example: '12 rue de la Liberté, Nabeul',
  })
  @ValidateIf(
    (o: CreateReservationDto) =>
      o.fulfillmentType === FulfillmentType.DELIVERY,
  )
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  deliveryAddress?: string;

  @ApiPropertyOptional({
    enum: [PaymentMethod.CASH],
    default: PaymentMethod.CASH,
    description: 'Paiement en espèces à la réception',
  })
  @IsOptional()
  @IsIn([PaymentMethod.CASH])
  paymentMethod?: PaymentMethod;

  @ApiPropertyOptional({ description: 'Échanger le maximum de points disponible contre la réduction fidélité' })
  @IsOptional()
  @IsBoolean()
  redeemPoints?: boolean;
}
