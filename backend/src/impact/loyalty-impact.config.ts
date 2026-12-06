/** All tunable loyalty and impact values live here. */
export const LOYALTY_CONFIG = {
  pointsPerTndPaid: 10,
  surpriseBasketBonus: 20,
  firstCompletedReservationBonus: 50,
  threeWeekStreakBonus: 30,
  streakWeeksForBonus: 3,
  redemptionPoints: 500,
  redemptionDiscountTnd: 2,
  historyLimit: 20,
  estimateMaxQuantity: 100,
  levels: [
    { name: 'Bronze', minimumPoints: 0 },
    { name: 'Silver', minimumPoints: 500 },
    { name: 'Gold', minimumPoints: 1500 },
  ],
} as const;

export const IMPACT_CONFIG = {
  // WRAP gives a 420 g meal equivalent. FAO's global footprint ratios are
  // converted to approximate factors per kg (3.3/1.3 t CO2e and 250 km3/1.3 Gt).
  averageKgFoodPerMeal: 0.42,
  kgCo2ePerKgFoodWasted: 2.54,
  litersWaterPerKgFood: 192,
  monthsShown: 6,
  fourWeekStreak: 4,
  tenMealsBadge: 10,
  fiftyMealsBadge: 50,
  decimalPlaces: 1,
  moneyDecimalPlaces: 2,
  sources: [
    {
      name: 'WRAP, Annual Survey of Redistribution Organisations (2023): meal equivalent uses an average meal weight of 420 g.',
      url: 'https://data.wrap.ngo/story/redistribution-2023',
    },
    {
      name: 'FAO, Food Wastage Footprint: 1.3 billion tonnes of food waste and 3.3 billion tonnes CO2e; 250 km3 of water.',
      url: 'https://www.fao.org/newsroom/detail/Urgent-collaboration-required-on-food-wastage/en',
    },
  ],
} as const;
