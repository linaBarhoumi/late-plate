import {
  Column, CreateDateColumn, Entity, JoinColumn,
  ManyToOne, PrimaryGeneratedColumn,
} from 'typeorm';
import { Shop } from '../shops/shop.entity';
import { OfferStatus } from './offer-status.enum';
import { OfferType } from './offer-type.enum';

@Entity('offers')
export class Offer {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Shop, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'shop_id' })
  shop: Shop;

  @Column({ type: 'enum', enum: OfferType })
  type: OfferType;

  @Column({ type: 'varchar' })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'discounted_price', type: 'numeric', precision: 10, scale: 3 })
  discountedPrice: string;

  @Column({ name: 'original_price', type: 'numeric', precision: 10, scale: 3 })
  originalPrice: string;

  @Column({ name: 'quantity_available', type: 'int' })
  quantityAvailable: number;

  @Column({ name: 'pickup_start', type: 'timestamptz' })
  pickupStart: Date;

  @Column({ name: 'pickup_end', type: 'timestamptz' })
  pickupEnd: Date;

  @Column({ type: 'varchar', nullable: true })
  diet: string | null;

  @Column({ name: 'image_url', type: 'varchar', nullable: true })
  imageUrl: string | null;

  @Column({ type: 'enum', enum: OfferStatus, default: OfferStatus.ACTIVE })
  status: OfferStatus;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}