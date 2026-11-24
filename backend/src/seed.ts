import { hash } from 'bcryptjs';
import dataSource from './data-source';
import { Offer } from './offers/offer.entity';
import { OfferType } from './offers/offer-type.enum';
import { UserRole } from './users/user-role.enum';
import { User } from './users/user.entity';

const SEED_PASSWORD = 'MotDePasse123';

const SEED_EMAILS = {
  merchant: 'merchant.seed@lateplate.tn',
  client: 'client.seed@lateplate.tn',
  courier: 'courier.seed@lateplate.tn',
  admin: 'admin.seed@lateplate.tn',
};

function at(hour: number, dayOffset = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, 0, 0, 0);
  return d;
}

async function seed() {
  await dataSource.initialize();
  console.log('Connecté à la base.');

  const users = dataSource.getRepository(User);

  // 1. Nettoyage : on supprime l'ancien jeu de test (le script est rejouable)
  for (const email of Object.values(SEED_EMAILS)) {
    const old = await users.findOne({ where: { email } });
    if (old) {
      await dataSource.query('DELETE FROM shops WHERE owner_id = $1', [old.id]);
      await users.delete(old.id);
    }
  }
  console.log('Anciennes données de test supprimées.');

  // 2. Les comptes de test (avec un vrai hash bcrypt)
  const passwordHash = await hash(SEED_PASSWORD, 10);

  const merchant = await users.save(
    users.create({
      email: SEED_EMAILS.merchant,
      passwordHash,
      fullName: 'Commerçant Test',
      role: UserRole.MERCHANT,
    }),
  );

  await users.save([
    users.create({
      email: SEED_EMAILS.client,
      passwordHash,
      fullName: 'Client Test',
      role: UserRole.CLIENT,
    }),
    users.create({
      email: SEED_EMAILS.courier,
      passwordHash,
      fullName: 'Livreur Test',
      role: UserRole.COURIER,
    }),
    users.create({
      email: SEED_EMAILS.admin,
      passwordHash,
      fullName: 'Admin Test',
      role: UserRole.ADMIN,
    }),
  ]);

  // 3. Des commerces (SQL direct pour la colonne GPS)
  const shopsData = [
    { name: 'Boulangerie El Medina', category: 'bakery', address: 'Rue de la Kasbah, Tunis', lng: 10.1658, lat: 36.7986 },
    { name: 'Pâtisserie La Marsa', category: 'pastry', address: 'Avenue Habib Bourguiba, La Marsa', lng: 10.3247, lat: 36.8782 },
    { name: 'Restaurant Dar Zarrouk', category: 'restaurant', address: 'Rue Hédi Chaker, Tunis', lng: 10.1815, lat: 36.8065 },
  ];

  const shopIds: string[] = [];
  for (const s of shopsData) {
    const rows = await dataSource.query(
      `INSERT INTO shops (owner_id, name, category, address, location)
       VALUES ($1, $2, $3, $4, ST_SetSRID(ST_MakePoint($5, $6), 4326)::geography)
       RETURNING id`,
      [merchant.id, s.name, s.category, s.address, s.lng, s.lat],
    );
    shopIds.push(rows[0].id);
  }

  // 4. Des offres
  const offers = dataSource.getRepository(Offer);
  const offersData = [
    { shop: 0, type: OfferType.SURPRISE_BASKET, title: 'Panier surprise boulangerie', description: 'Pains et viennoiseries de la journée', discountedPrice: '3.000', originalPrice: '9.000', quantity: 5, start: 18, end: 19, diet: 'vegetarian' },
    { shop: 0, type: OfferType.PRODUCT, title: 'Baguettes du jour (lot de 3)', description: 'Baguettes invendues, encore fraîches', discountedPrice: '1.500', originalPrice: '3.000', quantity: 8, start: 19, end: 20, diet: 'vegan' },
    { shop: 1, type: OfferType.SURPRISE_BASKET, title: 'Panier pâtisseries orientales', description: 'Assortiment de makroudh et baklawa', discountedPrice: '6.000', originalPrice: '18.000', quantity: 4, start: 17, end: 18, diet: 'vegetarian' },
    { shop: 1, type: OfferType.PRODUCT, title: 'Cake au citron', description: 'Cake entier à récupérer ce soir', discountedPrice: '4.000', originalPrice: '10.000', quantity: 3, start: 18, end: 19, diet: null },
    { shop: 2, type: OfferType.SURPRISE_BASKET, title: 'Panier repas du soir', description: 'Plat du jour et accompagnements', discountedPrice: '8.000', originalPrice: '25.000', quantity: 6, start: 21, end: 22, diet: 'halal' },
    { shop: 2, type: OfferType.PRODUCT, title: 'Brik et salade (menu)', description: 'Menu complet entrée + plat', discountedPrice: '7.000', originalPrice: '16.000', quantity: 5, start: 20, end: 21, diet: 'halal' },
  ];

  for (const o of offersData) {
    await offers.save(
      offers.create({
        shop: { id: shopIds[o.shop] },
        type: o.type,
        title: o.title,
        description: o.description,
        discountedPrice: o.discountedPrice,
        originalPrice: o.originalPrice,
        quantityAvailable: o.quantity,
        pickupStart: at(o.start),
        pickupEnd: at(o.end),
        diet: o.diet,
      }),
    );
  }

  console.log(
    `Seed terminé : 4 comptes, ${shopIds.length} commerces, ${offersData.length} offres.`,
  );
  console.log(`Comptes de test (mot de passe : ${SEED_PASSWORD}) :`);
  for (const [role, email] of Object.entries(SEED_EMAILS)) {
    console.log(`  - ${role}: ${email}`);
  }
  await dataSource.destroy();
}

seed().catch(async (err) => {
  console.error('Erreur pendant le seed :', err);
  if (dataSource.isInitialized) await dataSource.destroy();
  process.exit(1);
});