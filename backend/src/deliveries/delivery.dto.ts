import { ApiProperty } from '@nestjs/swagger';
import { PaymentMethod } from '../payments/payment-method.enum';
import { DeliveryStatus } from './delivery-status.enum';

export class DeliveryDto {
  @ApiProperty() id: string;
  @ApiProperty({ enum: DeliveryStatus }) status: DeliveryStatus;
  @ApiProperty() deliveryAddress: string;
  @ApiProperty() deliveryFee: number;
  @ApiProperty() reservationId: string;
  @ApiProperty() quantity: number;
  @ApiProperty() offerTitle: string;
  @ApiProperty() pickupStart: string;
  @ApiProperty() pickupEnd: string;
  @ApiProperty() shopId: string;
  @ApiProperty() shopName: string;
  @ApiProperty() shopAddress: string;
  @ApiProperty({ enum: PaymentMethod, nullable: true })
  paymentMethod: PaymentMethod | null;
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Somme à encaisser en espèces, sinon null',
  })
  amountToCollect: number | null;
  @ApiProperty({ type: String, nullable: true }) clientName: string | null;
  @ApiProperty({ type: String, nullable: true }) clientPhone: string | null;
  @ApiProperty() createdAt: string;
  @ApiProperty({ type: String, nullable: true }) pickedUpAt: string | null;
  @ApiProperty({ type: String, nullable: true }) deliveredAt: string | null;
}
