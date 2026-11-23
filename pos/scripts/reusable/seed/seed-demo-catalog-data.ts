import type { UomLevel } from "@/lib/company/sales/sales-types";

export const unsplashImg = (photoId: string, w = 640): string =>
  `https://images.unsplash.com/photo-${photoId}?auto=format&fit=crop&w=${w}&q=76&fm=jpg`;

export const FALLBACK_PRODUCT_IMG = unsplashImg("1542838132-92c53300491e", 600);
export const FALLBACK_SHOP_IMG = unsplashImg("1604719312566-8912e9227c6a", 600);
export const FALLBACK_AVATAR_IMG = unsplashImg("1507003211169-0a1dd7228f2d", 480);
export const FALLBACK_DOC_IMG = unsplashImg("1554224155-6726b3ff858f", 700);

export const SPECIAL_MEDIA_URLS = {
  companyLogo: [unsplashImg("1586528116311-ad8dd3c8310d", 480), FALLBACK_SHOP_IMG],
  chequeScanA: [unsplashImg("1554224155-6726b3ff858f", 720), FALLBACK_DOC_IMG],
  chequeScanB: [unsplashImg("1450101499163-c8848c66ca85", 720), FALLBACK_DOC_IMG],
  epodSignature: [unsplashImg("1566576912321-d58ddd7a6088", 640), FALLBACK_DOC_IMG],
  claimDamage: [unsplashImg("1607166452427-7e4477079cb9", 640), FALLBACK_PRODUCT_IMG],
} as const;

export interface DemoProductSpec {
  productName: string;
  categoryName: string;
  brandName: string;
  baseUom: UomLevel;
  barcode: string;
  mrp: string;
  wholesale: string;
  cost: string;
  trackExpiry: boolean;
  policyDays: number;
  boxFactor?: string;
  cartonFactor?: string;
  isReturnable?: boolean;
  imageUrls: readonly string[];
  batches: Array<{
    lot: string;
    qty: string;
    daysLeft: number | null;
    clearance?: string;
    shortDecision?: "NORMAL" | "ACCEPT_SALEABLE";
  }>;
}

export const DEMO_PRODUCTS: readonly DemoProductSpec[] = [
  {
    productName: "Dalda Fortified Cooking Oil 1L Pouch",
    categoryName: "Cooking Oil", brandName: "Dalda Foods", baseUom: "PIECE",
    barcode: "8961014002001", mrp: "540.00", wholesale: "495.00", cost: "460.00",
    trackExpiry: true, policyDays: 90, cartonFactor: "12",
    imageUrls: [unsplashImg("1474979266404-7eaacbcd87c5"), FALLBACK_PRODUCT_IMG],
    batches: [{ lot: "LOT-DLD-260", qty: "240", daysLeft: 260 }],
  },
  {
    productName: "Olper's Full Cream Milk 1000ml",
    categoryName: "Dairy", brandName: "Engro Foods", baseUom: "PIECE",
    barcode: "8964000122002", mrp: "280.00", wholesale: "258.00", cost: "235.00",
    trackExpiry: true, policyDays: 90, cartonFactor: "12",
    imageUrls: [unsplashImg("1563636619-e9143da7973b"), FALLBACK_PRODUCT_IMG],
    batches: [
      { lot: "LOT-OLP-S18", qty: "48", daysLeft: 18, clearance: "245.00", shortDecision: "ACCEPT_SALEABLE" },
      { lot: "LOT-OLP-L190", qty: "220", daysLeft: 190 },
    ],
  },
  {
    productName: "Tapal Danedar Black Tea 450g Pack",
    categoryName: "Beverages", brandName: "Tapal Tea", baseUom: "PIECE",
    barcode: "8961002341003", mrp: "720.00", wholesale: "675.00", cost: "620.00",
    trackExpiry: true, policyDays: 90, boxFactor: "6", cartonFactor: "24",
    imageUrls: [unsplashImg("1597318181409-cf64d0b5d8a2"), FALLBACK_PRODUCT_IMG],
    batches: [{ lot: "LOT-TPL-310", qty: "320", daysLeft: 310 }],
  },
  {
    productName: "Shan Special Bombay Biryani Masala 50g",
    categoryName: "Spices", brandName: "Shan Foods", baseUom: "PIECE",
    barcode: "8962001099004", mrp: "130.00", wholesale: "112.00", cost: "98.00",
    trackExpiry: true, policyDays: 90,
    imageUrls: [unsplashImg("1596040033229-a9821ebd058d"), FALLBACK_PRODUCT_IMG],
    batches: [],
  },
  {
    productName: "Hamdard Rooh Afza Sharbat 800ml",
    categoryName: "Beverages", brandName: "Hamdard", baseUom: "PIECE",
    barcode: "8961000015005", mrp: "390.00", wholesale: "365.00", cost: "330.00",
    trackExpiry: true, policyDays: 90, cartonFactor: "12",
    imageUrls: [unsplashImg("1513558161293-cdaf765ed2fd"), FALLBACK_PRODUCT_IMG],
    batches: [{ lot: "LOT-HRD-S24", qty: "96", daysLeft: 24, clearance: "350.00", shortDecision: "ACCEPT_SALEABLE" }],
  },
  {
    productName: "National Tomato Ketchup Dispenser 950g",
    categoryName: "Condiments", brandName: "National Foods", baseUom: "PIECE",
    barcode: "8962004510006", mrp: "460.00", wholesale: "420.00", cost: "385.00",
    trackExpiry: true, policyDays: 90, cartonFactor: "12",
    imageUrls: [unsplashImg("1582169296194-e4d644c48063"), FALLBACK_PRODUCT_IMG],
    batches: [{ lot: "LOT-NAT-210", qty: "150", daysLeft: 210 }],
  },
  {
    productName: "Mezan Canola Cooking Oil 5L Bottle",
    categoryName: "Cooking Oil", brandName: "Mezan Group", baseUom: "PIECE",
    barcode: "8961019803007", mrp: "2650.00", wholesale: "2520.00", cost: "2400.00",
    trackExpiry: true, policyDays: 90,
    imageUrls: [unsplashImg("1474979266404-7eaacbcd87c5"), FALLBACK_PRODUCT_IMG],
    batches: [{ lot: "LOT-MZN-290", qty: "85", daysLeft: 290 }],
  },
  {
    productName: "Mitchell's Golden Mixed Fruit Jam 450g",
    categoryName: "Spreads", brandName: "Mitchell's", baseUom: "PIECE",
    barcode: "8963001205008", mrp: "360.00", wholesale: "330.00", cost: "295.00",
    trackExpiry: true, policyDays: 90,
    imageUrls: [unsplashImg("1563805042-7684c019e1cb"), FALLBACK_PRODUCT_IMG],
    batches: [
      { lot: "LOT-JAM-S12", qty: "36", daysLeft: 12, clearance: "310.00", shortDecision: "ACCEPT_SALEABLE" },
      { lot: "LOT-JAM-L220", qty: "90", daysLeft: 220 },
    ],
  },
  {
    productName: "Surf Excel Matic Liquid Detergent 1L",
    categoryName: "Household", brandName: "Unilever", baseUom: "PIECE",
    barcode: "8961017001009", mrp: "690.00", wholesale: "640.00", cost: "590.00",
    trackExpiry: false, policyDays: 90, cartonFactor: "12",
    imageUrls: [unsplashImg("1582735689369-4fe89db7114c"), FALLBACK_PRODUCT_IMG],
    batches: [{ lot: "LOT-SRF-01", qty: "130", daysLeft: null }],
  },
  {
    productName: "Lifebuoy Total Care Soap 115g Pack of 3",
    categoryName: "Personal Care", brandName: "Unilever", baseUom: "PIECE",
    barcode: "8961017002010", mrp: "320.00", wholesale: "292.00", cost: "265.00",
    trackExpiry: true, policyDays: 90, cartonFactor: "24",
    imageUrls: [unsplashImg("1600857544200-b2f666a9a2ec"), FALLBACK_PRODUCT_IMG],
    batches: [{ lot: "LOT-LFB-420", qty: "180", daysLeft: 420 }],
  },
  {
    productName: "Nestle Pure Life Mineral Water 1.5L (6-Pack)",
    categoryName: "Beverages", brandName: "Nestle Pakistan", baseUom: "PIECE",
    barcode: "8961008211011", mrp: "480.00", wholesale: "445.00", cost: "405.00",
    trackExpiry: true, policyDays: 90, cartonFactor: "4",
    imageUrls: [unsplashImg("1548839140-29a749e1cf4d"), FALLBACK_PRODUCT_IMG],
    batches: [{ lot: "LOT-NST-240", qty: "210", daysLeft: 240 }],
  },
  {
    productName: "Guard Supreme Basmati Rice 5kg Bag",
    categoryName: "Staples", brandName: "Guard Agricultural", baseUom: "PIECE",
    barcode: "8961025005012", mrp: "1850.00", wholesale: "1740.00", cost: "1620.00",
    trackExpiry: true, policyDays: 120,
    imageUrls: [unsplashImg("1586201375761-83865001e31c"), FALLBACK_PRODUCT_IMG],
    batches: [{ lot: "LOT-GRD-330", qty: "110", daysLeft: 330 }],
  },
  {
    productName: "LU Prince Chocolate Sandwich Biscuits (Family Box)",
    categoryName: "Snacks", brandName: "Continental Biscuits", baseUom: "PIECE",
    barcode: "8961013004013", mrp: "240.00", wholesale: "218.00", cost: "196.00",
    trackExpiry: true, policyDays: 60, cartonFactor: "12",
    imageUrls: [unsplashImg("1558961363-fa8fdf82db35"), FALLBACK_PRODUCT_IMG],
    batches: [{ lot: "LOT-LUP-160", qty: "260", daysLeft: 160 }],
  },
  {
    productName: "Returnable Beverage Plastic Crate (24-Slot)",
    categoryName: "Returnable Assets", brandName: "Hamdard", baseUom: "PIECE",
    barcode: "8969000099014", mrp: "650.00", wholesale: "650.00", cost: "500.00",
    trackExpiry: false, policyDays: 90, isReturnable: true,
    imageUrls: [unsplashImg("1586528116311-ad8dd3c8310d"), FALLBACK_PRODUCT_IMG],
    batches: [{ lot: "LOT-CRT-01", qty: "120", daysLeft: null }],
  },
];
