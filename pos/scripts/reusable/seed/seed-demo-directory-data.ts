import type { BuyerTier } from "@/lib/company/sales/sales-types";
import { FALLBACK_AVATAR_IMG, FALLBACK_SHOP_IMG, unsplashImg } from "./seed-demo-catalog-data";

export interface DemoBeatSpec {
  beatCode: string;
  beatName: string;
  cityOrZone: string;
  territoryName: string;
  scheduledDayOfWeek: string;
}

export const DEMO_BEATS: readonly DemoBeatSpec[] = [
  { beatCode: "BT-LHR-01", beatName: "Model Town & Gulberg", cityOrZone: "Lahore Central", territoryName: "Zone A", scheduledDayOfWeek: "MONDAY" },
  { beatCode: "BT-LHR-02", beatName: "Shah Alam Wholesale Market", cityOrZone: "Lahore Walled City", territoryName: "Zone B", scheduledDayOfWeek: "TUESDAY" },
  { beatCode: "BT-LHR-03", beatName: "Johar Town & Wapda Town", cityOrZone: "Lahore South", territoryName: "Zone C", scheduledDayOfWeek: "WEDNESDAY" },
  { beatCode: "BT-LHR-04", beatName: "DHA & Cantt Belt", cityOrZone: "Lahore East", territoryName: "Zone D", scheduledDayOfWeek: "THURSDAY" },
];

export interface DemoTradeShopSpec {
  code: string;
  name: string;
  ownerName: string;
  phone: string;
  whatsapp: string;
  tier: BuyerTier;
  channelType: "GENERAL_TRADE_KIRANA" | "MODERN_TRADE_SUPERMARKET" | "WHOLESALE_SUB_DIST" | "HORECA";
  beatCode: string;
  address: string;
  allowCredit: boolean;
  creditLimit: string;
  agingDays: number;
  maxOpenBills: number;
  imageUrls: readonly string[];
}

export const DEMO_TRADE_SHOPS: readonly DemoTradeShopSpec[] = [
  {
    code: "CUST-B2B-001", name: "Nadeem Kirana Store", ownerName: "Ch. Nadeem Akram",
    phone: "+923000000010", whatsapp: "+923000000010", tier: "BUSINESS_RETAILER",
    channelType: "GENERAL_TRADE_KIRANA", beatCode: "BT-LHR-01",
    address: "Shop 14, C-Block Main Market, Model Town, Lahore",
    allowCredit: true, creditLimit: "150000.00", agingDays: 15, maxOpenBills: 4,
    imageUrls: [unsplashImg("1604719312566-8912e9227c6a"), FALLBACK_SHOP_IMG],
  },
  {
    code: "SHP-WHL-002", name: "Al-Fatah Cash & Carry Wholesale", ownerName: "Mian Tariq Mehmood",
    phone: "+923004112202", whatsapp: "+923004112202", tier: "WHOLESALER",
    channelType: "WHOLESALE_SUB_DIST", beatCode: "BT-LHR-02",
    address: "Plot 22, Rang Mahal Chowk, Shah Alam Market, Lahore",
    allowCredit: true, creditLimit: "450000.00", agingDays: 21, maxOpenBills: 6,
    imageUrls: [unsplashImg("1578916171728-46686eac8d58"), FALLBACK_SHOP_IMG],
  },
  {
    code: "SHP-SUB-003", name: "Madina Super Traders (Sub-Dist)", ownerName: "Haji Muhammad Shafiq",
    phone: "+923214455103", whatsapp: "+923214455103", tier: "SUB_DISTRIBUTOR",
    channelType: "WHOLESALE_SUB_DIST", beatCode: "BT-LHR-02",
    address: "Godown 8, Akbari Mandi Link Road, Lahore",
    allowCredit: true, creditLimit: "600000.00", agingDays: 30, maxOpenBills: 8,
    imageUrls: [unsplashImg("1534723452862-4c874018d66d"), FALLBACK_SHOP_IMG],
  },
  {
    code: "SHP-RET-004", name: "Bismillah Mart & General Store", ownerName: "Kashif Ali",
    phone: "+923334901204", whatsapp: "+923334901204", tier: "BUSINESS_RETAILER",
    channelType: "MODERN_TRADE_SUPERMARKET", beatCode: "BT-LHR-03",
    address: "112-G1 Commercial Boulevard, Johar Town, Lahore",
    allowCredit: true, creditLimit: "90000.00", agingDays: 14, maxOpenBills: 3,
    imageUrls: [unsplashImg("1542838132-92c53300491e"), FALLBACK_SHOP_IMG],
  },
  {
    code: "SHP-RET-005", name: "Lahore Metro Hyper Mart", ownerName: "Rana Sohail Iqbal",
    phone: "+923018442205", whatsapp: "+923018442205", tier: "BUSINESS_RETAILER",
    channelType: "MODERN_TRADE_SUPERMARKET", beatCode: "BT-LHR-04",
    address: "Y-Block Commercial Plaza, DHA Phase 3, Lahore",
    allowCredit: true, creditLimit: "250000.00", agingDays: 15, maxOpenBills: 5,
    imageUrls: [unsplashImg("1555529669-e69e7aa0ba9a"), FALLBACK_SHOP_IMG],
  },
  {
    code: "SHP-RET-006", name: "Rehman Provision & Bakers (Overdue)", ownerName: "Abdul Rehman",
    phone: "+923124778806", whatsapp: "+923124778806", tier: "BUSINESS_RETAILER",
    channelType: "GENERAL_TRADE_KIRANA", beatCode: "BT-LHR-03",
    address: "Main Chowk, Block F Wapda Town, Lahore",
    allowCredit: true, creditLimit: "60000.00", agingDays: 10, maxOpenBills: 3,
    imageUrls: [unsplashImg("1588964895597-cfccd6e2dbf9"), FALLBACK_SHOP_IMG],
  },
  {
    code: "SHP-BND-007", name: "City Corner Traders (Cheque Bounce)", ownerName: "Faisal Mehmood",
    phone: "+923009911207", whatsapp: "+923009911207", tier: "WHOLESALER",
    channelType: "WHOLESALE_SUB_DIST", beatCode: "BT-LHR-01",
    address: "Shop 4, Liberty Roundabout Commercial, Gulberg III, Lahore",
    allowCredit: true, creditLimit: "120000.00", agingDays: 15, maxOpenBills: 3,
    imageUrls: [unsplashImg("1528698827591-e19ccd7bc23d"), FALLBACK_SHOP_IMG],
  },
  {
    code: "SHP-INS-008", name: "Royal Grill & Catering Kitchen (Cash Only)", ownerName: "Chef Arsalan Butt",
    phone: "+923224556608", whatsapp: "+923224556608", tier: "INSTITUTIONAL",
    channelType: "HORECA", beatCode: "BT-LHR-04",
    address: "MM Alam Road Food Strip, Gulberg / Cantt, Lahore",
    allowCredit: false, creditLimit: "0.00", agingDays: 0, maxOpenBills: 0,
    imageUrls: [unsplashImg("1555396273-367ea4eb4db5"), FALLBACK_SHOP_IMG],
  },
];

export interface DemoConsumerSpec {
  code: string;
  name: string;
  phone: string;
  tier: "END_USER_MRP" | "VIP_MEMBER";
  address: string;
  loyaltyPoints: number;
  imageUrls: readonly string[];
}

export const DEMO_CONSUMERS: readonly DemoConsumerSpec[] = [
  { code: "CUST-B2C-001", name: "Ayesha Noor", phone: "+923000000011", tier: "VIP_MEMBER", address: "House 42-B, Model Town, Lahore", loyaltyPoints: 840, imageUrls: [unsplashImg("1494790108377-be9c29b29330", 480), FALLBACK_AVATAR_IMG] },
  { code: "CON-VIP-002", name: "Dr. Saqib Javed", phone: "+923008812302", tier: "VIP_MEMBER", address: "Street 9, Phase 5 DHA, Lahore", loyaltyPoints: 620, imageUrls: [unsplashImg("1507003211169-0a1dd7228f2d", 480), FALLBACK_AVATAR_IMG] },
  { code: "CON-MRP-003", name: "Sana Fatima", phone: "+923217745103", tier: "END_USER_MRP", address: "Flat 12, Civic Center Johar Town, Lahore", loyaltyPoints: 180, imageUrls: [unsplashImg("1438761681033-6461ffad8d80", 480), FALLBACK_AVATAR_IMG] },
  { code: "CON-MRP-004", name: "Hamza Tariq", phone: "+923335512904", tier: "END_USER_MRP", address: "House 19-K, Gulberg II, Lahore", loyaltyPoints: 95, imageUrls: [unsplashImg("1500648767791-00dcc994a43e", 480), FALLBACK_AVATAR_IMG] },
  { code: "CON-VIP-005", name: "Zainab Siddiqui", phone: "+923029944105", tier: "VIP_MEMBER", address: "27-A Askari X, Cantt, Lahore", loyaltyPoints: 490, imageUrls: [unsplashImg("1544005313-94ddf0286df2", 480), FALLBACK_AVATAR_IMG] },
];

export const DEMO_SUPPLIERS = [
  { code: "SUP-ENGRO-01", name: "Engro Foods Distribution Hub", contact: "Rizwan Malik", phone: "+924235112201", email: "orders@engro-demo.test", creditLimit: "1500000.00", payable: "285000.00", brand: "Engro Foods" },
  { code: "SUP-UNILV-02", name: "Unilever Pakistan Principal Depot", contact: "Asadullah Khan", phone: "+924235112202", email: "depot@unilever-demo.test", creditLimit: "2000000.00", payable: "412500.00", brand: "Unilever" },
  { code: "SUP-DALDA-03", name: "Dalda Foods Mills Lahore", contact: "Noman Sheikh", phone: "+924235112203", email: "dispatch@dalda-demo.test", creditLimit: "1200000.00", payable: "194000.00", brand: "Dalda Foods" },
  { code: "SUP-TAPAL-04", name: "Tapal Tea Regional Depot", contact: "Waseem Akhtar", phone: "+924235112204", email: "sales@tapal-demo.test", creditLimit: "900000.00", payable: "118000.00", brand: "Tapal Tea" },
] as const;
