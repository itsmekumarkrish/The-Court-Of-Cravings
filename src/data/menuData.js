export const CATEGORIES = [
  "TEA & COFFEE",
  "BEVERAGES",
  "MOJITO",
  "MILK SHAKES",
  "FRESH JUICES",
  "LASSI",
  "SODA",
  "CHAATS",
  "FRIES",
  "SANDWICHES",
  "SIGNATURE BURGERS",
  "MOMOS",
  "MAGGI",
  "COOKIES",
  "ICE CREAM",
  "COC SPECIAL"
];

export const CATEGORY_ICONS = {
  "TEA & COFFEE": "☕",
  "BEVERAGES": "🍵",
  "CHAATS": "🥟",
  "SIGNATURE BURGERS": "🍔",
  "SANDWICHES": "🥪",
  "FRIES": "🍟",
  "MOMOS": "🥟",
  "MAGGI": "🍜",
  "MOJITO": "🍹",
  "SODA": "🫧",
  "FRESH JUICES": "🧃",
  "LASSI": "🥛",
  "MILK SHAKES": "🥤",
  "COOKIES": "🍪",
  "ICE CREAM": "🍨",
  "COC SPECIAL": "⭐"
};

export const RESTAURANTS = [
  {
    id: "court-diyanvi",
    name: "The Court Of Cravings",
    branchName: "",
    shortName: "The Court Of Cravings",
    tagline: "ALL YOUR CRAVINGS SOLVED HERE",
    currency: "₹"
  }
];

// Exact Official COC Menu items & pricing from the updated menu cards
export const COC_MASTER_MENU = [
  // 1. TEA & COFFEE
  {
    id: "tc-1",
    name: "Tea",
    category: "TEA & COFFEE",
    price: 20,
    description: "Classic hot brewed Indian tea made fresh with milk and tea leaves.",
    image: "/images/food/tc-1_tea.jpg"
  },
  {
    id: "tc-3",
    name: "Jaggery Tea",
    category: "TEA & COFFEE",
    price: 25,
    description: "Healthy and traditional hot tea naturally sweetened with organic jaggery.",
    image: "/images/food/tc-3_jaggery_tea.jpg"
  },
  {
    id: "tc-2",
    name: "Coffee",
    category: "TEA & COFFEE",
    price: 25,
    description: "Hot, rich, and frothy traditional Indian filter-style coffee.",
    image: "/images/food/tc-2_coffee.jpg"
  },
  {
    id: "tc-6",
    name: "Jaggery Coffee",
    category: "TEA & COFFEE",
    price: 30,
    description: "Rich frothy Indian filter coffee naturally sweetened with organic golden jaggery.",
    image: "/images/food/tc-6_jaggery_coffee.jpg"
  },
  {
    id: "tc-5",
    name: "Peach Tea",
    category: "TEA & COFFEE",
    price: 25,
    description: "Aromatic and soothing tea brewed with juicy sweet peach flavor.",
    image: "/images/food/tc-5_peach_tea.jpg"
  },
  {
    id: "tc-4",
    name: "Lemon Tea",
    category: "TEA & COFFEE",
    price: 25,
    description: "Refreshing spiced black tea infused with fresh lemon juice.",
    image: "/images/food/tc-4_lemon_tea.jpg"
  },

  // 2. BEVERAGES
  {
    id: "hb-1",
    name: "Boost",
    category: "BEVERAGES",
    price: 25,
    description: "Hot malt-based chocolate energy drink prepared with fresh milk.",
    image: "/images/food/boost.jpg"
  },
  {
    id: "hb-2",
    name: "Horlicks",
    category: "BEVERAGES",
    price: 25,
    description: "Comforting, warm, and wholesome malted milk beverage.",
    image: "/images/food/horlicks.jpg"
  },
  {
    id: "hb-3",
    name: "Hot Badam Milk",
    category: "BEVERAGES",
    price: 25,
    description: "Warm fragrant milk infused with crushed almonds, pistachios, and saffron.",
    image: "/images/food/masala_milk.jpg"
  },
  {
    id: "hb-6",
    name: "Cold Badam Milk",
    category: "BEVERAGES",
    price: 30,
    description: "Chilled creamy saffron almond milk topped with sliced almonds and pistachios.",
    image: "/images/food/cold_badam_milk.jpg"
  },

  // 3. CHAATS
  {
    id: "ch-1",
    name: "Pani Puri",
    category: "CHAATS",
    price: 59,
    description: "Crispy hollow puris served with spiced potato filling, sweet date chutney, and chilled tangy mint pani.",
    image: "/images/food/pani_puri.jpg"
  },
  {
    id: "ch-2",
    name: "Masala Puri",
    category: "CHAATS",
    price: 59,
    description: "Crushed puris topped with hot spicy dried green peas gravy, onions, and fine coriander.",
    image: "/images/food/masala_puri.jpg"
  },
  {
    id: "ch-3",
    name: "Dahi Puri",
    category: "CHAATS",
    price: 69,
    description: "Golden puris stuffed with potatoes, whipped sweetened yogurt, chutneys, and crispy sev.",
    image: "/images/food/dahi_puri.jpg"
  },
  {
    id: "ch-4",
    name: "Sev Puri",
    category: "CHAATS",
    price: 59,
    description: "Crisp flat papdis topped with diced potatoes, onions, tomato chutneys, and a mountain of nylon sev.",
    image: "/images/food/sev_puri.jpg"
  },
  {
    id: "ch-5",
    name: "Unde Masala",
    category: "CHAATS",
    price: 59,
    description: "Crispy fried snack balls tossed in sweet, tangy, and zesty chaat masalas with fresh herbs.",
    image: "/images/food/unde_masala.jpg"
  },
  {
    id: "ch-6",
    name: "Chips Masala",
    category: "CHAATS",
    price: 59,
    description: "Crispy potato chips tossed with chopped onions, tomatoes, coriander, sev, and tangy chaat masala.",
    image: "/images/food/chips_masala.jpg"
  },

  // 4. SIGNATURE BURGERS
  {
    id: "bg-1",
    name: "Aloo Tikki Burger",
    category: "SIGNATURE BURGERS",
    price: 89,
    description: "Crispy spiced potato patty with freshly sliced tomatoes, onions, and tangy burger mayo.",
    image: "/images/food/bg-1_aloo_tikki_burgers.jpg"
  },
  {
    id: "bg-2",
    name: "Mix Veg Tikki Burger",
    category: "SIGNATURE BURGERS",
    price: 89,
    description: "Crisp garden vegetable patty topped with lettuce, pickled cucumbers, and house herb sauce.",
    image: "/images/food/bg-2_mix_veg_tikki_burgers.jpg"
  },
  {
    id: "bg-3",
    name: "Paneer Tikki Burger",
    category: "SIGNATURE BURGERS",
    price: 129,
    description: "Grilled marinated paneer patty infused with tandoori spices and creamy mint mayo.",
    image: "/images/food/bg-3_paneer_tikki_burgers.jpg"
  },
  {
    id: "bg-4",
    name: "Cheese Burger",
    category: "SIGNATURE BURGERS",
    price: 109,
    description: "Golden veg patty crowned with melted cheddar cheese slice and rich thousand island dressing.",
    image: "/images/food/bg-4_cheese_burgers.jpg"
  },

  // 5. SANDWICHES
  {
    id: "sw-1",
    name: "Veg Sandwich",
    category: "SANDWICHES",
    price: 79,
    description: "Fresh bread filled with crisp cucumber, ripe tomatoes, onions, and mint butter.",
    image: "/images/food/sw-1_veg_sandwich.jpg"
  },
  {
    id: "sw-2",
    name: "Cheese Sandwich",
    category: "SANDWICHES",
    price: 89,
    description: "Toasted sandwich generously layered with shredded Amul cheese and mild spices.",
    image: "/images/food/sw-2_cheese_sandwich.jpg"
  },
  {
    id: "sw-3",
    name: "Paneer Sandwich",
    category: "SANDWICHES",
    price: 129,
    description: "Tender spiced cottage cheese cubes tossed with capsicum and toasted to perfection.",
    image: "/images/food/sw-3_paneer_sandwich.jpg"
  },
  {
    id: "sw-4",
    name: "Corn Cheese Sandwich",
    category: "SANDWICHES",
    price: 109,
    description: "Sweet golden American corn kernels smothered with melted mozzarella cheese.",
    image: "/images/food/sw-4_corn_cheese_sandwich.jpg"
  },
  {
    id: "sw-5",
    name: "Grilled Veg Sandwich",
    category: "SANDWICHES",
    price: 89,
    description: "Classic Mumbai-style spiced potato masala sandwich grilled crispy with green chutney and butter.",
    image: "/images/food/sw-5_grilled_veg_sandwich.jpg"
  },

  // 6. FRIES
  {
    id: "fr-1",
    name: "Salted Fries",
    category: "FRIES",
    price: 79,
    description: "Classic golden french fries sprinkled lightly with sea salt.",
    image: "/images/food/fr-1_salted_fries.jpg"
  },
  {
    id: "fr-2",
    name: "Peri Peri Fries",
    category: "FRIES",
    price: 89,
    description: "Crispy french fries tossed with zesty and fiery African peri-peri spice mix.",
    image: "/images/food/fr-2_peri_peri_fries.jpg"
  },
  {
    id: "fr-3",
    name: "Loaded Cheese Fries",
    category: "FRIES",
    price: 109,
    description: "Hot crispy fries drenched in rich liquid cheddar cheese sauce and jalapeño bits.",
    image: "/images/food/loaded_cheese_fries.jpg"
  },
  {
    id: "fr-4",
    name: "Masala Fries",
    category: "FRIES",
    price: 89,
    description: "Crunchy potato batons seasoned with our signature chatpata street masala.",
    image: "/images/food/fr-4_malasa_fries.jpg"
  },
  {
    id: "fr-5",
    name: "Cheesy Peri Peri Fries",
    category: "FRIES",
    price: 99,
    description: "The ultimate combination of spicy peri-peri dust and rich gooey cheese sauce.",
    image: "/images/food/loaded_cheese_fries.jpg"
  },

  // 7. MOMOS
  {
    id: "mm-1",
    name: "Veg Momo",
    category: "MOMOS",
    price: 89,
    description: "Steamed translucent dumplings filled with minced cabbage, carrots, and onions, served with spicy red chutney.",
    image: "/images/food/veg_momo.jpg"
  },
  {
    id: "mm-2",
    name: "Paneer Momo",
    category: "MOMOS",
    price: 99,
    description: "Steamed soft momos stuffed with spiced grated paneer and herbs.",
    image: "/images/food/paneer_momo.jpg"
  },
  {
    id: "mm-3",
    name: "Fried Veg Momo",
    category: "MOMOS",
    price: 89,
    description: "Golden crispy fried vegetable momos served with creamy mayonnaise and fiery garlic dip.",
    image: "/images/food/fried_momo.jpg"
  },
  {
    id: "mm-4",
    name: "Fried Paneer Momo",
    category: "MOMOS",
    price: 99,
    description: "Crunchy fried momos packed with soft spiced paneer filling.",
    image: "/images/food/fried_momo.jpg"
  },
  {
    id: "mm-5",
    name: "Corn Cheese Momo",
    category: "MOMOS",
    price: 99,
    description: "Delightful momos stuffed with sweet corn and melted gooey cheese.",
    image: "/images/food/corn_cheese_momo.jpg"
  },

  // 8. MAGGI (100% PURE VEG - NO EGGS)
  {
    id: "mg-1",
    name: "Plain Maggi",
    category: "MAGGI",
    price: 59,
    description: "Classic 2-minute Masala Maggi noodles cooked hot with butter.",
    image: "/images/food/plain_maggi.jpg"
  },
  {
    id: "mg-2",
    name: "Veg Maggi",
    category: "MAGGI",
    price: 69,
    description: "Maggi noodles tossed with sauteed onions, capsicum, peas, and green chillies.",
    image: "/images/food/veg_maggi.jpg"
  },
  {
    id: "mg-3",
    name: "Corn Cheese Maggi",
    category: "MAGGI",
    price: 89,
    description: "Maggi cooked with sweet American corn and loaded with melted mozzarella cheese.",
    image: "/images/food/cheese_maggi.jpg"
  },
  {
    id: "mg-4",
    name: "Cheese Garlic Maggi",
    category: "MAGGI",
    price: 79,
    description: "Aromatic garlic butter tadka infused into spicy Maggi with grated cheese.",
    image: "/images/food/mg-4_cheese_garlic_maggi.jpg"
  },
  {
    id: "mg-5",
    name: "Masala Maggi",
    category: "MAGGI",
    price: 79,
    description: "Extra spicy roadside-style Maggi prepared with special roasted spices and herbs.",
    image: "/images/food/masala_maggi.jpg"
  },

  // 9. MOJITO
  {
    id: "mj-1",
    name: "Virgin Mojito",
    category: "MOJITO",
    price: 89,
    description: "Crisp muddled mint leaves, fresh lime chunks, sugar, and sparkling soda.",
    image: "/images/food/virgin_mojito.jpg"
  },
  {
    id: "mj-2",
    name: "Mango Breeze",
    category: "MOJITO",
    price: 99,
    description: "Luscious mango nectar shaken with fresh mint, lime, and chilled sparkling fizz.",
    image: "/images/food/mango_breeze.jpg"
  },
  {
    id: "mj-3",
    name: "Fruit Punch",
    category: "MOJITO",
    price: 99,
    description: "Vibrant tropical mix of multi-fruit juices topped with crushed ice and soda.",
    image: "/images/food/fruit_punch.jpg"
  },
  {
    id: "mj-4",
    name: "Blue Ocean",
    category: "MOJITO",
    price: 79,
    description: "Electric blue citrus curacao cooler blended with mint, lemon, and fizz.",
    image: "/images/food/blue_ocean.jpg"
  },
  {
    id: "mj-5",
    name: "Orange Blossom",
    category: "MOJITO",
    price: 99,
    description: "Zesty sun-ripened orange syrup muddled with mint and topped with chilled soda.",
    image: "/images/food/orange_blossom.jpg"
  },
  {
    id: "mj-6",
    name: "Pineapple Mojito",
    category: "MOJITO",
    price: 79,
    description: "Sweet tropical pineapple muddled with fresh mint, lime juice, and sparkling soda.",
    image: "/images/food/pineapple_mojito.jpg"
  },
  {
    id: "mj-7",
    name: "Mango Mojito",
    category: "MOJITO",
    price: 79,
    description: "Chilled Alphonso mango puree layered with fresh mint, lime, and sparkling soda.",
    image: "/images/food/mango_mojito.jpg"
  },
  {
    id: "mj-8",
    name: "Strawberry Mojito",
    category: "MOJITO",
    price: 79,
    description: "Fresh crushed strawberries muddled with garden mint, lime, and fizzy soda.",
    image: "/images/food/strawberry_mojito.jpg"
  },

  // 10. SODA
  {
    id: "sd-1",
    name: "Plain Soda",
    category: "SODA",
    price: 59,
    description: "Chilled sparkling club soda served over ice with a fresh lime wedge.",
    image: "/images/food/plain_soda.jpg"
  },
  {
    id: "sd-2",
    name: "Mango Soda",
    category: "SODA",
    price: 69,
    description: "Fizzy chilled soda infused with sweet tropical mango flavor.",
    image: "/images/food/mango_soda.jpg"
  },
  {
    id: "sd-3",
    name: "Orange Soda",
    category: "SODA",
    price: 69,
    description: "Refreshing sparkling orange cooler served over ice.",
    image: "/images/food/orange_soda.jpg"
  },
  {
    id: "sd-4",
    name: "Pineapple Soda",
    category: "SODA",
    price: 69,
    description: "Crisp bubbly pineapple soda bursting with tangy sweetness.",
    image: "/images/food/pineapple_soda.jpg"
  },
  {
    id: "sd-5",
    name: "Strawberry Soda",
    category: "SODA",
    price: 69,
    description: "Sparkling berry cooler blended with sweet strawberry syrup and ice.",
    image: "/images/food/strawberry_soda.jpg"
  },
  {
    id: "sd-6",
    name: "Mint Lime Soda",
    category: "SODA",
    price: 69,
    description: "Classic Indian cafe fresh lime and crushed mint sparkling cooler.",
    image: "/images/food/mint_lime_soda.jpg"
  },

  // 11. FRESH JUICES
  {
    id: "fj-1",
    name: "Watermelon Juice",
    category: "FRESH JUICES",
    price: 69,
    description: "100% freshly pressed hydrating summer watermelon juice.",
    image: "/images/food/watermelon_juice.jpg"
  },
  {
    id: "fj-2",
    name: "Mosambi Juice",
    category: "FRESH JUICES",
    price: 69,
    description: "Freshly squeezed sweet lime juice served with a pinch of black salt.",
    image: "/images/food/mosambi_juice.jpg"
  },
  {
    id: "fj-3",
    name: "Orange Juice",
    category: "FRESH JUICES",
    price: 69,
    description: "Pure natural juice squeezed straight from ripe, juicy oranges.",
    image: "/images/food/orange_juice.jpg"
  },
  {
    id: "fj-4",
    name: "Pineapple Juice",
    category: "FRESH JUICES",
    price: 69,
    description: "Sweet and tangy tropical pineapple juice cold-pressed fresh to order.",
    image: "/images/food/pineapple_juice.jpg"
  },
  {
    id: "fj-5",
    name: "Apple Juice",
    category: "FRESH JUICES",
    price: 89,
    description: "Crisp and refreshing pure red apple juice packed with natural sweetness.",
    image: "/images/food/apple_juice.jpg"
  },
  {
    id: "fj-6",
    name: "Pomegranate Juice",
    category: "FRESH JUICES",
    price: 89,
    description: "Antioxidant-rich ruby-red pomegranate juice freshly pressed to order.",
    image: "/images/food/pomegranate_juice.jpg"
  },
  {
    id: "fj-7",
    name: "Muskmelon Juice",
    category: "FRESH JUICES",
    price: 79,
    description: "Cool, naturally sweet blended ripe muskmelon juice.",
    image: "/images/food/muskmelon_juice.jpg"
  },
  {
    id: "fj-8",
    name: "Butter Fruit Juice",
    category: "FRESH JUICES",
    price: 99,
    description: "Thick, velvety fresh avocado (butter fruit) juice lightly sweetened to perfection.",
    image: "/images/food/butter_fruit_juice.jpg"
  },
  {
    id: "fj-9",
    name: "Lime Juice",
    category: "FRESH JUICES",
    price: 39,
    description: "Zesty freshly squeezed lime juice chilled over ice.",
    image: "/images/food/lime_juice.jpg"
  },
  {
    id: "fj-10",
    name: "Dragon Fruit Juice",
    category: "FRESH JUICES",
    price: 89,
    description: "Vibrant, refreshing exotic pink dragon fruit juice pressed fresh.",
    image: "/images/food/dragon_fruit_juice.jpg"
  },

  // 12. LASSI
  {
    id: "ls-1",
    name: "Plain Lassi",
    category: "LASSI",
    price: 59,
    description: "Traditional thick, creamy churned sweet curd lassi served chilled.",
    image: "/images/food/plain_lassi.jpg"
  },
  {
    id: "ls-2",
    name: "Mango Lassi",
    category: "LASSI",
    price: 69,
    description: "Rich velvety yogurt lassi blended with sweet ripe mango pulp.",
    image: "/images/food/mango_lassi.jpg"
  },
  {
    id: "ls-3",
    name: "Orange Lassi",
    category: "LASSI",
    price: 69,
    description: "Refreshing citrus-infused sweet yogurt lassi served chilled.",
    image: "/images/food/orange_lassi.jpg"
  },
  {
    id: "ls-4",
    name: "Pineapple Lassi",
    category: "LASSI",
    price: 69,
    description: "Smooth creamy yogurt lassi blended with sweet tropical pineapple.",
    image: "/images/food/pineapple_lassi.jpg"
  },
  {
    id: "ls-5",
    name: "Strawberry Lassi",
    category: "LASSI",
    price: 69,
    description: "Chilled pink yogurt lassi swirled with juicy strawberry flavor.",
    image: "/images/food/strawberry_lassi.jpg"
  },

  // 13. MILK SHAKES
  {
    id: "ms-1",
    name: "Chikoo Shake",
    category: "MILK SHAKES",
    price: 89,
    description: "Creamy milkshake blended with sweet fresh sapota (chikoo) fruit and milk.",
    image: "/images/food/chikoo_shake.jpg"
  },
  {
    id: "ms-2",
    name: "Mango Shake",
    category: "MILK SHAKES",
    price: 89,
    description: "Thick luscious milkshake made with natural Alphonso mango pulp and ice cream.",
    image: "/images/food/mango_shake.jpg"
  },
  {
    id: "ms-3",
    name: "Apple Shake",
    category: "MILK SHAKES",
    price: 99,
    description: "Wholesome shake blended with fresh crunchy apples and chilled creamy milk.",
    image: "/images/food/apple_shake.jpg"
  },
  {
    id: "ms-4",
    name: "Cold Coffee",
    category: "MILK SHAKES",
    price: 99,
    description: "Classic thick and frothy blended cold coffee topped with cocoa drizzle.",
    image: "/images/food/cold_coffee.jpg"
  },
  {
    id: "ms-5",
    name: "Chocolate Shake",
    category: "MILK SHAKES",
    price: 89,
    description: "Rich dark chocolate syrup blended with ice cream and creamy milk.",
    image: "/images/food/chocolate_shake.jpg"
  },
  {
    id: "ms-6",
    name: "Pomegranate Shake",
    category: "MILK SHAKES",
    price: 99,
    description: "Creamy ruby-pink milkshake blended with fresh pomegranate juice and milk.",
    image: "/images/food/pomegranate_shake.jpg"
  },
  {
    id: "ms-7",
    name: "Muskmelon Shake",
    category: "MILK SHAKES",
    price: 89,
    description: "Silky chilled milkshake made with ripe muskmelon and creamy milk.",
    image: "/images/food/muskmelon_shake.jpg"
  },
  {
    id: "ms-8",
    name: "Strawberry Shake",
    category: "MILK SHAKES",
    price: 89,
    description: "Thick pink milkshake blended with sweet strawberries and ice cream.",
    image: "/images/food/strawberry_shake.jpg"
  },
  {
    id: "ms-9",
    name: "Pista Shake",
    category: "MILK SHAKES",
    price: 89,
    description: "Rich nutty pistachio milkshake topped with crushed pistachios.",
    image: "/images/food/pista_shake.jpg"
  },
  {
    id: "ms-10",
    name: "Vanilla Shake",
    category: "MILK SHAKES",
    price: 89,
    description: "Classic smooth and creamy vanilla ice cream milkshake.",
    image: "/images/food/vanilla_shake.jpg"
  },

  // 14. COOKIES
  {
    id: "ck-1",
    name: "Salted Cookies",
    category: "COOKIES",
    price: 10,
    description: "Crisp, buttery bakery salted biscuits ideal with hot tea or coffee.",
    image: "/images/food/salted_cookies.jpg"
  },
  {
    id: "ck-2",
    name: "Spicy Cookies",
    category: "COOKIES",
    price: 10,
    description: "Crunchy masala bakery cookies seasoned with mild chilli and herbs.",
    image: "/images/food/spicy_cookies.jpg"
  },
  {
    id: "ck-3",
    name: "Peanut Cookies",
    category: "COOKIES",
    price: 15,
    description: "Nutty golden-baked cookies loaded with crunchy roasted peanuts.",
    image: "/images/food/peanut_cookies.jpg"
  },
  {
    id: "ck-4",
    name: "Coconut Cookies",
    category: "COOKIES",
    price: 15,
    description: "Sweet, melt-in-the-mouth bakery cookies baked with toasted coconut.",
    image: "/images/food/coconut_cookies.jpg"
  },
  {
    id: "ck-5",
    name: "Ragi Cookies",
    category: "COOKIES",
    price: 10,
    description: "Wholesome crispy finger millet (ragi) cookies baked fresh.",
    image: "/images/food/ragi_cookies.jpg"
  },

  // 15. ICE CREAM
  {
    id: "ic-1",
    name: "1 Scoop Ice Cream",
    category: "ICE CREAM",
    price: 39,
    description: "Single generous scoop of creamy classic ice cream served chilled.",
    image: "/images/food/ice_cream_1_scoop.jpg"
  },
  {
    id: "ic-2",
    name: "2 Scoop Ice Cream",
    category: "ICE CREAM",
    price: 59,
    description: "Double scoop serving of smooth, creamy ice cream in a chilled bowl.",
    image: "/images/food/ice_cream_2_scoop.jpg"
  },
  {
    id: "ic-3",
    name: "Butter Scotch 1 Scoop",
    category: "ICE CREAM",
    price: 49,
    description: "Single scoop of rich butterscotch ice cream with crunchy caramel praline bits.",
    image: "/images/food/butterscotch_1_scoop.jpg"
  },
  {
    id: "ic-4",
    name: "Butter Scotch 2 Scoop",
    category: "ICE CREAM",
    price: 79,
    description: "Double scoop of golden butterscotch ice cream loaded with caramel crunch.",
    image: "/images/food/butterscotch_2_scoop.jpg"
  },
  {
    id: "ic-5",
    name: "Special COC Gudbud",
    category: "ICE CREAM",
    price: 109,
    description: "Our signature layered Gudbud sundae with multiple ice cream scoops, fruits, jelly, nuts, and syrup.",
    image: "/images/food/coc_gudbud.jpg"
  },

  // 16. COC SPECIAL
  {
    id: "sp-1",
    name: "Kannur Cocktail",
    category: "COC SPECIAL",
    price: 109,
    description: "Authentic Kerala-style thick layered cocktail with papaya, dates, dry fruits, nuts, and ice cream.",
    image: "/images/food/kannur_cocktail.jpg"
  },
  {
    id: "sp-2",
    name: "Fruit Salad with Ice Cream",
    category: "COC SPECIAL",
    price: 89,
    description: "Freshly chopped seasonal fruit salad crowned with a creamy scoop of vanilla ice cream.",
    image: "/images/food/fruit_salad_ice_cream.jpg"
  },
  {
    id: "sp-3",
    name: "Mixed Fruit Bowl",
    category: "COC SPECIAL",
    price: 69,
    description: "Refreshing healthy bowl of freshly cut seasonal fruits.",
    image: "/images/food/mixed_fruit_bowl.jpg"
  },
  {
    id: "sp-4",
    name: "Sprouts Protein Bowl",
    category: "COC SPECIAL",
    price: 89,
    description: "Nutritious fresh sprouts bowl tossed with crunchy veggies, herbs, and zesty lemon.",
    image: "/images/food/sprouts_protein_bowl.jpg"
  },
  {
    id: "sp-5",
    name: "Toasted Sprouts",
    category: "COC SPECIAL",
    price: 89,
    description: "Warm pan-toasted sprouts seasoned with mild spices, onions, and fresh coriander.",
    image: "/images/food/toasted_sprouts.jpg"
  }
];

export const MENU_ITEMS = {
  "court-diyanvi": COC_MASTER_MENU
};

// ============================================================================
// COC HD (HOTEL ONLY) SEPARATE MENU — 86 ITEMS
// ============================================================================

export const HD_CATEGORIES = [
  "TEA & COFFEE",
  "CHAATS",
  "BEVERAGES",
  "SIGNATURE BURGERS",
  "FRIES",
  "MOJITO",
  "MILK SHAKES",
  "MOMOS",
  "MAGGI",
  "SANDWICHES",
  "FRESH JUICES",
  "COOKIES",
  "ICE CREAM",
  "COCKTAIL",
  "SODA",
  "LASSI",
  "BUTTER MILK",
  "SALAD"
];

export const HD_CATEGORY_ICONS = {
  ...CATEGORY_ICONS,
  "COCKTAIL": "🍹",
  "BUTTER MILK": "🥛",
  "SALAD": "🥗"
};

export const COC_HD_MENU = [
  // 1. TEA & COFFEE (HD)
  {
    id: "hd-tc-1",
    name: "HD Tea",
    category: "TEA & COFFEE",
    price: 20,
    description: "Classic hot brewed Indian tea prepared fresh for hotel service.",
    image: "/images/food/tc-1_tea.jpg"
  },
  {
    id: "hd-tc-2",
    name: "HD Jaggery Coffee",
    category: "TEA & COFFEE",
    price: 20,
    description: "Hot frothy Indian filter coffee sweetened naturally with organic jaggery.",
    image: "/images/food/tc-6_jaggery_coffee.jpg"
  },
  {
    id: "hd-tc-3",
    name: "HD Coffee",
    category: "TEA & COFFEE",
    price: 20,
    description: "Hot, rich, and frothy traditional Indian filter-style coffee.",
    image: "/images/food/tc-2_coffee.jpg"
  },
  {
    id: "hd-tc-4",
    name: "HD Jaggery Tea",
    category: "TEA & COFFEE",
    price: 20,
    description: "Traditional hot tea naturally sweetened with organic jaggery.",
    image: "/images/food/tc-3_jaggery_tea.jpg"
  },
  {
    id: "hd-tc-5",
    name: "HD Lemon Tea",
    category: "TEA & COFFEE",
    price: 20,
    description: "Refreshing spiced black tea infused with fresh lemon juice.",
    image: "/images/food/tc-4_lemon_tea.jpg"
  },
  {
    id: "hd-tc-6",
    name: "HD Peach Tea",
    category: "TEA & COFFEE",
    price: 20,
    description: "Aromatic soothing tea brewed with sweet peach flavor.",
    image: "/images/food/tc-5_peach_tea.jpg"
  },

  // 2. CHAATS (HD)
  {
    id: "hd-ch-1",
    name: "HD Pani Puri",
    category: "CHAATS",
    price: 59,
    description: "Crispy hollow puris served with spiced potato filling and tangy mint pani.",
    image: "/images/food/pani_puri.jpg"
  },
  {
    id: "hd-ch-2",
    name: "HD Masala Puri",
    category: "CHAATS",
    price: 59,
    description: "Crushed puris topped with hot spicy dried peas gravy, onions, and coriander.",
    image: "/images/food/masala_puri.jpg"
  },
  {
    id: "hd-ch-3",
    name: "HD Dahi Puri",
    category: "CHAATS",
    price: 69,
    description: "Golden puris stuffed with potatoes, sweetened yogurt, chutneys, and crispy sev.",
    image: "/images/food/dahi_puri.jpg"
  },
  {
    id: "hd-ch-4",
    name: "HD Sev Puri",
    category: "CHAATS",
    price: 59,
    description: "Crisp flat papdis topped with potatoes, onions, chutneys, and nylon sev.",
    image: "/images/food/sev_puri.jpg"
  },
  {
    id: "hd-ch-5",
    name: "HD Unde Masala",
    category: "CHAATS",
    price: 59,
    description: "Crispy fried snack balls tossed in tangy and zesty chaat masalas.",
    image: "/images/food/unde_masala.jpg"
  },

  // 3. BEVERAGES (HD)
  {
    id: "hd-bv-1",
    name: "HD Boost",
    category: "BEVERAGES",
    price: 20,
    description: "Hot malt-based chocolate energy drink prepared with fresh milk.",
    image: "/images/food/boost.jpg"
  },
  {
    id: "hd-bv-2",
    name: "HD Horlicks",
    category: "BEVERAGES",
    price: 20,
    description: "Warm and wholesome malted milk beverage.",
    image: "/images/food/horlicks.jpg"
  },
  {
    id: "hd-bv-3",
    name: "HD Hot Badam Milk",
    category: "BEVERAGES",
    price: 20,
    description: "Warm fragrant milk infused with crushed almonds, pistachios, and saffron.",
    image: "/images/food/masala_milk.jpg"
  },
  {
    id: "hd-bv-4",
    name: "HD Cold Badam Milk",
    category: "BEVERAGES",
    price: 20,
    description: "Chilled creamy saffron almond milk topped with sliced almonds and pistachios.",
    image: "/images/food/cold_badam_milk.jpg"
  },

  // 4. SIGNATURE BURGERS (HD)
  {
    id: "hd-bg-1",
    name: "HD Aloo Tikki Burgers",
    category: "SIGNATURE BURGERS",
    price: 89,
    description: "Crispy spiced potato patty with sliced tomatoes, onions, and burger mayo.",
    image: "/images/food/bg-1_aloo_tikki_burgers.jpg"
  },
  {
    id: "hd-bg-2",
    name: "HD Paneer Tikki Burgers",
    category: "SIGNATURE BURGERS",
    price: 109,
    description: "Grilled marinated paneer patty infused with tandoori spices and creamy mint mayo.",
    image: "/images/food/bg-3_paneer_tikki_burgers.jpg"
  },
  {
    id: "hd-bg-3",
    name: "HD Cheese Burgers",
    category: "SIGNATURE BURGERS",
    price: 109,
    description: "Golden veg patty crowned with melted cheddar cheese slice and dressing.",
    image: "/images/food/bg-4_cheese_burgers.jpg"
  },
  {
    id: "hd-bg-4",
    name: "HD Double Tikki Burgers",
    category: "SIGNATURE BURGERS",
    price: 129,
    description: "Two crispy patties stacked with double sauce and crisp salad in a toasted bun.",
    image: "/images/food/bg-5_double_tikki_burgers.jpg"
  },

  // 5. FRIES (HD)
  {
    id: "hd-fr-1",
    name: "HD Salted Fries",
    category: "FRIES",
    price: 60,
    description: "Classic golden french fries lightly sprinkled with sea salt.",
    image: "/images/food/fr-1_salted_fries.jpg"
  },
  {
    id: "hd-fr-2",
    name: "HD Peri Peri Fries",
    category: "FRIES",
    price: 60,
    description: "Crispy french fries tossed with zesty peri-peri spice mix.",
    image: "/images/food/fr-2_peri_peri_fries.jpg"
  },

  // 6. MOJITO (HD)
  {
    id: "hd-mj-1",
    name: "HD Virgin Mojito",
    category: "MOJITO",
    price: 40,
    description: "Crisp muddled mint leaves, fresh lime, sugar, and sparkling soda.",
    image: "/images/food/virgin_mojito.jpg"
  },
  {
    id: "hd-mj-2",
    name: "HD Mango Breeze",
    category: "MOJITO",
    price: 40,
    description: "Luscious mango nectar shaken with fresh mint, lime, and chilled fizz.",
    image: "/images/food/mango_breeze.jpg"
  },
  {
    id: "hd-mj-3",
    name: "HD Fruit Punch",
    category: "MOJITO",
    price: 60,
    description: "Vibrant tropical mix of multi-fruit juices topped with crushed ice and soda.",
    image: "/images/food/fruit_punch.jpg"
  },
  {
    id: "hd-mj-4",
    name: "HD Blue Ocean",
    category: "MOJITO",
    price: 35,
    description: "Electric blue citrus curacao cooler blended with mint, lemon, and fizz.",
    image: "/images/food/blue_ocean.jpg"
  },
  {
    id: "hd-mj-5",
    name: "HD Orange Blossom",
    category: "MOJITO",
    price: 40,
    description: "Zesty sun-ripened orange syrup muddled with mint and chilled soda.",
    image: "/images/food/orange_blossom.jpg"
  },

  // 7. MILK SHAKES (HD)
  {
    id: "hd-ms-1",
    name: "HD Chikoo Milk Shake",
    category: "MILK SHAKES",
    price: 60,
    description: "Creamy milkshake blended with sweet fresh sapota (chikoo) fruit and milk.",
    image: "/images/food/chikoo_shake.jpg"
  },
  {
    id: "hd-ms-2",
    name: "HD Mango Milk Shake",
    category: "MILK SHAKES",
    price: 60,
    description: "Thick luscious milkshake made with natural Alphonso mango pulp.",
    image: "/images/food/mango_shake.jpg"
  },
  {
    id: "hd-ms-3",
    name: "HD Apple Milk Shake",
    category: "MILK SHAKES",
    price: 60,
    description: "Wholesome shake blended with fresh apples and chilled creamy milk.",
    image: "/images/food/apple_shake.jpg"
  },
  {
    id: "hd-ms-4",
    name: "HD Pomegranate Milk Shake",
    category: "MILK SHAKES",
    price: 60,
    description: "Creamy ruby-pink milkshake blended with fresh pomegranate juice and milk.",
    image: "/images/food/pomegranate_shake.jpg"
  },
  {
    id: "hd-ms-5",
    name: "HD Cold Coffee",
    category: "MILK SHAKES",
    price: 60,
    description: "Classic thick and frothy blended cold coffee topped with cocoa drizzle.",
    image: "/images/food/cold_coffee.jpg"
  },
  {
    id: "hd-ms-6",
    name: "HD Chocolate Milk Shake",
    category: "MILK SHAKES",
    price: 60,
    description: "Rich dark chocolate syrup blended with ice cream and creamy milk.",
    image: "/images/food/chocolate_shake.jpg"
  },
  {
    id: "hd-ms-7",
    name: "HD Muskmelon Milk Shake",
    category: "MILK SHAKES",
    price: 60,
    description: "Silky chilled milkshake made with ripe muskmelon and creamy milk.",
    image: "/images/food/muskmelon_shake.jpg"
  },
  {
    id: "hd-ms-8",
    name: "HD Strawberry Milk Shake",
    category: "MILK SHAKES",
    price: 60,
    description: "Thick pink milkshake blended with sweet strawberries and ice cream.",
    image: "/images/food/strawberry_shake.jpg"
  },
  {
    id: "hd-ms-9",
    name: "HD ButterScotch Milk Shake",
    category: "MILK SHAKES",
    price: 60,
    description: "Rich caramel butterscotch milkshake topped with crunchy praline.",
    image: "/images/food/butterscotch_shake.jpg"
  },
  {
    id: "hd-ms-10",
    name: "HD Pista Milk Shake",
    category: "MILK SHAKES",
    price: 60,
    description: "Rich nutty pistachio milkshake topped with crushed pistachios.",
    image: "/images/food/pista_shake.jpg"
  },
  {
    id: "hd-ms-11",
    name: "HD Blackcurrant Milk Shake",
    category: "MILK SHAKES",
    price: 60,
    description: "Velvety purple blackcurrant berry milkshake blended with ice cream.",
    image: "/images/food/blackcurrant_shake.jpg"
  },
  {
    id: "hd-ms-12",
    name: "HD Vanilla Milk Shake",
    category: "MILK SHAKES",
    price: 60,
    description: "Classic smooth and creamy vanilla ice cream milkshake.",
    image: "/images/food/vanilla_shake.jpg"
  },

  // 8. MOMOS (HD)
  {
    id: "hd-mm-1",
    name: "HD Veg Momos",
    category: "MOMOS",
    price: 80,
    description: "Steamed dumplings filled with minced cabbage, carrots, and herbs.",
    image: "/images/food/veg_momo.jpg"
  },
  {
    id: "hd-mm-2",
    name: "HD Paneer Momos",
    category: "MOMOS",
    price: 80,
    description: "Steamed soft momos stuffed with spiced grated paneer and herbs.",
    image: "/images/food/paneer_momo.jpg"
  },
  {
    id: "hd-mm-3",
    name: "HD Fried Veg Momos",
    category: "MOMOS",
    price: 80,
    description: "Golden crispy fried vegetable momos served with spicy dip.",
    image: "/images/food/fried_momo.jpg"
  },
  {
    id: "hd-mm-4",
    name: "HD Fried Paneer Momos",
    category: "MOMOS",
    price: 80,
    description: "Crunchy fried momos packed with soft spiced paneer filling.",
    image: "/images/food/fried_momo.jpg"
  },
  {
    id: "hd-mm-5",
    name: "HD Corn Cheese Momos",
    category: "MOMOS",
    price: 80,
    description: "Steamed momos stuffed with sweet corn and melted cheese.",
    image: "/images/food/corn_cheese_momo.jpg"
  },

  // 9. MAGGI (HD)
  {
    id: "hd-mg-1",
    name: "HD Plain Maggi",
    category: "MAGGI",
    price: 59,
    description: "Classic Masala Maggi noodles cooked hot with butter.",
    image: "/images/food/plain_maggi.jpg"
  },
  {
    id: "hd-mg-2",
    name: "HD Veg Maggi",
    category: "MAGGI",
    price: 69,
    description: "Maggi noodles tossed with sauteed onions, capsicum, and peas.",
    image: "/images/food/veg_maggi.jpg"
  },
  {
    id: "hd-mg-3",
    name: "HD Corn Cheese Maggi",
    category: "MAGGI",
    price: 89,
    description: "Maggi cooked with sweet corn and melted mozzarella cheese.",
    image: "/images/food/cheese_maggi.jpg"
  },
  {
    id: "hd-mg-4",
    name: "HD Masala Maggi",
    category: "MAGGI",
    price: 79,
    description: "Extra spicy roadside-style Maggi prepared with roasted spices.",
    image: "/images/food/masala_maggi.jpg"
  },

  // 10. SANDWICHES (HD)
  {
    id: "hd-sw-1",
    name: "HD Veg Sandwich",
    category: "SANDWICHES",
    price: 69,
    description: "Fresh bread filled with crisp cucumber, tomatoes, onions, and mint butter.",
    image: "/images/food/sw-1_veg_sandwich.jpg"
  },
  {
    id: "hd-sw-2",
    name: "HD Cheese Sandwich",
    category: "SANDWICHES",
    price: 80,
    description: "Toasted sandwich generously layered with shredded Amul cheese.",
    image: "/images/food/sw-2_cheese_sandwich.jpg"
  },
  {
    id: "hd-sw-3",
    name: "HD Paneer Sandwich",
    category: "SANDWICHES",
    price: 90,
    description: "Tender spiced cottage cheese cubes tossed with capsicum and toasted.",
    image: "/images/food/sw-3_paneer_sandwich.jpg"
  },
  {
    id: "hd-sw-4",
    name: "HD Corn Cheese Sandwich",
    category: "SANDWICHES",
    price: 80,
    description: "Sweet golden corn kernels smothered with melted mozzarella cheese.",
    image: "/images/food/sw-4_corn_cheese_sandwich.jpg"
  },

  // 11. FRESH JUICES (HD)
  {
    id: "hd-fj-1",
    name: "HD Watermelon Juice",
    category: "FRESH JUICES",
    price: 40,
    description: "100% freshly pressed hydrating watermelon juice.",
    image: "/images/food/watermelon_juice.jpg"
  },
  {
    id: "hd-fj-2",
    name: "HD Mosambi Juice",
    category: "FRESH JUICES",
    price: 40,
    description: "Freshly squeezed sweet lime juice served chilled.",
    image: "/images/food/mosambi_juice.jpg"
  },
  {
    id: "hd-fj-3",
    name: "HD Orange Juice",
    category: "FRESH JUICES",
    price: 40,
    description: "Pure natural juice squeezed straight from ripe oranges.",
    image: "/images/food/orange_juice.jpg"
  },
  {
    id: "hd-fj-4",
    name: "HD Lime Juice",
    category: "FRESH JUICES",
    price: 30,
    description: "Zesty freshly squeezed lime juice chilled over ice.",
    image: "/images/food/lime_juice.jpg"
  },
  {
    id: "hd-fj-5",
    name: "HD Pineapple Juice",
    category: "FRESH JUICES",
    price: 40,
    description: "Sweet and tangy tropical pineapple juice cold-pressed fresh.",
    image: "/images/food/pineapple_juice.jpg"
  },
  {
    id: "hd-fj-6",
    name: "HD Dragon Fruit Juice",
    category: "FRESH JUICES",
    price: 40,
    description: "Vibrant, refreshing exotic pink dragon fruit juice pressed fresh.",
    image: "/images/food/dragon_fruit_juice.jpg"
  },
  {
    id: "hd-fj-7",
    name: "HD Butter fruit Juice",
    category: "FRESH JUICES",
    price: 40,
    description: "Thick, velvety fresh avocado (butter fruit) juice lightly sweetened.",
    image: "/images/food/butter_fruit_juice.jpg"
  },
  {
    id: "hd-fj-8",
    name: "HD Muskmelon Juice",
    category: "FRESH JUICES",
    price: 40,
    description: "Cool, naturally sweet blended ripe muskmelon juice.",
    image: "/images/food/muskmelon_juice.jpg"
  },
  {
    id: "hd-fj-9",
    name: "HD Pomegranate Juice",
    category: "FRESH JUICES",
    price: 55,
    description: "Antioxidant-rich ruby-red pomegranate juice freshly pressed.",
    image: "/images/food/pomegranate_juice.jpg"
  },
  {
    id: "hd-fj-10",
    name: "HD Apple Juice",
    category: "FRESH JUICES",
    price: 55,
    description: "Crisp and refreshing pure red apple juice packed with sweetness.",
    image: "/images/food/apple_juice.jpg"
  },

  // 12. COOKIES (HD)
  {
    id: "hd-ck-1",
    name: "HD Salted Cookies",
    category: "COOKIES",
    price: 10,
    description: "Crisp, buttery bakery salted biscuits ideal with hot tea or coffee.",
    image: "/images/food/salted_cookies.jpg"
  },
  {
    id: "hd-ck-2",
    name: "HD Spicy Cookies",
    category: "COOKIES",
    price: 10,
    description: "Crunchy masala bakery cookies seasoned with mild chilli and herbs.",
    image: "/images/food/spicy_cookies.jpg"
  },
  {
    id: "hd-ck-3",
    name: "HD Peanut Cookies",
    category: "COOKIES",
    price: 15,
    description: "Nutty golden-baked cookies loaded with crunchy roasted peanuts.",
    image: "/images/food/peanut_cookies.jpg"
  },

  // 13. ICE CREAM (HD)
  {
    id: "hd-ic-1",
    name: "HD Ice Cream Single Scoop",
    category: "ICE CREAM",
    price: 20,
    description: "Single scoop of creamy classic ice cream served chilled.",
    image: "/images/food/ice_cream_1_scoop.jpg"
  },
  {
    id: "hd-ic-2",
    name: "HD Ice Cream Double Scoop",
    category: "ICE CREAM",
    price: 35,
    description: "Double scoop serving of smooth, creamy ice cream in a bowl.",
    image: "/images/food/ice_cream_2_scoop.jpg"
  },
  {
    id: "hd-ic-3",
    name: "HD Butter scotch Single Scoop",
    category: "ICE CREAM",
    price: 20,
    description: "Single scoop of rich butterscotch ice cream with crunchy praline bits.",
    image: "/images/food/butterscotch_1_scoop.jpg"
  },
  {
    id: "hd-ic-4",
    name: "HD Butter scotch Double Scoop",
    category: "ICE CREAM",
    price: 35,
    description: "Double scoop of golden butterscotch ice cream with caramel crunch.",
    image: "/images/food/butterscotch_2_scoop.jpg"
  },
  {
    id: "hd-ic-5",
    name: "HD Black currant Single Scoop",
    category: "ICE CREAM",
    price: 20,
    description: "Single scoop of rich tangy-sweet blackcurrant ice cream.",
    image: "/images/food/blackcurrant_1_scoop.jpg"
  },
  {
    id: "hd-ic-6",
    name: "HD Black currant Double Scoop",
    category: "ICE CREAM",
    price: 35,
    description: "Double scoop of velvety purple blackcurrant ice cream.",
    image: "/images/food/blackcurrant_2_scoop.jpg"
  },
  {
    id: "hd-ic-7",
    name: "HD Special of COC Gudbud",
    category: "ICE CREAM",
    price: 80,
    description: "Signature layered Gudbud sundae with ice cream scoops, fruits, jelly, and nuts.",
    image: "/images/food/coc_gudbud.jpg"
  },

  // 14. COCKTAIL (HD)
  {
    id: "hd-ct-1",
    name: "HD Special of COC Kannur Cocktail",
    category: "COCKTAIL",
    price: 80,
    description: "Authentic Kerala-style thick layered cocktail with papaya, dates, dry fruits, and ice cream.",
    image: "/images/food/kannur_cocktail.jpg"
  },

  // 15. SODA (HD)
  {
    id: "hd-sd-1",
    name: "HD Lime soda",
    category: "SODA",
    price: 30,
    description: "Chilled sparkling fresh lime soda served over ice.",
    image: "/images/food/plain_soda.jpg"
  },
  {
    id: "hd-sd-2",
    name: "HD Mint Lime soda",
    category: "SODA",
    price: 35,
    description: "Classic Indian cafe fresh lime and crushed mint sparkling cooler.",
    image: "/images/food/mint_lime_soda.jpg"
  },
  {
    id: "hd-sd-3",
    name: "HD Orange Lime soda",
    category: "SODA",
    price: 35,
    description: "Refreshing sparkling orange and lime soda served over ice.",
    image: "/images/food/orange_soda.jpg"
  },
  {
    id: "hd-sd-4",
    name: "HD Pineapple Lime soda",
    category: "SODA",
    price: 35,
    description: "Crisp bubbly pineapple and lime soda bursting with tangy sweetness.",
    image: "/images/food/pineapple_soda.jpg"
  },
  {
    id: "hd-sd-5",
    name: "HD Strawberry lime soda",
    category: "SODA",
    price: 35,
    description: "Sparkling berry cooler blended with sweet strawberry and lime.",
    image: "/images/food/strawberry_soda.jpg"
  },

  // 16. LASSI (HD)
  {
    id: "hd-ls-1",
    name: "HD Plain Lassi",
    category: "LASSI",
    price: 30,
    description: "Traditional thick, creamy churned sweet curd lassi served chilled.",
    image: "/images/food/plain_lassi.jpg"
  },
  {
    id: "hd-ls-2",
    name: "HD Mango Lassi",
    category: "LASSI",
    price: 50,
    description: "Rich velvety yogurt lassi blended with sweet ripe mango pulp.",
    image: "/images/food/mango_lassi.jpg"
  },
  {
    id: "hd-ls-3",
    name: "HD Orange Lassi",
    category: "LASSI",
    price: 50,
    description: "Refreshing citrus-infused sweet yogurt lassi served chilled.",
    image: "/images/food/orange_lassi.jpg"
  },
  {
    id: "hd-ls-4",
    name: "HD Pineapple Lassi",
    category: "LASSI",
    price: 50,
    description: "Smooth creamy yogurt lassi blended with sweet tropical pineapple.",
    image: "/images/food/pineapple_lassi.jpg"
  },
  {
    id: "hd-ls-5",
    name: "HD Strawberry Lassi",
    category: "LASSI",
    price: 50,
    description: "Chilled pink yogurt lassi swirled with juicy strawberry flavor.",
    image: "/images/food/strawberry_lassi.jpg"
  },

  // 17. BUTTER MILK (HD)
  {
    id: "hd-bm-1",
    name: "HD Butter Milk",
    category: "BUTTER MILK",
    price: 25,
    description: "Refreshing chilled Indian spiced buttermilk (chaas) with coriander and roasted cumin.",
    image: "/images/food/butter_milk.jpg"
  },

  // 18. SALAD (HD)
  {
    id: "hd-sl-1",
    name: "Fruit Salad",
    category: "SALAD",
    price: 50,
    description: "Freshly chopped seasonal fruit salad bowl.",
    image: "/images/food/mixed_fruit_bowl.jpg"
  },
  {
    id: "hd-sl-2",
    name: "Fruit Salad with Icecream",
    category: "SALAD",
    price: 70,
    description: "Freshly chopped seasonal fruit salad topped with a scoop of ice cream.",
    image: "/images/food/fruit_salad_ice_cream.jpg"
  },
  {
    id: "hd-sl-3",
    name: "Any Single Fruit Salad",
    category: "SALAD",
    price: 40,
    description: "Freshly diced bowl of any single seasonal fruit of your choice.",
    image: "/images/food/single_fruit_salad.jpg"
  }
];

export const HD_MENU_ITEMS = {
  "court-diyanvi": COC_HD_MENU
};
