
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

import { User } from '../users/user.entity';
import { Offer } from '../offers/offer.entity';
import { ReservationStatus } from './reservation-status.enum';

@Entity('reservations')
export class Reservation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Client qui effectue la réservation
  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  // Offre réservée
  @ManyToOne(() => Offer, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'offer_id' })
  offer: Offer;

  // Nombre de paniers réservés
  @Column({ type: 'int' })
  quantity: number;

  // Prix unitaire au moment de la réservation
  @Column({
    name: 'unit_price',
    type: 'numeric',
    precision: 10,
    scale: 3,
  })
  unitPrice: string;

  // Prix total
  @Column({
    name: 'total_price',
    type: 'numeric',
    precision: 10,
    scale: 3,
  })
  totalPrice: string;

  @Column({
    type: 'enum',
    enum: ReservationStatus,
    default: ReservationStatus.PENDING,
  })
  status: ReservationStatus;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
