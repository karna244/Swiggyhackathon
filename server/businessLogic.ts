import type {
  AdminPolicyConfig,
  CartItem,
  FoodItem,
  GroupOrder,
  PricingTierKey,
  Restaurant,
} from '../src/types';

export const DEFAULT_POLICY: AdminPolicyConfig = {
  defaultMinGroupSize: 5,
  basicTierMinSize: 3,
  minContributionMarginPct: 4, // Never allow negative or below 4% estimated platform margin
  platformFeePerOrder: 6,
  packagingFeePerItem: 6,
  singleOrderDeliveryCost: 42, // estimated real cost per solo rider trip
  batchDeliveryBaseCost: 48, // base rider trip cost to hostel drop point
  batchDeliveryPerExtraOrder: 3.5, // incremental handling cost per extra parcel in batch
  paymentGatewayRate: 0.018, // 1.8% gateway fee
  individualDeliveryFeeCharged: 35,
  groupDeliveryFeePerStudent: 9,
  maxGroupDiscountPct: 35, // guard against unlimited discounts
};

/**
 * Determine active pricing tier strictly based on participant count,
 * restaurant rules, and margin eligibility.
 */
export function resolvePricingTier(
  participantCount: number,
  minGroupSize: number,
  basicTierMinSize: number,
  allowBasicTier: boolean,
  marginViable: boolean
): PricingTierKey {
  if (!marginViable) return 'individual';
  if (participantCount >= minGroupSize) return 'full_group';
  if (allowBasicTier && participantCount >= basicTierMinSize) return 'basic_group';
  return 'individual';
}

export function getBatchDeliveryCost(groupSize: number, policy: AdminPolicyConfig): number {
  if (groupSize <= 1) return policy.singleOrderDeliveryCost;
  return round2(policy.batchDeliveryBaseCost + (groupSize - 1) * policy.batchDeliveryPerExtraOrder);
}

export function getUnitPriceForTier(
  item: Pick<CartItem | FoodItem, 'individualPrice' | 'basicGroupPrice' | 'groupPrice'>,
  tier: PricingTierKey
): number {
  if (tier === 'full_group') return item.groupPrice;
  if (tier === 'basic_group') return item.basicGroupPrice;
  return item.individualPrice;
}

export interface OrderChargeBreakdown {
  pricingTier: PricingTierKey;
  foodSubtotalAtIndividual: number;
  foodSubtotalApplied: number;
  groupDiscount: number;
  packagingFee: number;
  platformFee: number;
  deliveryFeeCharged: number;
  estimatedDeliverySavings: number;
  taxAmount: number;
  finalPayable: number;
}

export function calculateStudentOrderCharges(
  items: CartItem[],
  orderType: 'group' | 'individual',
  tier: PricingTierKey,
  policy: AdminPolicyConfig
): OrderChargeBreakdown {
  // CRITICAL BUSINESS RULE: Individual orders NEVER receive CampusBite group discounts.
  const effectiveTier: PricingTierKey = orderType === 'individual' ? 'individual' : tier;

  const foodSubtotalAtIndividual = round2(
    items.reduce((sum, i) => sum + i.individualPrice * i.quantity, 0)
  );
  const foodSubtotalApplied = round2(
    items.reduce((sum, i) => sum + getUnitPriceForTier(i, effectiveTier) * i.quantity, 0)
  );
  const groupDiscount = round2(Math.max(0, foodSubtotalAtIndividual - foodSubtotalApplied));

  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);
  const packagingFee = round2(itemCount * policy.packagingFeePerItem);
  const platformFee = policy.platformFeePerOrder;

  const isGroupDiscounted = orderType === 'group' && effectiveTier !== 'individual';
  const deliveryFeeCharged =
    effectiveTier === 'full_group'
      ? policy.groupDeliveryFeePerStudent
      : effectiveTier === 'basic_group'
        ? Math.round((policy.individualDeliveryFeeCharged + policy.groupDeliveryFeePerStudent) / 2)
        : policy.individualDeliveryFeeCharged;

  const estimatedDeliverySavings = isGroupDiscounted
    ? round2(Math.max(0, policy.individualDeliveryFeeCharged - deliveryFeeCharged))
    : 0;

  const taxAmount = round2((foodSubtotalApplied + packagingFee) * 0.05);
  const finalPayable = round2(
    foodSubtotalApplied + packagingFee + platformFee + deliveryFeeCharged + taxAmount
  );

  return {
    pricingTier: effectiveTier,
    foodSubtotalAtIndividual,
    foodSubtotalApplied,
    groupDiscount,
    packagingFee,
    platformFee,
    deliveryFeeCharged,
    estimatedDeliverySavings,
    taxAmount,
    finalPayable,
  };
}

/**
 * Validate whether a food item's group price is economically viable for both
 * the restaurant and Swiggy platform margin threshold.
 */
export function evaluateDealMargin(
  item: {
    individualPrice: number;
    groupPrice: number;
    basicGroupPrice: number;
    costEstimate: number;
    minGroupSize: number;
  },
  restaurant: Pick<Restaurant, 'commissionRate' | 'minMarginThreshold'>,
  policy: AdminPolicyConfig
): {
  viable: boolean;
  discountPct: number;
  restaurantMarginPct: number;
  platformMarginPct: number;
  platformMarginPerOrder: number;
  deliveryCostPerStudent: number;
  reason?: string;
} {
  const discountPct = round2(((item.individualPrice - item.groupPrice) / item.individualPrice) * 100);
  const netRestaurantProceeds = item.groupPrice * (1 - restaurant.commissionRate);
  const restaurantMarginPct = round2(
    ((netRestaurantProceeds - item.costEstimate) / item.groupPrice) * 100
  );

  const batchCost = getBatchDeliveryCost(item.minGroupSize, policy);
  const deliveryCostPerStudent = round2(batchCost / Math.max(1, item.minGroupSize));

  const commissionRev = item.groupPrice * restaurant.commissionRate;
  const totalRevenue = commissionRev + policy.platformFeePerOrder + policy.groupDeliveryFeePerStudent;
  const paymentCost = (item.groupPrice + policy.groupDeliveryFeePerStudent + policy.platformFeePerOrder) * policy.paymentGatewayRate;
  const platformMarginPerOrder = round2(totalRevenue - deliveryCostPerStudent - paymentCost);
  const platformMarginPct = round2((platformMarginPerOrder / Math.max(1, item.groupPrice)) * 100);

  const requiredMinPct = Math.max(policy.minContributionMarginPct, restaurant.minMarginThreshold * 100);

  if (discountPct > policy.maxGroupDiscountPct) {
    return {
      viable: false,
      discountPct,
      restaurantMarginPct,
      platformMarginPct,
      platformMarginPerOrder,
      deliveryCostPerStudent,
      reason: `Discount (${discountPct}%) exceeds CampusBite cap of ${policy.maxGroupDiscountPct}%.`,
    };
  }

  if (item.groupPrice > item.basicGroupPrice || item.basicGroupPrice > item.individualPrice) {
    return {
      viable: false,
      discountPct,
      restaurantMarginPct,
      platformMarginPct,
      platformMarginPerOrder,
      deliveryCostPerStudent,
      reason: 'Pricing must follow: Group Price <= Basic Group Price <= Individual Price.',
    };
  }

  if (platformMarginPct < requiredMinPct) {
    return {
      viable: false,
      discountPct,
      restaurantMarginPct,
      platformMarginPct,
      platformMarginPerOrder,
      deliveryCostPerStudent,
      reason: `Estimated platform contribution margin (${platformMarginPct}%) is below the ${requiredMinPct}% threshold.`,
    };
  }

  if (restaurantMarginPct < 5) {
    return {
      viable: false,
      discountPct,
      restaurantMarginPct,
      platformMarginPct,
      platformMarginPerOrder,
      deliveryCostPerStudent,
      reason: `Estimated restaurant margin (${restaurantMarginPct}%) is too thin to sustain reliably.`,
    };
  }

  return {
    viable: true,
    discountPct,
    restaurantMarginPct,
    platformMarginPct,
    platformMarginPerOrder,
    deliveryCostPerStudent,
  };
}

export function evaluateGroupMargin(
  group: Pick<GroupOrder, 'sampleGroupPrice' | 'minGroupSize' | 'participants'>,
  restaurant: Pick<Restaurant, 'commissionRate' | 'minMarginThreshold'>,
  policy: AdminPolicyConfig
): { viable: boolean; marginPct: number } {
  const effectiveSize = Math.max(group.participants.length, group.minGroupSize);
  const avgPrice = group.sampleGroupPrice;
  const batchCost = getBatchDeliveryCost(effectiveSize, policy);
  const deliveryCostPerStudent = batchCost / Math.max(1, effectiveSize);
  const commissionRev = avgPrice * restaurant.commissionRate;
  const paymentCost = (avgPrice + policy.platformFeePerOrder + policy.groupDeliveryFeePerStudent) * policy.paymentGatewayRate;
  const totalRev = commissionRev + policy.platformFeePerOrder + policy.groupDeliveryFeePerStudent;
  const margin = totalRev - deliveryCostPerStudent - paymentCost;
  const marginPct = round2((margin / Math.max(1, avgPrice)) * 100);
  const requiredMin = Math.max(policy.minContributionMarginPct, restaurant.minMarginThreshold * 100);
  return { viable: marginPct >= requiredMin, marginPct };
}

export function calculateUnitEconomicsComparison(
  policy: AdminPolicyConfig,
  sampleIndividualAov = 149,
  sampleGroupAov = 109,
  groupSize = 10,
  commissionRate = 0.18
) {
  const indCommission = round2(sampleIndividualAov * commissionRate);
  const indPaymentCost = round2(
    (sampleIndividualAov + policy.platformFeePerOrder + policy.individualDeliveryFeeCharged) *
      policy.paymentGatewayRate
  );
  const indMargin = round2(
    indCommission +
      policy.platformFeePerOrder +
      policy.individualDeliveryFeeCharged -
      policy.singleOrderDeliveryCost -
      indPaymentCost
  );

  const batchCost = getBatchDeliveryCost(groupSize, policy);
  const batchCostPerStudent = round2(batchCost / groupSize);
  const grpCommission = round2(sampleGroupAov * commissionRate);
  const grpPaymentCost = round2(
    (sampleGroupAov + policy.platformFeePerOrder + policy.groupDeliveryFeePerStudent) *
      policy.paymentGatewayRate
  );
  const grpMargin = round2(
    grpCommission +
      policy.platformFeePerOrder +
      policy.groupDeliveryFeePerStudent -
      batchCostPerStudent -
      grpPaymentCost
  );

  const totalDeliveryIfIndividual = round2(policy.singleOrderDeliveryCost * groupSize);

  return {
    individualOrder: {
      aov: sampleIndividualAov,
      commissionRevenue: indCommission,
      platformFee: policy.platformFeePerOrder,
      customerDeliveryFee: policy.individualDeliveryFeeCharged,
      deliveryCost: policy.singleOrderDeliveryCost,
      paymentCost: indPaymentCost,
      netMargin: indMargin,
      marginPct: round2((indMargin / sampleIndividualAov) * 100),
    },
    groupOrderPerStudent: {
      groupSize,
      aov: sampleGroupAov,
      commissionRevenue: grpCommission,
      platformFee: policy.platformFeePerOrder,
      customerDeliveryFee: policy.groupDeliveryFeePerStudent,
      deliveryCostPerStudent: batchCostPerStudent,
      paymentCost: grpPaymentCost,
      netMargin: grpMargin,
      marginPct: round2((grpMargin / sampleGroupAov) * 100),
      estimatedDeliverySavingsPerStudent: round2(policy.singleOrderDeliveryCost - batchCostPerStudent),
    },
    groupOrderTotal: {
      gov: round2(sampleGroupAov * groupSize),
      totalDeliveryCostIfIndividual: totalDeliveryIfIndividual,
      totalBatchDeliveryCost: batchCost,
      estimatedTotalDeliverySavings: round2(totalDeliveryIfIndividual - batchCost),
      totalNetMargin: round2(grpMargin * groupSize),
    },
  };
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
