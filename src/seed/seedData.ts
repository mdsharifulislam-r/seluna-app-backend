/* Static demo content for `npm run seed`. Dates are offsets in days from "now". */

export const DEMO_PASSWORD = 'Demo@12345';
export const ADMIN_PASSWORD = 'Admin@12345';

export const unsplash = (id: string, w = 1200) =>
  `https://images.unsplash.com/photo-${id}?w=${w}&q=80&auto=format&fit=crop`;
const avatar = (n: number) => `https://randomuser.me/api/portraits/women/${n}.jpg`;

// all URLs below were checked to return HTTP 200
export const IMG = {
  paris: unsplash('1502602898657-3e91760cbb34'),
  santorini: unsplash('1570077188670-e3a8d69ac5ff'),
  bali: unsplash('1537996194471-e657df975ab4'),
  tokyo: unsplash('1540959733332-eab4deabeeaf'),
  kyoto: unsplash('1493976040374-85c8e12f0c0e'),
  rome: unsplash('1552832230-c0197dd311b5'),
  lisbon: unsplash('1585208798174-6cedd86e019a'),
  barcelona: unsplash('1583422409516-2895a77efded'),
  cappadocia: unsplash('1641128324972-af3212f0f6bd'),
  amalfi: unsplash('1612698093158-e07ac200d44e'),
  capetown: unsplash('1580060839134-75a5edca2e99'),
  lucerne: unsplash('1527668752968-14dc70a27c95'),
  london: unsplash('1513635269975-59663e0ac1ad'),
  parisStreet: unsplash('1499856871958-5b9627545d1a'),
  greece: unsplash('1533105079780-92b9be482077'),
  travel1: unsplash('1544551763-46a013bb70d5'),
  travel2: unsplash('1506929562872-bb421503ef21'),
  restaurant: unsplash('1414235077428-338989a2e8c0'),
  coffee: unsplash('1495474472287-4d71bcdd2085'),
  cafe: unsplash('1511920170033-f8396924c348'),
  hotel: unsplash('1566073771259-6a8506099945'),
  resort: unsplash('1520250497591-112f2f40a3f4'),
  food: unsplash('1504674900247-0877df9cc836'),
  travel3: unsplash('1528127269322-539801943592'),
  dining: unsplash('1555396273-367ea4eb4db5'),
  bistro: unsplash('1517248135467-4c7edcad34c4'),
  travel4: unsplash('1559339352-11d035aa65de'),
  travel5: unsplash('1505761671935-60b3a7427bad'),
  travel6: unsplash('1544148103-0773bf10d330'),
  travel7: unsplash('1530789253388-582c481c54b0'),
};

export type SeedUserKey =
  | 'demo'
  | 'maya'
  | 'ava'
  | 'isabella'
  | 'sofia'
  | 'lina'
  | 'emma'
  | 'priya'
  | 'camila'
  | 'unverified'
  | 'admin';

export type SeedUser = {
  key: SeedUserKey;
  name: string;
  email: string;
  password: string;
  role: 'USER' | 'ADMIN';
  verified: boolean;
  age: number;
  city: string;
  country: string;
  lat: number;
  lng: number;
  bio: string;
  interests: string[];
  languages: string[];
  image: string;
  gallery: string[];
};

export const USERS: SeedUser[] = [
  {
    key: 'demo',
    name: 'Demo Traveler',
    email: 'demo@seluna.test',
    password: DEMO_PASSWORD,
    role: 'USER',
    verified: true,
    age: 28,
    city: 'Manchester',
    country: 'United Kingdom',
    lat: 53.4808,
    lng: -2.2426,
    bio: 'Solo traveller who plans trips around food markets and sunsets. Always up for a museum day or a spontaneous hike.',
    interests: ['travel', 'food', 'photography', 'hiking', 'art'],
    languages: ['English', 'Spanish'],
    image: avatar(44),
    gallery: [IMG.parisStreet, IMG.amalfi, IMG.barcelona],
  },
  {
    key: 'maya',
    name: 'Maya Rivera',
    email: 'maya@seluna.test',
    password: DEMO_PASSWORD,
    role: 'USER',
    verified: true,
    age: 26,
    city: 'London',
    country: 'United Kingdom',
    lat: 51.5074,
    lng: -0.1278,
    bio: 'London-based photographer heading to Bali for a month of hiking, rice terraces and street food.',
    interests: ['hiking', 'photography', 'food', 'adventure'],
    languages: ['English'],
    image: avatar(65),
    gallery: [IMG.bali, IMG.london],
  },
  {
    key: 'ava',
    name: 'Ava Laurent',
    email: 'ava@seluna.test',
    password: DEMO_PASSWORD,
    role: 'USER',
    verified: true,
    age: 29,
    city: 'Paris',
    country: 'France',
    lat: 48.8566,
    lng: 2.3522,
    bio: 'Parisian foodie and fado fan. Planning a slow week in Lisbon and looking for brunch buddies.',
    interests: ['food', 'music', 'culture', 'wine'],
    languages: ['French', 'English'],
    image: avatar(68),
    gallery: [IMG.lisbon, IMG.paris],
  },
  {
    key: 'isabella',
    name: 'Isabella Rossi',
    email: 'isabella@seluna.test',
    password: DEMO_PASSWORD,
    role: 'USER',
    verified: true,
    age: 31,
    city: 'Rome',
    country: 'Italy',
    lat: 41.9028,
    lng: 12.4964,
    bio: 'Architect from Rome who chases sunsets. Next stop: Santorini, then island hopping.',
    interests: ['architecture', 'yoga', 'beaches', 'wine'],
    languages: ['Italian', 'English'],
    image: avatar(79),
    gallery: [IMG.santorini, IMG.rome],
  },
  {
    key: 'sofia',
    name: 'Sofia Tanaka',
    email: 'sofia@seluna.test',
    password: DEMO_PASSWORD,
    role: 'USER',
    verified: true,
    age: 27,
    city: 'Tokyo',
    country: 'Japan',
    lat: 35.6762,
    lng: 139.6503,
    bio: 'Tokyo native and tea lover. Showing friends the quiet side of Kyoto this spring.',
    interests: ['tea', 'photography', 'temples', 'hiking'],
    languages: ['Japanese', 'English'],
    image: avatar(90),
    gallery: [IMG.kyoto, IMG.tokyo],
  },
  {
    key: 'lina',
    name: 'Lina Haddad',
    email: 'lina@seluna.test',
    password: DEMO_PASSWORD,
    role: 'USER',
    verified: true,
    age: 33,
    city: 'Dubai',
    country: 'United Arab Emirates',
    lat: 25.2048,
    lng: 55.2708,
    bio: 'Product manager from Dubai. Booked a sunrise balloon flight over Cappadocia.',
    interests: ['adventure', 'photography', 'food', 'history'],
    languages: ['Arabic', 'English', 'French'],
    image: avatar(33),
    gallery: [IMG.cappadocia, IMG.travel1],
  },
  {
    key: 'emma',
    name: 'Emma Schmidt',
    email: 'emma@seluna.test',
    password: DEMO_PASSWORD,
    role: 'USER',
    verified: true,
    age: 30,
    city: 'Berlin',
    country: 'Germany',
    lat: 52.52,
    lng: 13.405,
    bio: 'Berlin-based hiker. Spending two weeks between Swiss lakes and mountain huts.',
    interests: ['hiking', 'nature', 'photography', 'coffee'],
    languages: ['German', 'English'],
    image: avatar(12),
    gallery: [IMG.lucerne, IMG.travel2],
  },
  {
    key: 'priya',
    name: 'Priya Sharma',
    email: 'priya@seluna.test',
    password: DEMO_PASSWORD,
    role: 'USER',
    verified: true,
    age: 28,
    city: 'Mumbai',
    country: 'India',
    lat: 19.076,
    lng: 72.8777,
    bio: 'Doctor on a well-earned break: Cape Town coastline, wine farms and a lot of penguins.',
    interests: ['beaches', 'wine', 'hiking', 'wildlife'],
    languages: ['Hindi', 'English'],
    image: avatar(21),
    gallery: [IMG.capetown, IMG.resort],
  },
  {
    key: 'camila',
    name: 'Camila Torres',
    email: 'camila@seluna.test',
    password: DEMO_PASSWORD,
    role: 'USER',
    verified: true,
    age: 25,
    city: 'Mexico City',
    country: 'Mexico',
    lat: 19.4326,
    lng: -99.1332,
    bio: 'Design student doing a tapas-and-Gaudí weekend in Barcelona. Happy to share tables!',
    interests: ['design', 'food', 'nightlife', 'art'],
    languages: ['Spanish', 'English'],
    image: avatar(50),
    gallery: [IMG.barcelona, IMG.dining],
  },
  {
    key: 'unverified',
    name: 'Unverified User',
    email: 'unverified@seluna.test',
    password: DEMO_PASSWORD,
    role: 'USER',
    verified: false,
    age: 24,
    city: 'Dublin',
    country: 'Ireland',
    lat: 53.3498,
    lng: -6.2603,
    bio: 'Test account that has not verified its email yet.',
    interests: ['travel', 'music', 'food'],
    languages: ['English'],
    image: avatar(8),
    gallery: [IMG.travel3, IMG.travel4],
  },
  {
    key: 'admin',
    name: 'Seluna Admin',
    email: 'admin@seluna.test',
    password: ADMIN_PASSWORD,
    role: 'ADMIN',
    verified: true,
    age: 35,
    city: 'London',
    country: 'United Kingdom',
    lat: 51.5074,
    lng: -0.1278,
    bio: 'Seluna team account used for moderation and content management.',
    interests: ['travel', 'community', 'safety'],
    languages: ['English'],
    image: avatar(26),
    gallery: [IMG.london, IMG.travel5],
  },
];

export type SeedDestination = {
  slug: string;
  name: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
  category: 'cafes' | 'restaurants' | 'hotels' | 'attractions';
  rating: number;
  reviewCount: number;
  travellersCount: number;
  isTrending: boolean;
  isRecommended: boolean;
  description: string;
  images: string[];
};

export const DESTINATIONS: SeedDestination[] = [
  { slug: 'paris-france', name: 'Paris', city: 'Paris', country: 'France', lat: 48.8566, lng: 2.3522, category: 'attractions', rating: 4.8, reviewCount: 2140, travellersCount: 142, isTrending: true, isRecommended: true, description: 'World-class museums, riverside walks and café terraces — Paris is easy to explore solo and safe to navigate by metro.', images: [IMG.paris, IMG.parisStreet, IMG.bistro] },
  { slug: 'lucerne-switzerland', name: 'Lucerne', city: 'Lucerne', country: 'Switzerland', lat: 47.0502, lng: 8.3093, category: 'attractions', rating: 4.7, reviewCount: 860, travellersCount: 38, isTrending: false, isRecommended: true, description: 'A lakeside old town framed by Mount Pilatus and Rigi, with scenic boat rides and well-marked hiking trails.', images: [IMG.lucerne, IMG.travel2, IMG.coffee] },
  { slug: 'lisbon-portugal', name: 'Lisbon', city: 'Lisbon', country: 'Portugal', lat: 38.7223, lng: -9.1393, category: 'restaurants', rating: 4.7, reviewCount: 1675, travellersCount: 96, isTrending: true, isRecommended: true, description: 'Sunny miradouros, tiled facades and pastel de nata; evenings mean fado in Alfama and seafood by the river.', images: [IMG.lisbon, IMG.food, IMG.cafe] },
  { slug: 'santorini-greece', name: 'Santorini', city: 'Santorini', country: 'Greece', lat: 36.3932, lng: 25.4615, category: 'hotels', rating: 4.9, reviewCount: 1980, travellersCount: 121, isTrending: true, isRecommended: false, description: 'Whitewashed cliff villages above a volcanic caldera, black-sand beaches and the most famous sunsets in the Aegean.', images: [IMG.santorini, IMG.greece, IMG.resort] },
  { slug: 'rome-italy', name: 'Rome', city: 'Rome', country: 'Italy', lat: 41.9028, lng: 12.4964, category: 'attractions', rating: 4.8, reviewCount: 2310, travellersCount: 87, isTrending: false, isRecommended: true, description: 'Ancient ruins on every corner, Trastevere trattorias and piazzas that come alive after dark.', images: [IMG.rome, IMG.dining, IMG.food] },
  { slug: 'tokyo-japan', name: 'Tokyo', city: 'Tokyo', country: 'Japan', lat: 35.6762, lng: 139.6503, category: 'restaurants', rating: 4.8, reviewCount: 2420, travellersCount: 104, isTrending: true, isRecommended: true, description: 'Neon-lit neighbourhoods, quiet shrines and the best food scene on the planet — one of the safest big cities for solo women.', images: [IMG.tokyo, IMG.food, IMG.coffee] },
  { slug: 'kyoto-japan', name: 'Kyoto', city: 'Kyoto', country: 'Japan', lat: 35.0116, lng: 135.7681, category: 'attractions', rating: 4.9, reviewCount: 1530, travellersCount: 64, isTrending: true, isRecommended: true, description: 'Temples, bamboo groves and tea houses; spring cherry blossoms and autumn maples make it magical.', images: [IMG.kyoto, IMG.cafe, IMG.travel5] },
  { slug: 'cappadocia-turkiye', name: 'Cappadocia', city: 'Cappadocia', country: 'Türkiye', lat: 38.6431, lng: 34.8289, category: 'hotels', rating: 4.8, reviewCount: 990, travellersCount: 57, isTrending: true, isRecommended: false, description: 'Fairy chimneys, cave hotels and sunrise hot-air balloon flights over a surreal volcanic landscape.', images: [IMG.cappadocia, IMG.hotel, IMG.travel1] },
  { slug: 'bali-indonesia', name: 'Bali', city: 'Bali', country: 'Indonesia', lat: -8.3405, lng: 115.092, category: 'hotels', rating: 4.7, reviewCount: 2860, travellersCount: 133, isTrending: true, isRecommended: true, description: 'Rice terraces, surf beaches and wellness retreats around Ubud — a favourite for first-time solo travellers.', images: [IMG.bali, IMG.resort, IMG.travel2] },
  { slug: 'amalfi-coast-italy', name: 'Amalfi Coast', city: 'Amalfi', country: 'Italy', lat: 40.6333, lng: 14.6029, category: 'restaurants', rating: 4.8, reviewCount: 1210, travellersCount: 49, isTrending: false, isRecommended: true, description: 'Cliffside villages, lemon groves and boat days between Positano, Amalfi and Ravello.', images: [IMG.amalfi, IMG.dining, IMG.food] },
  { slug: 'barcelona-spain', name: 'Barcelona', city: 'Barcelona', country: 'Spain', lat: 41.3874, lng: 2.1686, category: 'cafes', rating: 4.7, reviewCount: 2090, travellersCount: 112, isTrending: true, isRecommended: false, description: 'Gaudí architecture, beach afternoons and late tapas dinners in the Gothic Quarter and El Born.', images: [IMG.barcelona, IMG.cafe, IMG.bistro] },
  { slug: 'cape-town-south-africa', name: 'Cape Town', city: 'Cape Town', country: 'South Africa', lat: -33.9249, lng: 18.4241, category: 'attractions', rating: 4.8, reviewCount: 1120, travellersCount: 45, isTrending: false, isRecommended: true, description: 'Table Mountain hikes, Atlantic beaches, penguins at Boulders and world-class wine farms an hour away.', images: [IMG.capetown, IMG.travel6, IMG.travel7] },
];

export const destinationBySlug = (slug: string) => {
  const d = DESTINATIONS.find(x => x.slug === slug);
  if (!d) throw new Error(`unknown destination ${slug}`);
  return d;
};

export type SeedTrip = {
  name: string;
  owner: SeedUserKey;
  destination: string; // slug
  startIn: number;
  days: number;
  description: string;
  budget: number;
  isPublic: boolean;
  members: SeedUserKey[];
  travelType: string[];
  lookingFor: string[];
};

export const TRIPS: SeedTrip[] = [
  { name: 'Bali Wellness Escape', owner: 'maya', destination: 'bali-indonesia', startIn: 20, days: 10, description: 'Ten slow days around Ubud: sunrise yoga, rice-terrace walks, a cooking class and a spa day.', budget: 1800, isPublic: true, members: ['demo'], travelType: ['Wellness', 'Nature'], lookingFor: ['Travel buddy', 'Activity partner'] },
  { name: 'Lisbon Food & Fado', owner: 'ava', destination: 'lisbon-portugal', startIn: 14, days: 6, description: 'Market tours, pastel de nata tastings and a fado night in Alfama. Looking for a brunch crew.', budget: 1100, isPublic: true, members: ['demo'], travelType: ['Food', 'Culture'], lookingFor: ['Food buddy', 'Travel buddy'] },
  { name: 'Santorini Sunsets', owner: 'isabella', destination: 'santorini-greece', startIn: 18, days: 5, description: 'Caldera hike from Fira to Oia, a catamaran day and sunset yoga on the cliffs.', budget: 1600, isPublic: true, members: [], travelType: ['Beach', 'Relaxation'], lookingFor: ['Travel buddy'] },
  { name: 'Kyoto Spring', owner: 'sofia', destination: 'kyoto-japan', startIn: 30, days: 7, description: 'Cherry blossoms along the Philosopher’s Path, tea ceremonies and early-morning temple visits.', budget: 2000, isPublic: true, members: [], travelType: ['Culture', 'Nature'], lookingFor: ['Local guide', 'Travel buddy'] },
  { name: 'Cappadocia Balloons', owner: 'lina', destination: 'cappadocia-turkiye', startIn: 24, days: 4, description: 'Cave hotel, sunrise balloon flight and hikes through Love Valley and Rose Valley.', budget: 1400, isPublic: true, members: [], travelType: ['Adventure'], lookingFor: ['Activity partner'] },
  { name: 'Paris Art Week', owner: 'demo', destination: 'paris-france', startIn: 10, days: 6, description: 'Louvre, Musée d’Orsay and gallery hopping in Le Marais, with long dinners in between.', budget: 1500, isPublic: true, members: ['ava'], travelType: ['Culture', 'Food'], lookingFor: ['Travel buddy', 'Food buddy'] },
  { name: 'Amalfi Coast Road Trip', owner: 'demo', destination: 'amalfi-coast-italy', startIn: 40, days: 8, description: 'Positano to Ravello by bus and boat, with a day on Capri and a lemon-grove cooking class.', budget: 2200, isPublic: true, members: [], travelType: ['Road trip', 'Food'], lookingFor: ['Travel buddy'] },
  { name: 'Barcelona Weekend', owner: 'demo', destination: 'barcelona-spain', startIn: 5, days: 3, description: 'Sagrada Família, Park Güell and a tapas crawl through El Born. Short and sweet.', budget: 700, isPublic: false, members: [], travelType: ['City break'], lookingFor: ['Food buddy'] },
  { name: 'Lucerne Lakes & Peaks', owner: 'emma', destination: 'lucerne-switzerland', startIn: 16, days: 9, description: 'Pilatus golden round trip, lake swims and two nights in mountain huts.', budget: 2400, isPublic: true, members: [], travelType: ['Hiking', 'Nature'], lookingFor: ['Hiking buddy'] },
  { name: 'Cape Town Coast & Wine', owner: 'priya', destination: 'cape-town-south-africa', startIn: 12, days: 10, description: 'Table Mountain at sunrise, Chapman’s Peak drive, Boulders Beach and Stellenbosch wine farms.', budget: 2100, isPublic: true, members: [], travelType: ['Adventure', 'Food'], lookingFor: ['Travel buddy'] },
  { name: 'Barcelona Tapas Trail', owner: 'camila', destination: 'barcelona-spain', startIn: 8, days: 4, description: 'Every evening a different neighbourhood: Gràcia, El Born, Barceloneta and Poble-sec.', budget: 800, isPublic: true, members: [], travelType: ['Food', 'Nightlife'], lookingFor: ['Food buddy'] },
];

export type SeedEvent = {
  title: string;
  category: string;
  author: SeedUserKey;
  city: string;
  country: string;
  lat: number;
  lng: number;
  inDays: number;
  startTime: string;
  endTime: string;
  maxJoiners: number;
  isPaid: boolean;
  about: string;
  cover: string;
  attendees: SeedUserKey[];
};

/** Categories used by the app's event tabs */
export const EVENT_CATEGORIES = ['Coffee', 'Brunch', 'Dinner', 'Beach', 'Hiking', 'Culture'];

export const EVENTS: SeedEvent[] = [
  { title: 'Sunset Yoga', category: 'Beach', author: 'isabella', city: 'Santorini', country: 'Greece', lat: 36.4618, lng: 25.3753, inDays: 3, startTime: '18:30', endTime: '19:45', maxJoiners: 15, isPaid: false, about: 'A gentle flow on the cliffs above Oia as the sun goes down. Mats provided, all levels welcome.', cover: IMG.santorini, attendees: ['demo', 'maya', 'sofia'] },
  { title: 'Brunch & Banter', category: 'Brunch', author: 'ava', city: 'Lisbon', country: 'Portugal', lat: 38.7109, lng: -9.1424, inDays: 6, startTime: '11:00', endTime: '13:00', maxJoiners: 12, isPaid: false, about: 'Long brunch in Príncipe Real for women travelling through Lisbon. Swap tips, make friends.', cover: IMG.lisbon, attendees: ['demo', 'isabella'] },
  { title: 'Beach Cleanup', category: 'Beach', author: 'maya', city: 'Bali', country: 'Indonesia', lat: -8.6478, lng: 115.1385, inDays: 9, startTime: '08:00', endTime: '10:30', maxJoiners: 25, isPaid: false, about: 'Two hours giving back to Canggu beach, followed by smoothie bowls. Gloves and bags provided.', cover: IMG.bali, attendees: ['demo', 'priya', 'camila', 'emma'] },
  { title: 'Rooftop Dinner', category: 'Dinner', author: 'demo', city: 'Paris', country: 'France', lat: 48.8698, lng: 2.3075, inDays: 12, startTime: '19:30', endTime: '22:00', maxJoiners: 10, isPaid: true, about: 'Three-course dinner on a rooftop terrace with Eiffel Tower views. Split the bill, share the stories.', cover: IMG.restaurant, attendees: ['maya', 'ava'] },
  { title: 'Coffee & Co-working', category: 'Coffee', author: 'demo', city: 'London', country: 'United Kingdom', lat: 51.5246, lng: -0.0794, inDays: 4, startTime: '10:00', endTime: '14:00', maxJoiners: 8, isPaid: false, about: 'Laptop-friendly café in Shoreditch. Work a few hours, then grab lunch together.', cover: IMG.coffee, attendees: ['sofia'] },
  { title: 'Hiking Day', category: 'Hiking', author: 'emma', city: 'Lucerne', country: 'Switzerland', lat: 46.9796, lng: 8.2546, inDays: 15, startTime: '08:00', endTime: '16:00', maxJoiners: 12, isPaid: false, about: 'Full-day hike up Mount Pilatus with the cogwheel train down. Moderate fitness needed.', cover: IMG.lucerne, attendees: ['priya'] },
  { title: 'Photography Walk', category: 'Culture', author: 'sofia', city: 'Tokyo', country: 'Japan', lat: 35.7148, lng: 139.7967, inDays: 10, startTime: '16:00', endTime: '18:30', maxJoiners: 10, isPaid: false, about: 'Golden-hour walk from Asakusa to Ueno, shooting backstreets, shrines and lanterns.', cover: IMG.tokyo, attendees: ['lina'] },
  { title: 'Wine Tasting', category: 'Dinner', author: 'isabella', city: 'Rome', country: 'Italy', lat: 41.8897, lng: 12.4699, inDays: 18, startTime: '18:00', endTime: '20:30', maxJoiners: 14, isPaid: true, about: 'Six Italian wines with a sommelier in Trastevere, paired with cheese and salumi.', cover: IMG.rome, attendees: ['ava', 'camila'] },
  { title: 'Tapas Night', category: 'Dinner', author: 'camila', city: 'Barcelona', country: 'Spain', lat: 41.3851, lng: 2.1823, inDays: 7, startTime: '20:30', endTime: '23:00', maxJoiners: 12, isPaid: true, about: 'Three bars, three neighbourhoods, endless patatas bravas. Meet at the Arc de Triomf.', cover: IMG.barcelona, attendees: ['emma', 'maya'] },
  { title: 'Matcha & Temples Morning', category: 'Coffee', author: 'sofia', city: 'Kyoto', country: 'Japan', lat: 34.9671, lng: 135.7727, inDays: 21, startTime: '09:00', endTime: '11:30', maxJoiners: 8, isPaid: false, about: 'Early visit to Fushimi Inari before the crowds, then matcha at a tea house in Gion.', cover: IMG.kyoto, attendees: [] },
  { title: 'Sunrise Balloon Breakfast', category: 'Brunch', author: 'lina', city: 'Cappadocia', country: 'Türkiye', lat: 38.6431, lng: 34.8289, inDays: 25, startTime: '05:30', endTime: '08:30', maxJoiners: 16, isPaid: true, about: 'Watch the balloons rise from a viewpoint in Göreme, then a Turkish breakfast spread.', cover: IMG.cappadocia, attendees: ['isabella'] },
  { title: 'Table Mountain Sunrise Hike', category: 'Hiking', author: 'priya', city: 'Cape Town', country: 'South Africa', lat: -33.9628, lng: 18.4098, inDays: 14, startTime: '05:45', endTime: '10:00', maxJoiners: 10, isPaid: false, about: 'Platteklip Gorge at first light and cable car down. Bring water and a warm layer.', cover: IMG.capetown, attendees: ['emma'] },
];

export const DEALS = [
  { key: 'bali-spa', title: '20% off Bali Spa Retreat', partner: 'Ubud Serenity Spa', description: 'Save 20% on any full-day spa package including a Balinese massage, flower bath and herbal tea ritual.', address: 'Jl. Raya Ubud, Ubud, Bali, Indonesia', lat: -8.5069, lng: 115.2625, discount: 20, coupon: 'SELUNA20', validDays: 60, image: IMG.resort, url: 'https://example.com/deals/bali-spa' },
  { key: 'lisbon-hotel', title: 'Free night – Lisbon Boutique Hotel', partner: 'Casa Alfama Boutique Hotel', description: 'Stay 3 nights, pay for 2 in a restored townhouse in Alfama. Breakfast on the terrace included.', address: 'Rua de São Miguel, Alfama, Lisbon, Portugal', lat: 38.7116, lng: -9.1306, discount: 33, coupon: 'STAY3PAY2', validDays: 90, image: IMG.hotel, url: 'https://example.com/deals/lisbon-hotel' },
  { key: 'santorini-cruise', title: '2-for-1 Santorini Sunset Cruise', partner: 'Caldera Sail Co.', description: 'Bring a friend for free on the 5-hour catamaran cruise with BBQ dinner, hot springs and sunset at Oia.', address: 'Ammoudi Bay, Oia, Santorini, Greece', lat: 36.4614, lng: 25.3725, discount: 50, coupon: 'SUNSET241', validDays: 45, image: IMG.santorini, url: 'https://example.com/deals/santorini-cruise' },
  { key: 'kyoto-tea', title: '15% off Kyoto Tea Ceremony', partner: 'Gion Tea House', description: 'A 90-minute private tea ceremony with a tea master, including kimono rental.', address: 'Gionmachi Minamigawa, Higashiyama, Kyoto, Japan', lat: 35.0037, lng: 135.7751, discount: 15, coupon: 'MATCHA15', validDays: 75, image: IMG.kyoto, url: 'https://example.com/deals/kyoto-tea' },
  { key: 'cappadocia-balloon', title: '25% off Cappadocia Balloon Flight', partner: 'Göreme Skies Balloons', description: 'Sunrise flight with hotel pickup, champagne toast and flight certificate.', address: 'Göreme, Nevşehir, Türkiye', lat: 38.6431, lng: 34.8289, discount: 25, coupon: 'FLYHIGH25', validDays: 30, image: IMG.cappadocia, url: 'https://example.com/deals/cappadocia-balloon' },
  { key: 'barcelona-tapas', title: '10% off Barcelona Tapas Tour', partner: 'Gothic Quarter Food Walks', description: 'Small-group evening tapas walk with 4 stops, local wine and vermouth.', address: 'Plaça Reial, Barcelona, Spain', lat: 41.3802, lng: 2.1754, discount: 10, coupon: 'TAPAS10', validDays: 120, image: IMG.food, url: 'https://example.com/deals/barcelona-tapas' },
];

export const PLANS = [
  { key: 'free', name: 'Free', subtitle: 'Start exploring', price: 0, features: ['Create your profile and trips', 'Join up to 3 events per month', '5 match suggestions per day', 'Chat with your connections'] },
  { key: 'plus', name: 'Plus', subtitle: 'For frequent travellers', price: 9.99, features: ['Everything in Free', 'Unlimited match suggestions', 'See who wants to connect', 'Join unlimited events', 'Exclusive partner deals'] },
  { key: 'premium', name: 'Premium', subtitle: 'The full Seluna experience', price: 19.99, features: ['Everything in Plus', 'Verified traveller badge', 'Priority in match suggestions', 'Advanced filters (age, language, dates)', 'Priority support'] },
];

export const CONTENT: Record<string, string> = {
  disclaimer: `<h1>Disclaimer</h1>
<p>Seluna is a community platform that helps women travellers find companions, events and local recommendations. Seluna does not organise, supervise or guarantee any trip, event, meeting or service listed in the app, and is not a party to any arrangement made between members.</p>
<p>Profiles, trips and events are created by members. While we verify email addresses and act on reports, we cannot confirm the identity, intentions or background of every member. Always meet new people in public places, tell a friend where you are going, and trust your instincts. If something feels wrong, leave and report it in the app.</p>
<p>Partner deals and place information (opening hours, prices, ratings) are provided by third parties and may change without notice. Check details directly with the provider before you book or travel. Seluna is not liable for any loss, injury or damage arising from travel, meetings or purchases arranged through the app.</p>`,
  terms: `<h1>Terms &amp; Conditions</h1>
<p>By creating a Seluna account you confirm that you are at least 18 years old, that the information in your profile is accurate, and that you will use Seluna only for lawful, personal, non-commercial purposes.</p>
<p>You are responsible for everything you post. Do not share content that is hateful, harassing, sexually explicit, misleading or that infringes anyone's rights. We may remove content and suspend or close accounts that break these terms or our Community Guidelines.</p>
<p>Paid plans renew automatically until cancelled. You can cancel at any time from the subscription screen; access continues until the end of the current billing period. Prices may change with at least 30 days' notice.</p>
<p>Seluna is provided "as is". To the extent permitted by law we exclude liability for indirect or consequential losses. These terms are governed by the laws of England and Wales.</p>`,
  privacy: `<h1>Privacy Policy</h1>
<p>We collect the information you give us (name, email, photos, bio, interests, trips and events), basic device data, and — only if you allow it — your approximate location to show nearby travellers, events and places.</p>
<p>We use this data to run the service: matching you with compatible travellers, showing your trips to people you choose, sending notifications you have enabled, and keeping the community safe. We never sell your personal data. Payment details are handled by Stripe and never stored on our servers.</p>
<p>You control your visibility: hide your exact city, age or upcoming trips from your privacy settings, and block anyone at any time. You can download or delete your data by deleting your account in Settings; personal data is removed or anonymised within 30 days.</p>`,
  'community-guideline': `<h1>Community Guidelines</h1>
<p><strong>Be kind and respectful.</strong> Seluna is a space for women to travel with confidence. Harassment, hate speech, discrimination and unwanted advances are not tolerated.</p>
<p><strong>Be genuine.</strong> Use your own photos and real information. Fake profiles, scams, spam and commercial promotion are removed.</p>
<p><strong>Stay safe.</strong> Meet in public places first, keep personal details private until you trust someone, and never send money to people you met in the app.</p>
<p><strong>Report problems.</strong> Use the report and block tools whenever something feels off. Our team reviews every report, usually within 24 hours.</p>`,
  help: `<h1>Help &amp; Support</h1>
<p>Most answers are in the FAQ below. If you still need help, email our support team from Settings → Help &amp; Support and include the email address of your account.</p>
<p>For safety issues — someone making you feel unsafe, a suspicious profile or a scam — use the report button on the profile or chat so we can act quickly. In an emergency, always contact local emergency services first.</p>
<p>We usually reply within 24 hours, seven days a week.</p>`,
};

export const FAQS = [
  { question: 'How does Seluna match me with other travellers?', answer: 'We suggest women who are travelling to the same destinations around the same dates and share your interests. Tap Connect to send a request; when both of you connect, a chat opens automatically.' },
  { question: 'Is Seluna only for women?', answer: 'Yes. Seluna is built for women travelling solo or in small groups, so the community and events are women-only.' },
  { question: 'How do I verify my account?', answer: 'After signing up we email you a 4-digit code. Enter it on the verification screen. If it expired, tap "Resend code" — a new code is valid for 3 minutes.' },
  { question: 'Can I hide my location or upcoming trips?', answer: 'Yes. Go to Profile → Privacy to show only your approximate location, hide your age, or hide upcoming trips from other members.' },
  { question: 'How do I block or report someone?', answer: 'Open their profile or your chat with them and choose Block or Report. Blocked members cannot message you or see your trips. Blocked members are listed under Settings → Blocked Members.' },
  { question: 'How do events work?', answer: 'Any member can host an event. Join from the event page; you will see it under Going, and hosts see you in the members list. You can leave an event at any time.' },
  { question: 'How do I cancel my subscription?', answer: 'Open Settings → Subscription and choose Cancel. You keep your paid features until the end of the current billing period.' },
  { question: 'How do I delete my account?', answer: 'Go to Settings → Delete account. Your profile, photos, trips and events are removed and your personal data is anonymised within 30 days.' },
];
