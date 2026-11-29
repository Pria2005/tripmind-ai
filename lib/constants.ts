import type {
  AccommodationTier,
  ActivityCategory,
  Currency,
  FoodPreference,
  TransportMode,
  TravelStyle,
} from "@/types/trip";

export const APP_NAME = "TripMind";

export const MAX_TRIP_DAYS = 10;
export const MAX_TRAVELERS = 20;

export interface InterestDef {
  id: string;
  label: string;
  hint: string;
}

export const INTERESTS: InterestDef[] = [
  { id: "nature", label: "Nature", hint: "Forests, hills, quiet trails" },
  { id: "waterfalls", label: "Waterfalls", hint: "Cascades and river valleys" },
  { id: "photography", label: "Photography", hint: "Light, landscapes, street scenes" },
  { id: "cafes", label: "Cafés", hint: "Slow mornings, good coffee" },
  { id: "food", label: "Local food", hint: "Regional dishes and markets" },
  { id: "history", label: "History", hint: "Forts, palaces, old towns" },
  { id: "culture", label: "Culture", hint: "Temples, crafts, living traditions" },
  { id: "adventure", label: "Adventure", hint: "Treks, rafting, rides" },
  { id: "beaches", label: "Beaches", hint: "Sand, sunsets, sea air" },
  { id: "wellness", label: "Wellness", hint: "Spas, yoga, slow living" },
  { id: "shopping", label: "Shopping", hint: "Bazaars and handmade goods" },
  { id: "nightlife", label: "Nightlife", hint: "Music, bars, late evenings" },
  { id: "spirituality", label: "Spiritual", hint: "Monasteries and sacred places" },
  { id: "peaceful", label: "Peaceful", hint: "Away from the crowds" },
];

export const TRAVEL_STYLES: { id: TravelStyle; label: string; hint: string; maxPerDay: number }[] = [
  { id: "relaxed", label: "Relaxed", hint: "2–3 stops a day, long breaks", maxPerDay: 3 },
  { id: "balanced", label: "Balanced", hint: "4 stops, room to wander", maxPerDay: 4 },
  { id: "packed", label: "Packed", hint: "5–6 stops, see everything", maxPerDay: 6 },
];

export const TRANSPORT_MODES: { id: TransportMode; label: string; hint: string }[] = [
  { id: "cab", label: "Cab / driver", hint: "Hire a car with a driver" },
  { id: "self-drive", label: "Self-drive", hint: "Rental car or your own bike" },
  { id: "public", label: "Public transport", hint: "Buses, local transit, autos" },
  { id: "walk", label: "Mostly on foot", hint: "Compact, walkable days" },
];

export const ACCOMMODATION_TIERS: { id: AccommodationTier; label: string; hint: string; nightlyINR: number }[] = [
  { id: "budget", label: "Budget", hint: "Hostels, homestays, simple rooms", nightlyINR: 1400 },
  { id: "comfort", label: "Comfort", hint: "Clean 3-star hotels, homestays", nightlyINR: 3200 },
  { id: "boutique", label: "Boutique", hint: "Characterful stays and resorts", nightlyINR: 6800 },
  { id: "luxury", label: "Luxury", hint: "Five-star and heritage properties", nightlyINR: 14500 },
];

export const FOOD_PREFERENCES: { id: FoodPreference; label: string }[] = [
  { id: "any", label: "Anything" },
  { id: "vegetarian", label: "Vegetarian" },
  { id: "vegan", label: "Vegan" },
  { id: "non-vegetarian", label: "Non-vegetarian" },
  { id: "seafood", label: "Seafood" },
];

export const CURRENCIES: { code: Currency; symbol: string; name: string; perINR: number }[] = [
  // `perINR` is an approximate static rate (1 INR = X units). Used only for fallback estimates.
  { code: "INR", symbol: "₹", name: "Indian Rupee", perINR: 1 },
  { code: "USD", symbol: "$", name: "US Dollar", perINR: 0.0119 },
  { code: "EUR", symbol: "€", name: "Euro", perINR: 0.0109 },
  { code: "GBP", symbol: "£", name: "British Pound", perINR: 0.0094 },
  { code: "AED", symbol: "AED ", name: "UAE Dirham", perINR: 0.0437 },
  { code: "SGD", symbol: "S$", name: "Singapore Dollar", perINR: 0.0159 },
  { code: "THB", symbol: "฿", name: "Thai Baht", perINR: 0.39 },
  { code: "AUD", symbol: "A$", name: "Australian Dollar", perINR: 0.0183 },
];

export const CATEGORY_META: Record<ActivityCategory, { label: string; color: string; bg: string }> = {
  nature: { label: "Nature", color: "#3A5E38", bg: "#DCE7D7" },
  culture: { label: "Culture", color: "#7B361E", bg: "#F5DDD2" },
  history: { label: "History", color: "#6D4C1F", bg: "#F1E2C6" },
  adventure: { label: "Adventure", color: "#9C4627", bg: "#F5DDD2" },
  food: { label: "Food", color: "#A9801A", bg: "#F8EBC6" },
  cafe: { label: "Café", color: "#6B4A32", bg: "#EADBCB" },
  shopping: { label: "Shopping", color: "#5B4A7A", bg: "#E4DFEE" },
  wellness: { label: "Wellness", color: "#2F6B66", bg: "#D5E8E5" },
  nightlife: { label: "Nightlife", color: "#2F3F66", bg: "#DAE0EE" },
  viewpoint: { label: "Viewpoint", color: "#2F5565", bg: "#DCE9EE" },
  leisure: { label: "Leisure", color: "#4C7647", bg: "#E6EEE2" },
  transit: { label: "Transit", color: "#6B766E", bg: "#E7E5DD" },
};

/** Distinct, print-friendly day colours used on the map and day tabs. */
export const DAY_COLORS = ["#3A5E38", "#BC5A35", "#2F5565", "#A9801A", "#7A4B7A", "#2F6B66", "#8A5A2B", "#4C5C8A", "#7B361E", "#4C7647"];

export const DEFAULT_REQUEST = {
  destination: "",
  travelers: 2,
  budget: 15000,
  currency: "INR" as Currency,
  interests: ["nature", "cafes"],
  travelStyle: "balanced" as TravelStyle,
  foodPreference: "any" as FoodPreference,
  transport: "cab" as TransportMode,
  accommodation: "comfort" as AccommodationTier,
};

export const SAMPLE_PROMPTS = [
  "Replace the second activity on day 1 with something calmer",
  "Make this trip cheaper",
  "Add a sunset viewpoint to the last day",
  "Switch to a relaxed pace",
  "What should I pack for this trip?",
];
