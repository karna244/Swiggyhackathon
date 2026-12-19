import mongoose, { Schema } from 'mongoose';

/**
 * MongoDB / Mongoose schemas for Swiggy CampusBite.
 * These models define the full relational reference structure, validation rules,
 * indexes, and timestamps for production MongoDB deployments (via MONGODB_URI).
 */

const CampusSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    shortName: { type: String, required: true, trim: true },
    city: { type: String, required: true, index: true },
    state: { type: String, required: true },
    verifiedDomains: [{ type: String, lowercase: true, trim: true }],
    activeStudentsCount: { type: Number, default: 0, min: 0 },
    isDemo: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const HostelSchema = new Schema(
  {
    campusId: { type: Schema.Types.ObjectId, ref: 'Campus', required: true, index: true },
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    pickupPoints: [{ type: String, required: true }],
    studentsCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);
HostelSchema.index({ campusId: 1, code: 1 }, { unique: true });

const UserSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['student', 'restaurant', 'admin'], default: 'student', index: true },
    campusId: { type: Schema.Types.ObjectId, ref: 'Campus' },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel' },
    studentId: { type: String, trim: true },
    isVerified: { type: Boolean, default: false },
    referralCode: { type: String, required: true, unique: true, uppercase: true },
    referralCount: { type: Number, default: 0, min: 0 },
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant' },
    phone: { type: String, trim: true },
    favourites: [{ type: Schema.Types.ObjectId, ref: 'FoodItem' }],
  },
  { timestamps: true }
);

const RestaurantSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true },
    cuisine: [{ type: String, required: true }],
    description: { type: String, required: true },
    rating: { type: Number, default: 4.2, min: 1, max: 5 },
    reviewCount: { type: Number, default: 0 },
    deliveryTimeMins: { type: Number, default: 30, min: 10 },
    distanceKm: { type: Number, default: 2.0, min: 0.2 },
    image: { type: String, required: true },
    commissionRate: { type: Number, default: 0.18, min: 0.05, max: 0.35 },
    allowBasicGroupTier: { type: Boolean, default: true },
    allowCashOnDelivery: { type: Boolean, default: true },
    minOrderValue: { type: Number, default: 99, min: 0 },
    minMarginThreshold: { type: Number, default: 0.05, min: 0 },
    isOpen: { type: Boolean, default: true },
    isDemo: { type: Boolean, default: true },
    ownerUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    campusIds: [{ type: Schema.Types.ObjectId, ref: 'Campus' }],
    address: { type: String },
    openingHours: { type: String },
    costForTwo: { type: String },
    isVegOnly: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const FoodItemSchema = new Schema(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    category: {
      type: String,
      enum: ['Biryani', 'South Indian', 'North Indian', 'Pizza', 'Burgers', 'Rolls', 'Chinese'],
      required: true,
      index: true,
    },
    isVeg: { type: Boolean, default: true },
    individualPrice: { type: Number, required: true, min: 1 },
    basicGroupPrice: { type: Number, required: true, min: 1 },
    groupPrice: { type: Number, required: true, min: 1 },
    costEstimate: { type: Number, required: true, min: 1 },
    minGroupSize: { type: Number, default: 5, min: 2, max: 50 },
    isBestseller: { type: Boolean, default: false },
    isAvailable: { type: Boolean, default: true },
    image: { type: String, required: true },
    prepTimeMins: { type: Number, default: 18 },
    ordersCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const GroupOrderSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, index: true },
    title: { type: String, required: true, trim: true },
    campusId: { type: Schema.Types.ObjectId, ref: 'Campus', required: true, index: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    creatorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    featuredItemId: { type: Schema.Types.ObjectId, ref: 'FoodItem', required: true },
    pickupPoint: { type: String, required: true },
    deliveryOtp: { type: String, trim: true },
    otpVerified: { type: Boolean, default: false },
    otpVerifiedAt: { type: Date },
    otpVerifiedBy: { type: String },
    minGroupSize: { type: Number, required: true, default: 5, min: 2, max: 50 },
    basicTierMinSize: { type: Number, default: 3, min: 2 },
    maxGroupSize: { type: Number, required: true, min: 2, max: 100 },
    closesAt: { type: Date, required: true, index: true },
    stage: {
      type: String,
      enum: ['created', 'joining', 'min_achieved', 'locked', 'preparing', 'ready', 'completed', 'expired', 'cancelled'],
      default: 'joining',
      index: true,
    },
    activeTier: { type: String, enum: ['individual', 'basic_group', 'full_group'], default: 'individual' },
    marginViable: { type: Boolean, default: true },
    estimatedContributionMarginPct: { type: Number, default: 0 },
    rejectionReason: { type: String },
    isDemo: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const GroupParticipantSchema = new Schema(
  {
    groupOrderId: { type: Schema.Types.ObjectId, ref: 'GroupOrder', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    items: [
      {
        foodItemId: { type: Schema.Types.ObjectId, ref: 'FoodItem', required: true },
        name: { type: String, required: true },
        quantity: { type: Number, required: true, min: 1 },
        individualPrice: { type: Number, required: true },
        basicGroupPrice: { type: Number, required: true },
        groupPrice: { type: Number, required: true },
        preferences: { type: String },
      },
    ],
    notes: { type: String },
    paymentStatus: { type: String, enum: ['pending', 'paid', 'refunded', 'failed'], default: 'pending' },
    paidAmount: { type: Number, default: 0 },
    orderId: { type: Schema.Types.ObjectId, ref: 'IndividualOrder' },
    paymentId: { type: Schema.Types.ObjectId, ref: 'Payment' },
  },
  { timestamps: true }
);
// Prevent a student from joining the same group multiple times
GroupParticipantSchema.index({ groupOrderId: 1, userId: 1 }, { unique: true });

const IndividualOrderSchema = new Schema(
  {
    orderCode: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    campusId: { type: Schema.Types.ObjectId, ref: 'Campus', required: true },
    hostelId: { type: Schema.Types.ObjectId, ref: 'Hostel', required: true },
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    groupOrderId: { type: Schema.Types.ObjectId, ref: 'GroupOrder', index: true },
    orderType: { type: String, enum: ['group', 'individual'], required: true, index: true },
    pricingTier: { type: String, enum: ['individual', 'basic_group', 'full_group'], required: true },
    items: [
      {
        foodItemId: { type: Schema.Types.ObjectId, ref: 'FoodItem', required: true },
        name: { type: String, required: true },
        quantity: { type: Number, required: true, min: 1 },
        unitIndividualPrice: { type: Number, required: true },
        unitAppliedPrice: { type: Number, required: true },
        lineTotal: { type: Number, required: true },
        preferences: { type: String },
      },
    ],
    foodSubtotalAtIndividual: { type: Number, required: true },
    foodSubtotalApplied: { type: Number, required: true },
    groupDiscount: { type: Number, default: 0 },
    packagingFee: { type: Number, default: 0 },
    platformFee: { type: Number, default: 0 },
    deliveryFeeCharged: { type: Number, required: true },
    estimatedDeliverySavings: { type: Number, default: 0 },
    taxAmount: { type: Number, default: 0 },
    finalPayable: { type: Number, required: true },
    paymentMethod: { type: String, enum: ['upi', 'card', 'wallet', 'netbanking', 'paylater', 'cash'], required: true },
    paymentStatus: { type: String, enum: ['pending', 'paid', 'refunded', 'failed'], default: 'pending' },
    stage: {
      type: String,
      enum: ['created', 'joining', 'min_achieved', 'locked', 'preparing', 'ready', 'completed', 'expired', 'cancelled'],
      default: 'joining',
    },
    pickupPoint: { type: String, required: true },
    pickupOtp: { type: String, required: true },
    isDemo: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const PaymentSchema = new Schema(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'IndividualOrder', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    groupOrderId: { type: Schema.Types.ObjectId, ref: 'GroupOrder' },
    amount: { type: Number, required: true, min: 0 },
    method: { type: String, enum: ['upi', 'card', 'wallet', 'netbanking', 'paylater', 'cash'], required: true },
    status: { type: String, enum: ['pending', 'paid', 'refunded', 'failed'], default: 'pending' },
    transactionRef: { type: String, required: true, unique: true },
    refundReason: { type: String },
    isSimulated: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const CampusDealSchema = new Schema(
  {
    title: { type: String, required: true },
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    campusId: { type: Schema.Types.ObjectId, ref: 'Campus', required: true, index: true },
    description: { type: String, required: true },
    minGroupSize: { type: Number, required: true, min: 2 },
    discountText: { type: String, required: true },
    exampleItem: { type: String, required: true },
    individualPrice: { type: Number, required: true },
    groupPrice: { type: Number, required: true },
    image: { type: String, required: true },
    validUntil: { type: Date, required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const NotificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    type: { type: String, enum: ['group', 'payment', 'deal', 'status', 'refund'], default: 'group' },
    groupOrderId: { type: Schema.Types.ObjectId, ref: 'GroupOrder' },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const CampusModel = mongoose.models.Campus || mongoose.model('Campus', CampusSchema);
export const HostelModel = mongoose.models.Hostel || mongoose.model('Hostel', HostelSchema);
export const UserModel = mongoose.models.User || mongoose.model('User', UserSchema);
export const RestaurantModel = mongoose.models.Restaurant || mongoose.model('Restaurant', RestaurantSchema);
export const FoodItemModel = mongoose.models.FoodItem || mongoose.model('FoodItem', FoodItemSchema);
export const GroupOrderModel = mongoose.models.GroupOrder || mongoose.model('GroupOrder', GroupOrderSchema);
export const GroupParticipantModel = mongoose.models.GroupParticipant || mongoose.model('GroupParticipant', GroupParticipantSchema);
export const IndividualOrderModel = mongoose.models.IndividualOrder || mongoose.model('IndividualOrder', IndividualOrderSchema);
export const PaymentModel = mongoose.models.Payment || mongoose.model('Payment', PaymentSchema);
export const CampusDealModel = mongoose.models.CampusDeal || mongoose.model('CampusDeal', CampusDealSchema);
export const NotificationModel = mongoose.models.Notification || mongoose.model('Notification', NotificationSchema);
