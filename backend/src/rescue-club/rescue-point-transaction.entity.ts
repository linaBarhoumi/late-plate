import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  Index,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Reservation } from '../reservations/reservation.entity';
import { User } from '../users/user.entity';

export const PICKUP_COMPLETION_AWARD = 'pickup_completed';

@Entity('rescue_point_transactions')
@Index('IDX_rescue_point_transactions_user_created', ['user', 'createdAt'])
@Unique('UQ_rescue_point_transactions_reservation_award', [
  'reservation',
  'awardType',
])
export class RescuePointTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ManyToOne(() => Reservation, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'reservation_id' })
  reservation: Reservation;

  @Column({ name: 'points_delta', type: 'integer' })
  pointsDelta: number;

  @Column({ name: 'award_type', type: 'varchar', length: 48 })
  awardType: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
