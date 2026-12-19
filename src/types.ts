export type UserRole = 'student' | 'restaurant' | 'admin';

export type FoodCategory =
  | 'Biryani'
  | 'South Indian'
  | 'North Indian'
  | 'Pizza'
  | 'Burgers'
  | 'Rolls'
  | 'Chinese';

export type GroupStage =
  | 'created'
  | 'joining'
  | 'min_achieved'
  | 'locked'
  | 'preparing'
  | 'ready'
  | 'completed'
  | 'expired'
  | 'cancelled';

export type PaymentMethod = 'upi' | 'card' | 'wallet' | 'netbanking' | 'paylater' | 'cash';
export type PaymentStatus = 'pending' | 'paid' | 'refunded' | 'failed';
export type PricingTierKey = 'individual' | 'basic_group' | 'full_group';

export interface DeliveryLocation {
  address: string;
  lat: number;
  lng: number;
  placeId?: string;
  landmark?: string;
}

export interface Campus {
  id: string;
  name: string;
  shortName: string;
  city: string;
  state: string;
  verifiedDomains: string[];
  activeStudentsCount: number;
  isDemo: boolean;
}

export interface Hostel {
  id: string;
  campusId: string;
  name: string;
  code: string;
  pickupPoints: string[];
  studentsCount: number;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  campusId?: string;
  hostelId?: string;
  studentId?: string;
  isVerified: boolean;
  referralCode: string;
  referralCount: number;
  restaurantId?: string;
  phone?: string;
  favourites: string[]; // food item IDs
  deliveryLocation?: DeliveryLocation;
  createdAt: string;
}

export interface Restaurant {
  id: string;
  name: string;
  slug: string;
  cuisine: string[];
  description: string;
  rating: number;
  reviewCount: number;
  deliveryTimeMins: number;
  distanceKm: number;
  image: string;
  commissionRate: number; // e.g., 0.18 (18%)
  allowBasicGroupTier: boolean;
  allowCashOnDelivery: boolean;
  minOrderValue: number;
  minMarginThreshold: number; // e.g., 0.05 (5% minimum platform margin)
  isOpen: boolean;
  isDemo: boolean;
  ownerUserId?: string;
  campusIds: string[];
  address?: string;
  openingHours?: string;
  costForTwo?: string;
  isVegOnly?: boolean;
}

export interface FoodItem {
  id: string;
  restaurantId: string;
  name: string;
  description: string;
  category: FoodCategory;
  isVeg: boolean;
  individualPrice: number;
  basicGroupPrice: number; // 3-4 participants (if allowed)
  groupPrice: number; // 5+ participants (full campus deal)
  costEstimate: number; // restaurant preparation cost estimate
  minGroupSize: number;
  isBestseller: boolean;
  isAvailable: boolean;
  image: string;
  prepTimeMins: number;
  ordersCount: number;
}

export interface CartItem {
  foodItemId: string;
  name: string;
  quantity: number;
  individualPrice: number;
  basicGroupPrice: number;
  groupPrice: number;
  isVeg: boolean;
  category: FoodCategory;
  image: string;
  preferences?: string;
}

export interface GroupParticipant {
  id: string;
  groupOrderId: string;
  userId: string;
  userName: string;
  hostelName: string;
  items: CartItem[];
  notes?: string;
  paymentStatus: PaymentStatus;
  paymentId?: string;
  orderId?: string;
  joinedAt: string;
  paidAmount: number;
  pricingTierAtPayment?: PricingTierKey;
}

export interface GroupPricingTier {
  key: PricingTierKey;
  label: string;
  minParticipants: number;
  maxParticipants: number | null;
  discountPercentLabel: string;
  deliveryShareNote: string;
  unlocked: boolean;
}

export interface GroupOrder {
  id: string;
  code: string;
  title: string;
  campusId: string;
  hostelId: string;
  hostelName: string;
  campusName: string;
  restaurantId: string;
  restaurantName: string;
  restaurantImage: string;
  creatorId: string;
  creatorName: string;
  featuredItemId: string;
  featuredItemName: string;
  featuredImage: string;
  pickupPoint: string;
  deliveryLocation?: DeliveryLocation;
  deliveryOtp?: string;
  otpVerified?: boolean;
  otpVerifiedAt?: string;
  otpVerifiedBy?: string;
  minGroupSize: number;
  basicTierMinSize: number;
  maxGroupSize: number;
  closesAt: string;
  stage: GroupStage;
  activeTier: PricingTierKey;
  participants: GroupParticipant[];
  sampleIndividualPrice: number;
  sampleBasicPrice: number;
  sampleGroupPrice: number;
  allowBasicTier: boolean;
  estimatedSingleDeliveryFee: number;
  estimatedBatchDeliveryCost: number;
  marginViable: boolean;
  estimatedContributionMarginPct: number;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
  isDemo: boolean;
  historyEvents: Array<{
    stage: GroupStage;
    message: string;
    timestamp: string;
  }>;
}

export interface OrderLineItem {
  foodItemId: string;
  name: string;
  quantity: number;
  unitIndividualPrice: number;
  unitAppliedPrice: number;
  lineTotal: number;
  preferences?: string;
}

export interface IndividualOrder {
  id: string;
  orderCode: string;
  userId: string;
  userName: string;
  campusId: string;
  hostelId: string;
  hostelName: string;
  restaurantId: string;
  restaurantName: string;
  groupOrderId?: string;
  groupCode?: string;
  orderType: 'group' | 'individual';
  pricingTier: PricingTierKey;
  items: OrderLineItem[];
  foodSubtotalAtIndividual: number;
  foodSubtotalApplied: number;
  groupDiscount: number;
  packagingFee: number;
  platformFee: number;
  deliveryFeeCharged: number;
  estimatedDeliverySavings: number;
  taxAmount: number;
  finalPayable: number;
  paymentMethod: PaymentMethod;
  paymentDetail?: string;
  paymentStatus: PaymentStatus;
  paymentId?: string;
  stage: GroupStage;
  pickupPoint: string;
  deliveryLocation?: DeliveryLocation;
  pickupOtp: string;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Payment {
  id: string;
  orderId: string;
  userId: string;
  groupOrderId?: string;
  amount: number;
  method: PaymentMethod;
  detail?: string;
  status: PaymentStatus;
  transactionRef: string;
  refundReason?: string;
  isSimulated: boolean;
  createdAt: string;
}

export interface CampusDeal {
  id: string;
  title: string;
  restaurantId: string;
  restaurantName: string;
  campusId: string;
  description: string;
  minGroupSize: number;
  discountText: string;
  exampleItem: string;
  individualPrice: number;
  groupPrice: number;
  image: string;
  validUntil: string;
  isActive: boolean;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'group' | 'payment' | 'deal' | 'status' | 'refund';
  groupOrderId?: string;
  isRead: boolean;
  createdAt: string;
}

export interface AdminPolicyConfig {
  defaultMinGroupSize: number;
  basicTierMinSize: number;
  minContributionMarginPct: number;
  platformFeePerOrder: number;
  packagingFeePerItem: number;
  singleOrderDeliveryCost: number;
  batchDeliveryBaseCost: number;
  batchDeliveryPerExtraOrder: number;
  paymentGatewayRate: number;
  individualDeliveryFeeCharged: number;
  groupDeliveryFeePerStudent: number;
  maxGroupDiscountPct: number;
}

export interface AdminAnalyticsPayload {
  summary: {
    totalParticipatingStudents: number;
    activeCampuses: number;
    totalGroupOrders: number;
    activeGroupOrders: number;
    completedGroupOrders: number;
    grossOrderValue: number;
    averageGroupSize: number;
    averageOrderValue: number;
    groupDealConversionRate: number;
    restaurantRevenue: number;
    platformRevenue: number;
    estimatedDeliveryCostSavings: number;
    estimatedContributionMargin: number;
    estimatedContributionMarginPct: number;
  };
  ordersOverTime: Array<{
    date: string;
    groupOrders: number;
    individualOrders: number;
    gov: number;
    estimatedSavings: number;
  }>;
  ordersByCampus: Array<{
    campusName: string;
    orders: number;
    students: number;
    gov: number;
    avgGroupSize: number;
  }>;
  popularRestaurants: Array<{
    name: string;
    orders: number;
    revenue: number;
    avgGroupSize: number;
    commission: number;
  }>;
  individualVsGroup: Array<{
    metric: string;
    individual: number;
    group: number;
    unit: string;
  }>;
  campusHeatmap: Array<{
    hostel: string;
    campus: string;
    slots: Array<{ hour: string; intensity: number; orders: number }>;
  }>;
  unitEconomicsComparison: {
    individualOrder: {
      aov: number;
      commissionRevenue: number;
      platformFee: number;
      customerDeliveryFee: number;
      deliveryCost: number;
      paymentCost: number;
      netMargin: number;
      marginPct: number;
    };
    groupOrderPerStudent: {
      groupSize: number;
      aov: number;
      commissionRevenue: number;
      platformFee: number;
      customerDeliveryFee: number;
      deliveryCostPerStudent: number;
      paymentCost: number;
      netMargin: number;
      marginPct: number;
      estimatedDeliverySavingsPerStudent: number;
    };
    groupOrderTotal: {
      gov: number;
      totalDeliveryCostIfIndividual: number;
      totalBatchDeliveryCost: number;
      estimatedTotalDeliverySavings: number;
      totalNetMargin: number;
    };
  };
  policy: AdminPolicyConfig;
  disclaimer: string;
}

export interface RestaurantDashboardPayload {
  restaurant: Restaurant;
  items: FoodItem[];
  incomingGroupOrders: GroupOrder[];
  metrics: {
    dailyRevenue: number;
    totalOrders: number;
    activeGroupOrders: number;
    avgGroupSize: number;
    repeatCampusRate: number;
  };
  volumeChart: Array<{
    day: string;
    groupOrders: number;
    individualOrders: number;
    revenue: number;
  }>;
  popularItems: Array<{
    name: string;
    orders: number;
    revenue: number;
    marginPct: number;
  }>;
}
