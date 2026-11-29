/**
 * Curated destination gazetteer.
 *
 * This is the offline fallback for place discovery ("curated" provider) and the seed for demo mode.
 * Coordinates are approximate (good enough for planning/clustering), prices are indicative INR
 * ranges per person — NEVER presented as verified. With a Google Maps key configured, live
 * Places results replace this data entirely.
 */
import { build, type DestinationProfile } from "./destination-kit";
import { MORE_DESTINATIONS } from "./destinations-more";

export type { DestinationProfile, StayArea } from "./destination-kit";

/* ───────────────────────────── COORG ───────────────────────────── */
const coorg: DestinationProfile = {
  slug: "coorg",
  name: "Coorg (Kodagu)",
  region: "Karnataka",
  country: "India",
  latitude: 12.4244,
  longitude: 75.7382,
  aliases: ["coorg", "kodagu", "madikeri", "mercara", "coorg karnataka"],
  priceMultiplier: 1.0,
  tagline: "Coffee hills, mist and slow mornings",
  bestTimeNote:
    "October–March is pleasant and dry; June–September brings lush green waterfalls and heavy rain (some trails and viewpoints close or turn slippery).",
  places: build("coorg", [
    ["abbey-falls", "Abbey Falls", "nature", 12.4552, 75.7176, "nature waterfalls photography peaceful", 75, 50, "m", "A cascade tucked inside a coffee and spice estate, reached by a short stepped walk — at its fullest after the rains.", "Go early for quiet light; the steps are slippery in monsoon."],
    ["rajas-seat", "Raja's Seat", "viewpoint", 12.4192, 75.7375, "photography nature culture", 60, 30, "e", "A hilltop garden promenade on the edge of Madikeri with sweeping valley views — the classic sunset stop."],
    ["madikeri-fort", "Madikeri Fort & Museum", "history", 12.4217, 75.7385, "history culture", 60, 30, "a", "A 17th-century fort at the heart of town with a small museum and an old chapel inside the walls."],
    ["omkareshwara", "Omkareshwara Temple", "culture", 12.4258, 75.7371, "culture spirituality history peaceful", 40, 0, "a", "A quiet 19th-century temple in an Indo-Islamic style with a calm tank at its centre."],
    ["madikeri-market", "Madikeri Market — coffee, honey & spices", "shopping", 12.4237, 75.7395, "shopping food culture", 60, 400, "a", "Pick up estate coffee, wild honey, pepper and cardamom directly from local stalls."],
    ["coffee-estate", "Coffee estate walk & tasting", "nature", 12.465, 75.749, "nature cafes peaceful photography food", 120, 500, "m", "A guided stroll through shaded coffee and pepper plantations, ending with a fresh brew.", "Estate walks usually need advance booking — your stay can arrange one."],
    ["dubare", "Dubare Forest Camp & river", "nature", 12.3985, 75.9317, "nature adventure photography", 150, 450, "m", "A forest-side riverbank on the Kaveri where you can boat and watch elephants being tended.", "Activities and rules change — check current forest department guidelines.", true],
    ["nisargadhama", "Kaveri Nisargadhama", "nature", 12.43, 75.9236, "nature peaceful photography", 90, 100, "a", "A bamboo-grove river island reached by a hanging bridge near Kushalnagar.", undefined, true],
    ["namdroling", "Namdroling Monastery (Golden Temple), Bylakuppe", "culture", 12.434, 75.974, "culture spirituality peaceful photography", 90, 0, "a", "A vivid Tibetan monastery settlement with towering golden Buddhas and prayer halls.", undefined, true],
    ["mandalpatti", "Mandalpatti Viewpoint", "viewpoint", 12.5436, 75.6807, "nature photography adventure peaceful", 150, 400, "m", "A misty ridge-top viewpoint reached by jeep through open shola grassland.", "Jeep access depends on season and weather.", true],
    ["talacauvery", "Talacauvery & Bhagamandala", "culture", 12.3868, 75.4958, "culture spirituality nature photography", 150, 100, "m", "The Kaveri's source shrine and the river-confluence temple at Bhagamandala, framed by Brahmagiri hills.", undefined, true],
    ["harangi", "Harangi Reservoir", "nature", 12.5127, 75.8861, "nature peaceful photography", 90, 50, "a", "A calm reservoir ringed by hills — good for a slow afternoon with nothing to do.", undefined, true],
    ["iruppu", "Iruppu Falls", "nature", 12.003, 75.997, "nature waterfalls adventure photography", 120, 80, "m", "A forest waterfall in south Coorg linked to a pilgrimage river walk.", "Best in and just after the monsoon.", true],
    ["tadiandamol", "Tadiandamol Day Trek", "adventure", 12.2271, 75.6764, "adventure nature photography", 360, 600, "m", "Coorg's highest peak: a full-day grassland and shola trek for the fit and the early.", "A guide and forest permission may be required; start before 7 am.", true],
    ["kodava-meal", "Kodava lunch — pandi curry, akki roti, kadambuttu", "food", 12.425, 75.738, "food culture", 75, 450, "a", "Regional Kodava cooking at a well-regarded local restaurant in Madikeri; vegetarian plates are available too.", "Ask for steamed kadambuttu with a local curry."],
    ["filter-coffee", "Coorg filter coffee & snacks break", "cafe", 12.423, 75.739, "cafes food peaceful", 45, 250, "a", "Slow down with locally grown filter coffee and warm snacks at a café in town."],
    ["valley-cafe", "Valley-view café break", "cafe", 12.441, 75.735, "cafes peaceful photography nature", 60, 300, "x", "A café with a view over folded green hills — ideal for a long, quiet pause."],
    ["ayurvedic-spa", "Ayurvedic massage & spa evening", "wellness", 12.43, 75.74, "wellness peaceful", 90, 1500, "e", "A restorative Ayurvedic massage at a local wellness centre or resort."],
    ["bonfire-night", "Estate bonfire dinner & stargazing", "leisure", 12.445, 75.745, "peaceful nature food", 120, 700, "e", "A relaxed evening around a bonfire with a home-style dinner, away from town lights."],
  ]),
  stays: [
    { id: "stay-coorg-1", name: "Homestays around Madikeri bus stand", area: "Madikeri town", tier: "budget", latitude: 12.4234, longitude: 75.7402, note: "Walkable to the market, fort and Raja's Seat. Simple rooms." },
    { id: "stay-coorg-2", name: "Hotels near Raja's Seat", area: "Madikeri", tier: "comfort", latitude: 12.4201, longitude: 75.7368, note: "Central base with valley views and easy cab access." },
    { id: "stay-coorg-3", name: "Coffee-estate homestays on the outskirts", area: "Madikeri outskirts", tier: "boutique", latitude: 12.4598, longitude: 75.7455, note: "Plantation-side quiet; meals and estate walks often included." },
  ],
};

/* ───────────────────────────── GOA ───────────────────────────── */
const goa: DestinationProfile = {
  slug: "goa",
  name: "Goa",
  region: "Goa",
  country: "India",
  latitude: 15.4909,
  longitude: 73.8278,
  aliases: ["goa", "north goa", "south goa", "panaji", "panjim", "calangute", "baga"],
  priceMultiplier: 1.15,
  bestTimeNote:
    "November–February is the sweet spot (dry, breezy, lively). March–May is hot and humid; June–September is monsoon — many beach shacks close and water sports pause.",
  tagline: "Susegad beaches, Portuguese lanes and long sunsets",
  places: build("goa", [
    ["baga", "Baga Beach", "leisure", 15.5553, 73.7517, "beaches nightlife adventure food", 120, 300, "e", "The lively centre of North Goa's beach scene — shacks, water sports and music after dark."],
    ["calangute", "Calangute Beach", "leisure", 15.544, 73.7553, "beaches food adventure", 90, 200, "a", "A long, wide beach with water sports and easy access to cafés and shacks."],
    ["anjuna", "Anjuna Beach & cliff cafés", "leisure", 15.5736, 73.7396, "beaches cafes photography culture nightlife", 120, 400, "e", "A rocky, relaxed stretch with cliff-top cafés, flea-market energy and golden sunsets."],
    ["chapora", "Chapora Fort & Vagator views", "history", 15.605, 73.7393, "history photography beaches nature", 75, 0, "e", "A laterite fort above Vagator's red cliffs with wide Arabian Sea views.", "Climb for sunset but watch the loose stones."],
    ["fort-aguada", "Fort Aguada & lighthouse", "history", 15.4925, 73.7731, "history photography viewpoint", 75, 50, "a", "A well-preserved 17th-century Portuguese fort with a lighthouse and sea-facing ramparts."],
    ["fontainhas", "Fontainhas Latin Quarter walk", "culture", 15.4967, 73.833, "culture history photography cafes", 120, 100, "m", "Painted Portuguese-era lanes in Panaji — chapels, balconies and bakery stops."],
    ["bom-jesus", "Basilica of Bom Jesus & Se Cathedral (Old Goa)", "history", 15.5009, 73.9116, "history culture spirituality photography", 120, 0, "m", "UNESCO-listed churches in Old Goa that anchor the story of Portuguese Goa.", "Dress modestly and go early to avoid tour groups."],
    ["mandovi-cruise", "Mandovi river sunset cruise", "leisure", 15.5, 73.831, "nightlife culture leisure", 75, 400, "e", "A relaxed evening cruise with live Goan folk performances on board."],
    ["dudhsagar", "Dudhsagar Falls day trip", "nature", 15.3144, 74.3143, "nature waterfalls adventure photography", 360, 1200, "m", "A towering four-tiered waterfall in the Western Ghats, reached by jeep safari.", "Access depends on season and local permissions — plan a full day.", true],
    ["spice-plantation", "Spice plantation tour & lunch", "nature", 15.4175, 74.0123, "nature food culture wellness", 150, 600, "a", "A guided walk through spice and fruit orchards, ending with a traditional lunch.", undefined, true],
    ["palolem", "Palolem Beach", "leisure", 15.01, 74.0232, "beaches peaceful nature photography", 180, 250, "a", "A crescent-shaped bay in South Goa with calm water — a far quieter vibe than the north.", undefined, true],
    ["agonda", "Agonda Beach", "leisure", 15.0449, 73.9876, "beaches peaceful photography", 150, 200, "a", "A long, quiet beach with a laid-back café strip and few crowds.", undefined, true],
    ["cabo-de-rama", "Cabo de Rama Fort", "history", 15.0888, 73.9193, "history photography viewpoint peaceful", 90, 0, "e", "A quiet clifftop fort in South Goa — the ocean sunset here is memorable.", undefined, true],
    ["saturday-market", "Saturday Night Market (Arpora)", "shopping", 15.5617, 73.7701, "shopping nightlife food culture", 120, 600, "e", "A lantern-lit market of crafts, clothes, street food and live music (seasonal, typically winter).", "Check that the market is running on your dates."],
    ["mapusa-market", "Mapusa Friday Market", "shopping", 15.5911, 73.8067, "shopping food culture", 75, 400, "m", "A local market of spices, textiles and produce that feels refreshingly un-touristy."],
    ["goan-fish-thali", "Goan fish thali lunch", "food", 15.4989, 73.8278, "food culture", 75, 500, "a", "Fish curry rice and fried catch at a classic Goan restaurant; vegetarian thalis are widely available.", "Ask what's freshly landed today."],
    ["beach-shack", "Sundowner at a beach shack", "food", 15.5, 73.75, "food nightlife beaches cafes", 90, 700, "e", "Cold drinks, grilled seafood or veg bites with feet in the sand at sunset."],
    ["bakery-cafe", "Portuguese-style bakery & café stop", "cafe", 15.4965, 73.832, "cafes food culture", 45, 250, "m", "Try bebinca, poie bread or a flaky pastry with coffee in Panaji."],
    ["yoga-morning", "Beachside yoga session", "wellness", 15.58, 73.738, "wellness peaceful beaches", 75, 500, "m", "A drop-in sunrise yoga class overlooking the sea."],
    ["nightlife-anjuna", "Live music night in Anjuna / Vagator", "nightlife", 15.58, 73.74, "nightlife beaches", 150, 1200, "e", "From beach bars to sunset sessions — Goa's North belt is where the nights stretch long."],
  ]),
  stays: [
    { id: "stay-goa-1", name: "Hostels & guesthouses near Anjuna / Vagator", area: "North Goa", tier: "budget", latitude: 15.5736, longitude: 73.7396, note: "Social, near cafés and nightlife. Needs a scooter or taxis for longer trips." },
    { id: "stay-goa-2", name: "Hotels around Candolim / Calangute", area: "North Goa", tier: "comfort", latitude: 15.5174, longitude: 73.7627, note: "Central to beaches and restaurants, with easy taxis." },
    { id: "stay-goa-3", name: "Heritage homes & boutique stays in Panaji / Fontainhas", area: "Panaji", tier: "boutique", latitude: 15.4967, longitude: 73.833, note: "Character, café culture and quick access to Old Goa." },
  ],
};

/* ───────────────────────────── JAIPUR ───────────────────────────── */
const jaipur: DestinationProfile = {
  slug: "jaipur",
  name: "Jaipur",
  region: "Rajasthan",
  country: "India",
  latitude: 26.9124,
  longitude: 75.7873,
  aliases: ["jaipur", "pink city", "amer", "amber fort"],
  priceMultiplier: 1.05,
  bestTimeNote:
    "October–March is the comfortable season. April–June is very hot — start early and rest in the afternoons. July–September brings short monsoon showers and greener hills.",
  tagline: "Pink-sandstone palaces, bazaars and hill forts",
  places: build("jaipur", [
    ["amber-fort", "Amber Fort", "history", 26.9855, 75.8513, "history photography culture", 150, 500, "m", "A hilltop fort-palace of mirrored halls and courtyards — go early, before crowds and heat.", "Pre-book tickets where possible; elephant rides are optional — consider walking up instead."],
    ["jaigarh", "Jaigarh Fort", "history", 26.9853, 75.8444, "history photography viewpoint", 90, 200, "a", "A fortified ridge above Amber with huge ramparts and panoramic views."],
    ["panna-meena", "Panna Meena ka Kund", "history", 26.9876, 75.8564, "history photography peaceful", 30, 0, "m", "A geometric stepwell near Amber that's lovely in early light."],
    ["city-palace", "City Palace", "history", 26.9258, 75.8237, "history culture photography", 120, 700, "a", "A still-living royal residence with museums, courtyards and textile galleries."],
    ["hawa-mahal", "Hawa Mahal (outside view)", "history", 26.9239, 75.8267, "history photography culture", 45, 50, "m", "The 'Palace of Winds' façade — its best photos are in the morning light from the cafés across the road."],
    ["jantar-mantar", "Jantar Mantar", "history", 26.9247, 75.8246, "history culture photography", 75, 200, "a", "A UNESCO-listed 18th-century astronomical observatory with giant instruments."],
    ["albert-hall", "Albert Hall Museum", "culture", 26.9118, 75.8195, "culture history photography", 75, 150, "e", "An Indo-Saracenic museum building that's especially striking when lit at dusk."],
    ["nahargarh", "Nahargarh Fort sunset", "viewpoint", 26.9373, 75.8157, "photography viewpoint peaceful history", 90, 200, "e", "A ridge-top fort with a sprawling view of the city as the lights come on.", "Go by cab; the road is winding and busy at sunset."],
    ["jal-mahal", "Jal Mahal (viewpoint)", "viewpoint", 26.9535, 75.8466, "photography peaceful", 30, 0, "e", "A palace that appears to float in Man Sagar lake, viewed from the promenade."],
    ["johari-bazaar", "Johari Bazaar & Bapu Bazaar walk", "shopping", 26.9186, 75.8277, "shopping culture food photography", 120, 800, "e", "Jewellery, block-prints, mojari shoes and lacquer bangles in the old city bazaars.", "Bargain gently and compare a few stalls first."],
    ["galta-ji", "Galta Ji temple complex", "culture", 26.9158, 75.8608, "culture spirituality photography", 75, 50, "a", "A hillside pilgrimage site of pink temples and sacred pools framed by monkeys.", "Keep food hidden — the monkeys are bold."],
    ["birla-mandir", "Birla Mandir", "culture", 26.8925, 75.8157, "culture spirituality peaceful", 45, 0, "e", "A white marble temple that glows at night."],
    ["block-print", "Block-printing workshop", "culture", 26.99, 75.85, "culture shopping photography wellness", 120, 600, "a", "Learn the traditional hand-block printing technique near Amber and print your own cloth."],
    ["dal-baati", "Rajasthani thali — dal baati churma", "food", 26.917, 75.8, "food culture", 75, 500, "a", "A hearty Rajasthani plate of baati, dal and churma at a well-reviewed local restaurant; vegetarian-friendly.", "Order the lighter lunch thali before a fort day."],
    ["lassi-stop", "Lassi & kachori at the old-city stalls", "food", 26.9215, 75.8265, "food culture", 45, 150, "m", "Sip thick clay-cup lassi and eat fresh kachori in the bazaar lanes."],
    ["rooftop-cafe", "Rooftop café facing Hawa Mahal", "cafe", 26.924, 75.8274, "cafes photography food", 60, 450, "m", "Coffee and a plate of toast with a front-row view of the pink façade."],
    ["chokhi-dhani", "Folk dinner at a village-style resort", "nightlife", 26.7679, 75.8315, "culture food nightlife", 150, 1100, "e", "An evening of folk music, puppetry and a traditional Rajasthani dinner.", "Check what's included in the ticket before you book.", true],
  ]),
  stays: [
    { id: "stay-jaipur-1", name: "Hostels & guesthouses in Bani Park", area: "Bani Park", tier: "budget", latitude: 26.9267, longitude: 75.7971, note: "Quiet residential pocket, great cafés, close to the old city." },
    { id: "stay-jaipur-2", name: "Mid-range hotels near MI Road", area: "MI Road", tier: "comfort", latitude: 26.9168, longitude: 75.8032, note: "Central, with easy access by cab to every major sight." },
    { id: "stay-jaipur-3", name: "Heritage haveli stays near the old city", area: "Old City", tier: "boutique", latitude: 26.9239, longitude: 75.8137, note: "Courtyards and rooftop dinners in restored havelis." },
  ],
};

/* ───────────────────────────── MUNNAR ───────────────────────────── */
const munnar: DestinationProfile = {
  slug: "munnar",
  name: "Munnar",
  region: "Kerala",
  country: "India",
  latitude: 10.0889,
  longitude: 77.0595,
  aliases: ["munnar", "kerala hills", "kerala", "idukki"],
  priceMultiplier: 1.0,
  bestTimeNote:
    "September–March is cool and clear. June–August has heavy rain, misty valleys and leeches on trails. The Neelakurinji bloom comes roughly once in 12 years, so don't plan around it.",
  tagline: "Rolling tea gardens above the clouds",
  places: build("munnar", [
    ["tea-museum", "Tea Museum & factory visit", "culture", 10.0906, 77.0618, "culture nature food", 75, 150, "a", "A short, interesting walk through the history and processing of Munnar's tea.", "Check opening days before you go."],
    ["tea-walk", "Tea-garden morning walk", "nature", 10.0889, 77.05, "nature photography peaceful cafes", 120, 0, "m", "Wander the terraced slopes in cool, misty light and stop for a chai.", "Stay on public paths; estates are working plantations."],
    ["mattupetty", "Mattupetty Dam & lake", "nature", 10.1066, 77.1225, "nature peaceful photography", 90, 100, "a", "A high-altitude reservoir framed by tea hills; boating is usually available."],
    ["echo-point", "Echo Point", "viewpoint", 10.1342, 77.1692, "nature photography peaceful", 45, 20, "a", "A scenic viewpoint above a lake where shouts bounce back from the hills."],
    ["top-station", "Top Station viewpoint", "viewpoint", 10.1232, 77.2358, "photography nature adventure peaceful", 120, 150, "m", "A 1,700 m viewpoint over the Tamil Nadu plains — fantastic on clear mornings.", "Go early before cloud cover rolls in.", true],
    ["kundala", "Kundala Lake & Flower Garden", "nature", 10.1294, 77.188, "nature peaceful photography", 75, 100, "a", "A quiet lake with pedal boats and tea slopes on every side."],
    ["eravikulam", "Eravikulam National Park (Rajamalai)", "nature", 10.17, 77.06, "nature adventure photography peaceful", 180, 300, "m", "A grassland park known for the Nilgiri tahr; shuttle buses run to the upper sections.", "The park has seasonal closures (e.g. calving season) — check dates and book ahead.", true],
    ["attukal", "Attukal waterfalls", "nature", 10.0345, 77.009, "nature waterfalls photography peaceful", 90, 50, "a", "A scenic falls on the road toward Pallivasal and the lower tea belts.", "Best after rains."],
    ["pothamedu", "Pothamedu viewpoint", "viewpoint", 10.072, 77.067, "photography nature peaceful", 60, 0, "m", "A calm viewpoint over tea, cardamom and spice plantations close to town."],
    ["chinnakanal", "Power House Waterfalls, Chinnakanal", "nature", 10.0509, 77.1738, "nature waterfalls photography", 90, 50, "a", "A broad, easy-access waterfall at a roadside turn on the Munnar–Thekkady side.", undefined, true],
    ["marayoor", "Marayoor sandalwood forest & dolmens", "nature", 10.2831, 77.1658, "nature history culture adventure", 180, 300, "m", "A drier corner of the district with natural sandalwood forest and megalithic burial sites.", undefined, true],
    ["spice-garden", "Spice garden walk", "nature", 10.06, 77.072, "nature food culture shopping", 75, 250, "a", "A guided walk past cardamom, pepper and clove, with fresh-ground spices to buy."],
    ["kerala-meal", "Kerala sadya / appam-stew meal", "food", 10.0878, 77.0597, "food culture", 75, 400, "a", "Appam with vegetable stew, parotta and beef or fish curry — or a banana-leaf vegetarian meal — at a local restaurant.", "Ask for the day's specials."],
    ["tea-cafe", "Tea-estate café with a view", "cafe", 10.0937, 77.0585, "cafes peaceful photography", 60, 250, "x", "A hill-view café for masala chai and banana fritters."],
    ["ayurveda-munnar", "Ayurvedic massage session", "wellness", 10.0858, 77.0637, "wellness peaceful", 90, 1600, "e", "Kerala is the home of Ayurveda — a calming oil massage after a day of walking.", "Book a licensed centre and confirm the price first."],
  ]),
  stays: [
    { id: "stay-munnar-1", name: "Budget stays near Munnar town", area: "Munnar town", tier: "budget", latitude: 10.0889, longitude: 77.0595, note: "Close to the bus stand and restaurants." },
    { id: "stay-munnar-2", name: "Hotels around Pothamedu", area: "Pothamedu", tier: "comfort", latitude: 10.0735, longitude: 77.0668, note: "Valley views, quieter than town." },
    { id: "stay-munnar-3", name: "Tea-estate resorts near Chithirapuram", area: "Chithirapuram", tier: "boutique", latitude: 10.0414, longitude: 77.0728, note: "Plantation views, slower rhythm." },
  ],
};

/* ───────────────────────────── MANALI ───────────────────────────── */
const manali: DestinationProfile = {
  slug: "manali",
  name: "Manali",
  region: "Himachal Pradesh",
  country: "India",
  latitude: 32.2432,
  longitude: 77.1892,
  aliases: ["manali", "kullu manali", "solang", "himachal", "old manali"],
  priceMultiplier: 1.1,
  bestTimeNote:
    "March–June is pleasant, with snow-capped peaks. July–September is monsoon (landslide risk, some roads close). December–February is snowy and cold; Rohtang Pass is open only in summer and needs a permit.",
  tagline: "Pine valleys, river sound and Himalayan snow",
  places: build("manali", [
    ["hadimba", "Hadimba Devi Temple", "culture", 32.248, 77.18, "culture spirituality photography peaceful nature", 60, 0, "m", "A 16th-century wooden pagoda-style temple tucked inside a deodar forest."],
    ["old-manali", "Old Manali village walk", "culture", 32.2593, 77.1809, "culture cafes food shopping peaceful", 120, 300, "a", "Cafés, riverside lanes and apple orchards across the Manalsu bridge."],
    ["vashisht", "Vashisht temples & hot springs", "culture", 32.2661, 77.1877, "culture spirituality wellness peaceful", 90, 50, "a", "An old village with hillside temples and natural hot-water baths."],
    ["mall-road", "Mall Road evening stroll", "shopping", 32.2396, 77.1887, "shopping food nightlife culture", 90, 500, "e", "Woollens, Tibetan crafts and street snacks in the town's busy core."],
    ["solang", "Solang Valley activities", "adventure", 32.3158, 77.1585, "adventure nature photography", 240, 1800, "m", "Paragliding, zorbing and snow play, depending on season and weather.", "Activity availability and prices vary; always use licensed operators."],
    ["atal-tunnel", "Atal Tunnel & Sissu village", "viewpoint", 32.4278, 77.129, "nature photography adventure peaceful", 240, 600, "m", "Drive through one of the world's longest high-altitude tunnels to the Lahaul valley.", "Check road status and weather before you go.", true],
    ["rohtang", "Rohtang Pass (seasonal)", "adventure", 32.3716, 77.2467, "adventure nature photography", 360, 1500, "m", "A high-altitude pass with snow views — open only part of the year and permit-controlled.", "Permit and road status need checking in advance.", true],
    ["jogini", "Jogini Waterfall trek", "nature", 32.2774, 77.1948, "nature waterfalls adventure photography", 180, 100, "m", "A moderate hike from Vashisht to a waterfall in a mountain gorge."],
    ["beas-rafting", "River rafting on the Beas", "adventure", 32.2, 77.17, "adventure nature", 120, 900, "a", "A seasonal rafting stretch near Kullu, depending on water levels and operator availability.", "Choose licensed operators with life jackets and trained guides.", true],
    ["naggar", "Naggar Castle & Roerich Art Gallery", "history", 32.1167, 77.1722, "history culture photography peaceful", 150, 100, "a", "A 16th-century castle and an art gallery dedicated to the painter Nicholas Roerich.", undefined, true],
    ["tibetan-monastery", "Gadhan Thekchhokling Gompa", "culture", 32.2437, 77.1874, "culture spirituality peaceful photography", 45, 0, "a", "A calm Tibetan monastery in the heart of town."],
    ["siddu-meal", "Himachali dham or siddu lunch", "food", 32.2411, 77.1892, "food culture", 75, 450, "a", "Steamed siddu with ghee and dal, or trout and local specials at a well-reviewed restaurant."],
    ["river-cafe", "Riverside café in Old Manali", "cafe", 32.2595, 77.1795, "cafes peaceful photography food", 75, 350, "x", "A relaxed café with live acoustic music and views of the Manalsu stream."],
    ["spa-manali", "Hot-spring soak & spa", "wellness", 32.2665, 77.188, "wellness peaceful", 90, 800, "e", "Soak tired legs in a hot-water bath after a day outdoors."],
  ]),
  stays: [
    { id: "stay-manali-1", name: "Hostels in Old Manali", area: "Old Manali", tier: "budget", latitude: 32.2593, longitude: 77.1809, note: "Backpacker favourites, close to cafés." },
    { id: "stay-manali-2", name: "Hotels near Mall Road", area: "Manali town", tier: "comfort", latitude: 32.2396, longitude: 77.1887, note: "Easy taxi and bus access." },
    { id: "stay-manali-3", name: "Orchard and valley-view cottages", area: "Prini / Hadimba side", tier: "boutique", latitude: 32.2585, longitude: 77.1758, note: "Quiet, apple-orchard setting." },
  ],
};

/* ───────────────────────────── PONDICHERRY ───────────────────────────── */
const pondicherry: DestinationProfile = {
  slug: "pondicherry",
  name: "Pondicherry (Puducherry)",
  region: "Puducherry",
  country: "India",
  latitude: 11.9416,
  longitude: 79.8083,
  aliases: ["pondicherry", "puducherry", "pondy", "auroville"],
  priceMultiplier: 1.1,
  bestTimeNote:
    "October–March is mild and pleasant. April–June is hot and humid; November–December sees northeast-monsoon rain and the occasional cyclone warning.",
  tagline: "French Quarter lanes, sea breeze and slow cafés",
  places: build("pondicherry", [
    ["white-town", "White Town (French Quarter) heritage walk", "culture", 11.934, 79.83, "culture history photography cafes", 120, 100, "m", "Mustard-yellow villas, bougainvillea and quiet French-colonial streets.", "Best at sunrise before the heat."],
    ["promenade", "Promenade Beach (Rock Beach) at sunrise", "leisure", 11.9335, 79.836, "beaches photography peaceful", 60, 0, "m", "A seafront walk past old monuments, with morning light and a cool breeze."],
    ["aurobindo", "Sri Aurobindo Ashram", "culture", 11.9347, 79.8335, "culture spirituality peaceful", 45, 0, "a", "A quiet spiritual centre in the heart of White Town.", "Observe silence and dress modestly."],
    ["manakula-vinayagar", "Manakula Vinayagar Temple", "culture", 11.9356, 79.8345, "culture spirituality photography", 30, 0, "m", "A well-known Ganesha temple with an elephant blessing outside (seasonal / subject to rules)."],
    ["sacred-heart", "Basilica of the Sacred Heart", "history", 11.9256, 79.8335, "history culture photography", 30, 0, "m", "A Gothic-style church with glass windows and a quiet nave."],
    ["auroville", "Auroville & Matrimandir viewing point", "culture", 12.0079, 79.81, "culture spirituality peaceful wellness photography", 180, 200, "m", "An experimental township centred on the Matrimandir — plan ahead for the viewing slots.", "Matrimandir access needs a free pass issued by the visitor centre.", true],
    ["paradise-beach", "Paradise Beach boat ride", "leisure", 11.889, 79.815, "beaches peaceful photography", 150, 500, "a", "A boat ride to a sandy beach at the Chunnambar backwaters.", undefined, true],
    ["serenity-beach", "Serenity Beach", "leisure", 11.985, 79.843, "beaches peaceful cafes photography", 120, 250, "a", "A quieter stretch of beach north of town, good for an unhurried afternoon.", undefined, true],
    ["goubert-market", "Goubert Market & local snacks", "shopping", 11.9345, 79.8297, "shopping food culture", 60, 200, "m", "A busy market for flowers, produce and sweets — a window into the local rhythm."],
    ["boutique-shopping", "Boutique & craft shopping on Rue Suffren", "shopping", 11.9337, 79.8308, "shopping culture cafes", 90, 800, "e", "Handmade paper, block-printed fabrics, ceramics and home-decor boutiques."],
    ["ousteri", "Ousteri Lake sunset", "nature", 11.9833, 79.7667, "nature peaceful photography", 90, 50, "e", "A quiet lake that's a birdwatching spot at dawn and dusk.", undefined, true],
    ["pottery", "Pottery or art workshop", "culture", 11.96, 79.8, "culture wellness peaceful", 120, 500, "a", "Hands-on pottery or craft session at a studio or community space."],
    ["french-dinner", "French-Tamil fusion dinner", "food", 11.9338, 79.8315, "food nightlife culture", 90, 900, "e", "Creole and French-influenced Tamil cooking at a well-reviewed restaurant in White Town; many menus are vegetarian-friendly."],
    ["boulangerie", "French bakery breakfast & coffee", "cafe", 11.9337, 79.831, "cafes food peaceful", 60, 350, "m", "Croissants, quiches and filter coffee in a courtyard café."],
    ["yoga-sunrise", "Yoga on the seafront", "wellness", 11.9335, 79.8355, "wellness peaceful", 75, 400, "m", "A gentle morning yoga class near the beach."],
  ]),
  stays: [
    { id: "stay-pondy-1", name: "Guesthouses in the Tamil Quarter", area: "Tamil Quarter", tier: "budget", latitude: 11.9324, longitude: 79.8262, note: "Inexpensive and walkable to the French Quarter." },
    { id: "stay-pondy-2", name: "Hotels near the Promenade", area: "Promenade / MG Road", tier: "comfort", latitude: 11.9328, longitude: 79.8338, note: "Sea breeze and quick access to café streets." },
    { id: "stay-pondy-3", name: "Heritage villas in White Town", area: "French Quarter", tier: "boutique", latitude: 11.9341, longitude: 79.8307, note: "Colonial courtyards and quiet streets." },
  ],
};

export const DESTINATIONS: DestinationProfile[] = [coorg, goa, jaipur, munnar, manali, pondicherry, ...MORE_DESTINATIONS];

export function findDestination(query: string): DestinationProfile | null {
  const q = query.toLowerCase().replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim();
  if (!q) return null;
  for (const d of DESTINATIONS) {
    if (d.slug === q || d.aliases.some((a) => a === q)) return d;
  }
  for (const d of DESTINATIONS) {
    if (d.aliases.some((a) => q.includes(a) || (a.length > 4 && a.includes(q) && q.length > 3))) return d;
  }
  return null;
}
