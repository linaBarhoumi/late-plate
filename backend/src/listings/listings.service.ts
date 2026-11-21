import { Injectable } from '@nestjs/common';
import { Listing } from './listing.interface';

@Injectable()
export class ListingsService {
  private readonly listings: Listing[] = [
    {
      id: '1',
      title: 'Panier surprise boulangerie',
      description: 'Assortiment de pains, viennoiseries et pâtisseries du jour.',
      price: 5.5,
      originalPrice: 15,
      pickupTime: 'Aujourd’hui 18:30 - 19:30',
      location: 'Boulangerie El Baraka, Lac 1, Tunis',
    },
    {
      id:'2',
      title: 'Plateau de pâtisseries orientales',
      description: 'Makroud, baklawa et kaak warka invendus de la journée.',
      price: 8,
      originalPrice: 22,
      pickupTime: 'Aujourd’hui 19:00 - 20:00',
      location: 'Pâtisserie Ben Yedder, La Marsa',
    },
    {
      id: '3',
      title: 'Menu du jour restaurant',
      description: 'Plat tunisien complet (couscous ou ojja) avec dessert.',
      price: 9.5,
      originalPrice: 24,
      pickupTime: 'Aujourd’hui 21:30 - 22:00',
      location: 'Restaurant Dar Zarrouk, Sidi Bou Saïd',
    },
    {
      id: '4',
      title: 'Panier fruits et légumes',
      description: 'Fruits et légumes de saison un peu mûrs, à consommer vite.',
      price: 6,
      originalPrice: 14,
      pickupTime: 'Demain 12:00 - 13:00',
      location: 'Épicerie Fraîcheur, Ariana',
    },
    {
      id: '5',
      title: 'Lot de produits laitiers',
      description: 'Yaourts, fromages et lait proches de la date limite.',
      price: 7,
      originalPrice: 18,
      pickupTime: 'Aujourd’hui 20:00 - 21:00',
      location: 'Supermarché Centre Ville, Tunis',
    },
  ];

  findAll(): Listing[] {
    return this.listings;
  }
}