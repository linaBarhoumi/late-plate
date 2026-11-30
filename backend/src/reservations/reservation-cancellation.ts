import { BadRequestException } from '@nestjs/common';
import { EntityManager } from 'typeorm';

import { Delivery } from '../deliveries/delivery.entity';
import { DeliveryStatus } from '../deliveries/delivery-status.enum';
import { Payment } from '../payments/payment.entity';
import { PaymentStatus } from '../payments/payment-status.enum';

// Verrouille la livraison (si elle existe) et refuse d'annuler si le livreur
// a déjà le panier. Le verrou empêche un « pickup » simultané de passer entre
// la vérification et l'annulation.
export async function assertCanCancelDelivery(
  manager: EntityManager,
  reservationId: string,
): Promise<void> {
  const delivery = await manager
    .getRepository(Delivery)
    .createQueryBuilder('delivery')
    .setLock('pessimistic_write')
    .where('delivery.reservation_id = :reservationId', { reservationId })
    .getOne();

  if (delivery && delivery.status === DeliveryStatus.PICKED_UP) {
    throw new BadRequestException(
      'La livraison est déjà en cours : la réservation ne peut plus être annulée',
    );
  }
}

// Annule la livraison et clôt le paiement de ces réservations
export async function cancelDeliveryAndPayment(
  manager: EntityManager,
  reservationIds: string[],
): Promise<void> {
  if (reservationIds.length === 0) {
    return;
  }

  await manager
    .createQueryBuilder()
    .update(Delivery)
    .set({ status: DeliveryStatus.CANCELLED })
    .where('reservation_id IN (:...ids)', { ids: reservationIds })
    .andWhere('status IN (:...cancellable)', {
      cancellable: [DeliveryStatus.REQUESTED, DeliveryStatus.ASSIGNED],
    })
    .execute();

  // Paiement jamais encaissé : échoué
  await manager
    .createQueryBuilder()
    .update(Payment)
    .set({ status: PaymentStatus.FAILED })
    .where('reservation_id IN (:...ids)', { ids: reservationIds })
    .andWhere('status = :pending', { pending: PaymentStatus.PENDING })
    .execute();

  // Paiement déjà encaissé : à rembourser. Le remboursement réel chez
  // Konnect sera appelé à l'étape paiement par carte.
  await manager
    .createQueryBuilder()
    .update(Payment)
    .set({ status: PaymentStatus.REFUNDED })
    .where('reservation_id IN (:...ids)', { ids: reservationIds })
    .andWhere('status = :paid', { paid: PaymentStatus.PAID })
    .execute();
}