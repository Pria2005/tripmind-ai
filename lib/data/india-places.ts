/**
 * Gazetteer of popular Indian destinations: used for autocomplete and for offline coordinate lookup.
 * Any other place in India is resolved through OpenStreetMap Nominatim (or Google when configured).
 * Coordinates are approximate town centres.
 */
export interface IndiaPlace {
  name: string;
  state: string;
  latitude: number;
  longitude: number;
  aliases: string[];
}

// name, state, lat, lng, aliases (pipe separated)
type Row = [string, string, number, number, string?];

const ROWS: Row[] = [
  // Andaman & Nicobar
  ["Port Blair", "Andaman & Nicobar", 11.6234, 92.7265, "andaman"],
  ["Havelock Island", "Andaman & Nicobar", 11.974, 92.986, "swaraj dweep"],
  // Andhra Pradesh
  ["Visakhapatnam", "Andhra Pradesh", 17.6868, 83.2185, "vizag"],
  ["Tirupati", "Andhra Pradesh", 13.6288, 79.4192, "tirumala"],
  ["Araku Valley", "Andhra Pradesh", 18.3273, 82.8775, "araku"],
  ["Vijayawada", "Andhra Pradesh", 16.5062, 80.648],
  // Arunachal Pradesh
  ["Tawang", "Arunachal Pradesh", 27.586, 91.8594],
  // Assam
  ["Guwahati", "Assam", 26.1445, 91.7362],
  ["Kaziranga", "Assam", 26.5775, 93.1711, "kaziranga national park"],
  // Bihar
  ["Bodh Gaya", "Bihar", 24.6961, 84.9869, "bodhgaya"],
  ["Patna", "Bihar", 25.5941, 85.1376],
  // Chandigarh / Chhattisgarh
  ["Chandigarh", "Chandigarh", 30.7333, 76.7794],
  ["Raipur", "Chhattisgarh", 21.2514, 81.6296],
  // Delhi
  ["Delhi", "Delhi", 28.6139, 77.209, "new delhi|ncr"],
  // Gujarat
  ["Ahmedabad", "Gujarat", 23.0225, 72.5714],
  ["Bhuj", "Gujarat", 23.242, 69.6669, "kutch|kachchh"],
  ["Rann of Kutch (Dhordo)", "Gujarat", 23.8667, 69.6833, "rann of kutch|white rann|dhordo|rann utsav"],
  ["Dwarka", "Gujarat", 22.2394, 68.9678],
  ["Somnath", "Gujarat", 20.888, 70.4013],
  ["Sasan Gir", "Gujarat", 21.1243, 70.8242, "gir|gir national park"],
  ["Vadodara", "Gujarat", 22.3072, 73.1812, "baroda"],
  ["Surat", "Gujarat", 21.1702, 72.8311],
  // Haryana
  ["Gurugram", "Haryana", 28.4595, 77.0266, "gurgaon"],
  // Himachal Pradesh
  ["Shimla", "Himachal Pradesh", 31.1048, 77.1734, "simla"],
  ["Dharamshala", "Himachal Pradesh", 32.219, 76.3234, "dharamsala"],
  ["McLeod Ganj", "Himachal Pradesh", 32.2426, 76.3213, "mcleodganj|mcleod"],
  ["Kasol", "Himachal Pradesh", 32.01, 77.314, "parvati valley"],
  ["Kullu", "Himachal Pradesh", 31.9592, 77.1089],
  ["Kaza (Spiti Valley)", "Himachal Pradesh", 32.2276, 78.071, "spiti|spiti valley|kaza"],
  ["Dalhousie", "Himachal Pradesh", 32.5373, 75.971],
  // Jammu & Kashmir / Ladakh
  ["Kashmir Valley (Srinagar)", "Jammu & Kashmir", 34.0837, 74.7973, "kashmir|srinagar|dal lake|kashmir valley"],
  ["Sonamarg", "Jammu & Kashmir", 34.3, 75.293, "sonmarg"],
  ["Gulmarg", "Jammu & Kashmir", 34.0484, 74.3805],
  ["Pahalgam", "Jammu & Kashmir", 34.0161, 75.315],
  ["Jammu", "Jammu & Kashmir", 32.7266, 74.857, "vaishno devi|katra"],
  ["Leh", "Ladakh", 34.1526, 77.5771, "ladakh|leh ladakh"],
  ["Diskit (Nubra Valley)", "Ladakh", 34.54, 77.55, "nubra|nubra valley"],
  // Jharkhand
  ["Ranchi", "Jharkhand", 23.3441, 85.3096],
  // Karnataka
  ["Bengaluru", "Karnataka", 12.9716, 77.5946, "bangalore"],
  ["Mysuru", "Karnataka", 12.2958, 76.6394, "mysore"],
  ["Hampi", "Karnataka", 15.335, 76.46],
  ["Gokarna", "Karnataka", 14.5479, 74.3188],
  ["Chikmagalur", "Karnataka", 13.3161, 75.772, "chikkamagaluru"],
  ["Badami", "Karnataka", 15.9149, 75.6768],
  ["Udupi", "Karnataka", 13.3409, 74.7421],
  ["Mangaluru", "Karnataka", 12.9141, 74.856, "mangalore"],
  ["Kabini", "Karnataka", 11.99, 76.35, "nagarhole"],
  // Kerala
  ["Kochi", "Kerala", 9.9312, 76.2673, "cochin|ernakulam|fort kochi"],
  ["Alappuzha", "Kerala", 9.4981, 76.3388, "alleppey|backwaters"],
  ["Thekkady", "Kerala", 9.6032, 77.161, "periyar"],
  ["Varkala", "Kerala", 8.7379, 76.7163],
  ["Kovalam", "Kerala", 8.4004, 76.9787],
  ["Thiruvananthapuram", "Kerala", 8.5241, 76.9366, "trivandrum"],
  ["Wayanad", "Kerala", 11.6854, 76.132, "kalpetta"],
  ["Kozhikode", "Kerala", 11.2588, 75.7804, "calicut"],
  // Madhya Pradesh
  ["Bhopal", "Madhya Pradesh", 23.2599, 77.4126, "sanchi"],
  ["Khajuraho", "Madhya Pradesh", 24.8318, 79.9199],
  ["Indore", "Madhya Pradesh", 22.7196, 75.8577],
  ["Ujjain", "Madhya Pradesh", 23.1765, 75.7885],
  ["Pachmarhi", "Madhya Pradesh", 22.4674, 78.4346],
  ["Orchha", "Madhya Pradesh", 25.3519, 78.6402],
  ["Gwalior", "Madhya Pradesh", 26.2183, 78.1828],
  // Maharashtra
  ["Mumbai", "Maharashtra", 19.076, 72.8777, "bombay"],
  ["Pune", "Maharashtra", 18.5204, 73.8567, "poona"],
  ["Lonavala", "Maharashtra", 18.7557, 73.4091, "khandala"],
  ["Mahabaleshwar", "Maharashtra", 17.9237, 73.6586, "panchgani"],
  ["Nashik", "Maharashtra", 19.9975, 73.7898],
  ["Chhatrapati Sambhajinagar", "Maharashtra", 19.8762, 75.3433, "aurangabad|ajanta|ellora"],
  ["Alibag", "Maharashtra", 18.6414, 72.8722, "alibaug"],
  ["Shirdi", "Maharashtra", 19.7645, 74.4769],
  ["Kolhapur", "Maharashtra", 16.705, 74.2433],
  ["Nagpur", "Maharashtra", 21.1458, 79.0882],
  // North-east
  ["Imphal", "Manipur", 24.817, 93.9368],
  ["Shillong", "Meghalaya", 25.5788, 91.8933],
  ["Cherrapunji", "Meghalaya", 25.2702, 91.7324, "sohra"],
  ["Dawki", "Meghalaya", 25.186, 92.025, "mawlynnong"],
  ["Aizawl", "Mizoram", 23.7271, 92.7176],
  ["Kohima", "Nagaland", 25.6586, 94.1086, "hornbill"],
  ["Agartala", "Tripura", 23.8315, 91.2868],
  // Odisha
  ["Puri", "Odisha", 19.8135, 85.8312, "jagannath"],
  ["Bhubaneswar", "Odisha", 20.2961, 85.8245],
  ["Konark", "Odisha", 19.8876, 86.0945],
  // Punjab
  ["Amritsar", "Punjab", 31.634, 74.8723, "golden temple"],
  // Rajasthan
  ["Udaipur", "Rajasthan", 24.5854, 73.7125],
  ["Jodhpur", "Rajasthan", 26.2389, 73.0243, "blue city"],
  ["Jaisalmer", "Rajasthan", 26.9157, 70.9083],
  ["Pushkar", "Rajasthan", 26.4899, 74.5511],
  ["Bikaner", "Rajasthan", 28.0229, 73.3119],
  ["Mount Abu", "Rajasthan", 24.5926, 72.7156],
  ["Ranthambore", "Rajasthan", 26.0173, 76.5026, "sawai madhopur"],
  ["Chittorgarh", "Rajasthan", 24.8887, 74.6269, "chittaurgarh"],
  ["Ajmer", "Rajasthan", 26.4499, 74.6399],
  ["Bundi", "Rajasthan", 25.4305, 75.6499],
  ["Kumbhalgarh", "Rajasthan", 25.15, 73.5833],
  // Sikkim
  ["Gangtok", "Sikkim", 27.3389, 88.6065],
  ["Pelling", "Sikkim", 27.3, 88.2333],
  ["Lachung", "Sikkim", 27.6896, 88.743, "yumthang|north sikkim"],
  // Tamil Nadu
  ["Chennai", "Tamil Nadu", 13.0827, 80.2707, "madras"],
  ["Madurai", "Tamil Nadu", 9.9252, 78.1198],
  ["Ooty", "Tamil Nadu", 11.4102, 76.695, "udhagamandalam|nilgiris"],
  ["Kodaikanal", "Tamil Nadu", 10.2381, 77.4892],
  ["Rameswaram", "Tamil Nadu", 9.2876, 79.3129],
  ["Kanyakumari", "Tamil Nadu", 8.0883, 77.5385],
  ["Thanjavur", "Tamil Nadu", 10.787, 79.1378, "tanjore"],
  ["Mahabalipuram", "Tamil Nadu", 12.6208, 80.1932, "mamallapuram"],
  ["Coimbatore", "Tamil Nadu", 11.0168, 76.9558],
  ["Coonoor", "Tamil Nadu", 11.353, 76.7959],
  ["Yercaud", "Tamil Nadu", 11.7753, 78.209],
  // Telangana
  ["Hyderabad", "Telangana", 17.385, 78.4867, "secunderabad"],
  // Uttar Pradesh
  ["Varanasi", "Uttar Pradesh", 25.3176, 82.9739, "banaras|benares|kashi"],
  ["Agra", "Uttar Pradesh", 27.1767, 78.0081, "taj mahal"],
  ["Lucknow", "Uttar Pradesh", 26.8467, 80.9462],
  ["Ayodhya", "Uttar Pradesh", 26.7922, 82.1998],
  ["Prayagraj", "Uttar Pradesh", 25.4358, 81.8463, "allahabad|sangam"],
  ["Mathura", "Uttar Pradesh", 27.4924, 77.6737],
  ["Vrindavan", "Uttar Pradesh", 27.58, 77.7],
  // Uttarakhand
  ["Rishikesh", "Uttarakhand", 30.0869, 78.2676],
  ["Haridwar", "Uttarakhand", 29.9457, 78.1642],
  ["Nainital", "Uttarakhand", 29.3919, 79.4542],
  ["Mussoorie", "Uttarakhand", 30.4598, 78.0644],
  ["Dehradun", "Uttarakhand", 30.3165, 78.0322],
  ["Jim Corbett (Ramnagar)", "Uttarakhand", 29.394, 79.128, "jim corbett|corbett|ramnagar"],
  ["Auli", "Uttarakhand", 30.53, 79.57, "joshimath"],
  ["Almora", "Uttarakhand", 29.5971, 79.6591],
  ["Ranikhet", "Uttarakhand", 29.6434, 79.4322],
  ["Lansdowne", "Uttarakhand", 29.8374, 78.6832],
  ["Munsiyari", "Uttarakhand", 30.0667, 80.2333],
  // West Bengal
  ["Kolkata", "West Bengal", 22.5726, 88.3639, "calcutta"],
  ["Darjeeling", "West Bengal", 27.036, 88.2627],
  ["Kalimpong", "West Bengal", 27.0594, 88.4695],
  ["Siliguri", "West Bengal", 26.7271, 88.3953],
  ["Sundarbans", "West Bengal", 22.1667, 88.8, "gosaba"],
  ["Shantiniketan", "West Bengal", 23.683, 87.683, "santiniketan"],
];

export const INDIA_PLACES: IndiaPlace[] = ROWS.map(([name, state, latitude, longitude, aliases]) => ({
  name,
  state,
  latitude,
  longitude,
  aliases: aliases ? aliases.split("|") : [],
}));

const norm = (s: string) => s.toLowerCase().replace(/\(.*?\)/g, " ").replace(/&/g, " and ").replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim();

/** When someone types a whole state, plan around its best-known tourist hub. */
const STATE_HUBS: Record<string, string> = {
  "andaman and nicobar": "Port Blair", "andaman nicobar": "Port Blair", "andhra pradesh": "Visakhapatnam", "arunachal pradesh": "Tawang",
  assam: "Guwahati", bihar: "Bodh Gaya", chhattisgarh: "Raipur", gujarat: "Ahmedabad", haryana: "Gurugram", "himachal pradesh": "Shimla",
  himachal: "Shimla", "jammu and kashmir": "Kashmir Valley (Srinagar)", jharkhand: "Ranchi", karnataka: "Mysuru", kerala: "Kochi", ladakh: "Leh",
  "madhya pradesh": "Bhopal", maharashtra: "Mumbai", manipur: "Imphal", meghalaya: "Shillong", mizoram: "Aizawl", nagaland: "Kohima",
  odisha: "Puri", orissa: "Puri", punjab: "Amritsar", rajasthan: "Udaipur", sikkim: "Gangtok", "tamil nadu": "Madurai", telangana: "Hyderabad",
  tripura: "Agartala", "uttar pradesh": "Varanasi", uttarakhand: "Rishikesh", "west bengal": "Kolkata", "north east": "Guwahati", northeast: "Guwahati",
};

/** Find a gazetteer entry for free text such as "udaipur", "Udaipur, Rajasthan" or "bangalore". */
export function findIndiaPlace(query: string): IndiaPlace | null {
  const first = norm(query.split(",")[0] ?? "");
  const full = norm(query);
  if (!first) return null;
  const keys = (p: IndiaPlace) => [norm(p.name), ...p.aliases.map(norm)];
  for (const p of INDIA_PLACES) if (keys(p).some((k) => k === first || k === full)) return p;
  const hub = STATE_HUBS[first.replace(/\band\b/g, "and")] ?? STATE_HUBS[full];
  if (hub) return INDIA_PLACES.find((p) => p.name === hub) ?? null;
  for (const p of INDIA_PLACES) if (first.length >= 4 && keys(p).some((k) => k.startsWith(first) || (k.length >= 4 && first.startsWith(k)))) return p;
  return null;
}

export function searchIndiaPlaces(query: string, limit = 8): IndiaPlace[] {
  const q = norm(query);
  if (!q) return [];
  const score = (p: IndiaPlace) => {
    const ks = [norm(p.name), ...p.aliases.map(norm)];
    if (ks.some((k) => k === q)) return 3;
    if (ks.some((k) => k.startsWith(q))) return 2;
    if (ks.some((k) => k.includes(q)) || norm(p.state).includes(q)) return 1;
    return 0;
  };
  return INDIA_PLACES.map((p) => ({ p, s: score(p) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.p.name.localeCompare(b.p.name))
    .slice(0, limit)
    .map((x) => x.p);
}
