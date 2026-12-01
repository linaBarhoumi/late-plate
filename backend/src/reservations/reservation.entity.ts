
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

import { User } from '../users/user.entity';
import { Offer } from '../offers/offer.entity';
import { ReservationStatus } from './reservation-status.enum';
import { FulfillmentType } from './fulfillment-type.enum';

@Entity('reservations')
@Unique('UQ_reservations_pickup_code', ['pickupCode'])
export class Reservation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ManyToOne(() => Offer, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'offer_id' })
  offer: Offer;

  @Column({ type: 'int' })
  quantity: number;

  @Column({ name: 'unit_price', type: 'numeric', precision: 10, scale: 3 })
  unitPrice: string;

  @Column({ name: 'total_price', type: 'numeric', precision: 10, scale: 3 })
  totalPrice: string;

  @Column({
    type: 'enum',
    enum: ReservationStatus,
    default: ReservationStatus.PENDING,
  })
  status: ReservationStatus;

  @Column({
    name: 'fulfillment_type',
    type: 'enum',
    enum: FulfillmentType,
    default: FulfillmentType.PICKUP,
  })
  fulfillmentType: FulfillmentType;

  @Column({
    name: 'pickup_code',
    type: 'varchar',
    length: 64,
    nullable: true,
  })
  pickupCode: string | null;

  @Column({ name: 'picked_up_at', type: 'timestamptz', nullable: true })
  pickedUpAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
