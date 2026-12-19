import 'dotenv/config';
import mongoose from 'mongoose';
import { buildSeedData } from './seedData';
import {
  CampusModel,
  HostelModel,
  UserModel,
  RestaurantModel,
  FoodItemModel,
  GroupOrderModel,
  IndividualOrderModel,
  CampusDealModel,
} from './models/schemas';

/**
 * Standalone MongoDB seeding script.
 * Usage: MONGODB_URI="mongodb://127.0.0.1:27017/campusbite" npx tsx server/seed.ts
 */
async function seedMongo() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI is not set. Set MONGODB_URI in your environment to seed MongoDB.');
    process.exit(1);
  }

  await mongoose.connect(uri);
  console.log('Connected to MongoDB');

  const seed = buildSeedData();

  await Promise.all([
    CampusModel.deleteMany({}),
    HostelModel.deleteMany({}),
    UserModel.deleteMany({}),
    RestaurantModel.deleteMany({}),
    FoodItemModel.deleteMany({}),
    GroupOrderModel.deleteMany({}),
    IndividualOrderModel.deleteMany({}),
    CampusDealModel.deleteMany({}),
  ]);

  const campusMap = new Map<string, unknown>();
  for (const c of seed.campuses) {
    const doc = await CampusModel.create({
      name: c.name,
      shortName: c.shortName,
      city: c.city,
      state: c.state,
      verifiedDomains: c.verifiedDomains,
      activeStudentsCount: c.activeStudentsCount,
      isDemo: true,
    });
    campusMap.set(c.id, doc._id);
  }

  const hostelMap = new Map<string, unknown>();
  for (const h of seed.hostels) {
    const doc = await HostelModel.create({
      campusId: campusMap.get(h.campusId),
      name: h.name,
      code: h.code,
      pickupPoints: h.pickupPoints,
      studentsCount: h.studentsCount,
    });
    hostelMap.set(h.id, doc._id);
  }

  const restMap = new Map<string, unknown>();
  for (const r of seed.restaurants) {
    const doc = await RestaurantModel.create({
      name: r.name,
      slug: r.slug,
      cuisine: r.cuisine,
      description: r.description,
      rating: r.rating,
      reviewCount: r.reviewCount,
      deliveryTimeMins: r.deliveryTimeMins,
      distanceKm: r.distanceKm,
      image: r.image,
      commissionRate: r.commissionRate,
      allowBasicGroupTier: r.allowBasicGroupTier,
      allowCashOnDelivery: r.allowCashOnDelivery,
      minOrderValue: r.minOrderValue,
      minMarginThreshold: r.minMarginThreshold,
      isOpen: r.isOpen,
      isDemo: true,
      campusIds: r.campusIds.map((id) => campusMap.get(id)),
    });
    restMap.set(r.id, doc._id);
  }

  for (const u of seed.users) {
    await UserModel.create({
      name: u.name,
      email: u.email,
      passwordHash: u.passwordHash,
      role: u.role,
      campusId: u.campusId ? campusMap.get(u.campusId) : undefined,
      hostelId: u.hostelId ? hostelMap.get(u.hostelId) : undefined,
      studentId: u.studentId,
      isVerified: u.isVerified,
      referralCode: u.referralCode,
      referralCount: u.referralCount,
      restaurantId: u.restaurantId ? restMap.get(u.restaurantId) : undefined,
      phone: u.phone,
    });
  }

  for (const item of seed.foodItems) {
    await FoodItemModel.create({
      restaurantId: restMap.get(item.restaurantId),
      name: item.name,
      description: item.description,
      category: item.category,
      isVeg: item.isVeg,
      individualPrice: item.individualPrice,
      basicGroupPrice: item.basicGroupPrice,
      groupPrice: item.groupPrice,
      costEstimate: item.costEstimate,
      minGroupSize: item.minGroupSize,
      isBestseller: item.isBestseller,
      isAvailable: item.isAvailable,
      image: item.image,
      prepTimeMins: item.prepTimeMins,
      ordersCount: item.ordersCount,
    });
  }

  console.log(
    `Seeded MongoDB: ${seed.campuses.length} campuses, ${seed.hostels.length} hostels, ${seed.users.length} users, ${seed.restaurants.length} restaurants, ${seed.foodItems.length} food items.`
  );
  await mongoose.disconnect();
}

seedMongo().catch((err) => {
  console.error(err);
  process.exit(1);
});
