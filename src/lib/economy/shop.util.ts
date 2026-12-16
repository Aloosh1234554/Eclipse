interface ShopItem {
	id: string;
	name: string;
	description: string;
	price: number;
	category: "tools" | "protection" | "upgrades";
	emoji: string;
	usable: boolean;
	useDescription?: string;
}

interface HouseItem {
	id: string;
	name: string;
	description: string;
	price: number;
	income: number;
	emoji: string;
}

interface BusinessItem {
	id: string;
	name: string;
	description: string;
	price: number;
	income: number;
	emoji: string;
}

interface JobItem {
	id: string;
	name: string;
	description: string;
	basePay: number;
	requirements: string[];
	emoji: string;
}

export const SHOP_ITEMS: readonly ShopItem[] = [
	{
		id: "fishing_rod",
		name: "Fishing Rod",
		description: "يسمح لك بالصيد من أجل الدخل الإضافي",
		price: 2500,
		category: "tools",
		emoji: "🎣",
		usable: true,
		useDescription: "استخدمها لصيد الأسماك وكسب المال",
	},
	{
		id: "laptop",
		name: "Laptop",
		description: "مطلوبة في بعض الوظائف وتسمح بالعمل الحر",
		price: 5000,
		category: "tools",
		emoji: "💻",
		usable: false,
	},
	{
		id: "hunting_rifle",
		name: "Hunting Rifle",
		description: "يسمح لك بالصيد من أجل الدخل الإضافي",
		price: 7500,
		category: "tools",
		emoji: "🔫",
		usable: true,
		useDescription: "تستخدم لصيد الحيوانات وكسب المال",
	},
	{
		id: "padlock",
		name: "Padlock",
		description: "يحمي محفظتك من السرقات (استخدام لمرة واحدة)",
		price: 1000,
		category: "protection",
		emoji: "🔒",
		usable: false,
	},
	{
		id: "bank_upgrade",
		name: "Bank Upgrade",
		description: "يزيد من قدرة البنك بنسبة 50% (مُتجمّع)",
		price: 10_000,
		category: "upgrades",
		emoji: "🏦",
		usable: true,
		useDescription: "يزيد من قدرة البنك",
	},
];

export const HOUSES: readonly HouseItem[] = [
	{
		id: "small_apartment",
		name: "Small Apartment",
		description: "A modest place to call home",
		price: 25_000,
		income: 100,
		emoji: "🏢",
	},
	{
		id: "suburban_house",
		name: "Suburban House",
		description: "A comfortable home in the suburbs",
		price: 75_000,
		income: 250,
		emoji: "🏡",
	},
	{
		id: "beach_house",
		name: "Beach House",
		description: "A beautiful house with ocean views",
		price: 150_000,
		income: 500,
		emoji: "🏖️",
	},
	{
		id: "mansion",
		name: "Mansion",
		description: "A luxury home with all amenities",
		price: 500_000,
		income: 1500,
		emoji: "🏰",
	},
];

export const BUSINESSES: readonly BusinessItem[] = [
	{
		id: "coffee_shop",
		name: "Coffee Shop",
		description: "A small café that generates passive income",
		price: 50_000,
		income: 200,
		emoji: "☕",
	},
	{
		id: "restaurant",
		name: "Restaurant",
		description: "A popular eatery that generates good passive income",
		price: 150_000,
		income: 750,
		emoji: "🍽️",
	},
	{
		id: "supermarket",
		name: "Supermarket",
		description: "A large store with steady passive income",
		price: 300_000,
		income: 1200,
		emoji: "🛒",
	},
	{
		id: "tech_company",
		name: "Tech Company",
		description: "A high-value business with significant passive income",
		price: 1_000_000,
		income: 5000,
		emoji: "📱",
	},
];

export const JOBS: readonly JobItem[] = [
	{
		id: "cashier",
		name: "Cashier",
		description: "وظيفة من المستوى الدراسي مع الحد الأدنى من المتطلبات",
		basePay: 250,
		requirements: [],
		emoji: "💰",
	},
	{
		id: "delivery_driver",
		name: "Delivery Driver",
		description: "تسليم البضائع حول المدينة",
		basePay: 400,
		requirements: [],
		emoji: "🚚",
	},
	{
		id: "programmer",
		name: "Programmer",
		description: "اكتب الرمز للشركات",
		basePay: 800,
		requirements: ["laptop"],
		emoji: "💻",
	},
	{
		id: "doctor",
		name: "Doctor",
		description: "إنقاذ الأرواح، كسب كبير",
		basePay: 1500,
		requirements: ["laptop"],
		emoji: "👨‍⚕️",
	},
];

export function findShopItem(id: string): ShopItem | undefined {
	return SHOP_ITEMS.find((item) => item.id === id);
}

export function findHouse(id: string): HouseItem | undefined {
	return HOUSES.find((house) => house.id === id);
}

export function findBusiness(id: string): BusinessItem | undefined {
	return BUSINESSES.find((business) => business.id === id);
}

export function findJob(id: string): JobItem | undefined {
	return JOBS.find((job) => job.id === id);
}
