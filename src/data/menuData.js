export const CATEGORIES = [
  "TEA & COFFEE",
  "HOT BEVERAGES",
  "CHAATS",
  "SIGNATURE BURGERS",
  "SANDWICHES",
  "FRIES",
  "MOJITOS",
  "FRESH JUICES",
  "MILK SHAKES",
  "MOMOS",
  "DESSERTS",
  "MAGGI"
];

export const CATEGORY_ICONS = {
  "TEA & COFFEE": "☕",
  "HOT BEVERAGES": "🍵",
  "CHAATS": "🥟",
  "SIGNATURE BURGERS": "🍔",
  "SANDWICHES": "🥪",
  "FRIES": "🍟",
  "MOJITOS": "🍹",
  "FRESH JUICES": "🧃",
  "MILK SHAKES": "🥤",
  "MOMOS": "🥟",
  "DESSERTS": "🍨",
  "MAGGI": "🍜"
};

export const RESTAURANTS = [
  {
    id: "court-diyanvi",
    name: "The Court Of Cravings",
    branchName: "Diyanvi Hotel Branch",
    shortName: "Diyanvi Hotel",
    tagline: "ALL YOUR CRAVINGS SOLVED HERE",
    currency: "₹"
  }
];

// Exact Official COC Menu items & pricing from the menu cards
export const COC_MASTER_MENU = [
  // 1. TEA & COFFEE
  {
    id: "tc-1",
    name: "Tea",
    category: "TEA & COFFEE",
    price: 15,
    description: "Classic hot brewed Indian tea made fresh with milk and tea leaves.",
    image: "/images/food/court-diyanvi_the_court_of_cravings.jpg"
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
    id: "tc-3",
    name: "Jaggery Tea",
    category: "TEA & COFFEE",
    price: 20,
    description: "Healthy and traditional hot tea naturally sweetened with organic jaggery.",
    image: "/images/food/tc-3_jaggery_tea.jpg"
  },
  {
    id: "tc-4",
    name: "Lemon Tea",
    category: "TEA & COFFEE",
    price: 25,
    description: "Refreshing spiced black tea infused with fresh lemon juice.",
    image: "/images/food/tc-4_lemon_tea.jpg"
  },
  {
    id: "tc-5",
    name: "Peach Tea",
    category: "TEA & COFFEE",
    price: 25,
    description: "Aromatic and soothing tea brewed with juicy sweet peach flavor.",
    image: "/images/food/tc-5_peach_tea.jpg"
  },

  // 2. HOT BEVERAGES
  {
    id: "hb-1",
    name: "Boost",
    category: "HOT BEVERAGES",
    price: 25,
    description: "Hot malt-based chocolate energy drink prepared with fresh milk.",
    image: "/images/food/boost.jpg"
  },
  {
    id: "hb-2",
    name: "Horlicks",
    category: "HOT BEVERAGES",
    price: 25,
    description: "Comforting, warm, and wholesome malted milk beverage.",
    image: "/images/food/horlicks.jpg"
  },
  {
    id: "hb-3",
    name: "Hot Badam Milk",
    category: "HOT BEVERAGES",
    price: 25,
    description: "Warm fragrant milk infused with crushed almonds and saffron.",
    image: "/images/food/masala_milk.jpg"
  },
  {
    id: "hb-4",
    name: "Hot Chocolate",
    category: "HOT BEVERAGES",
    price: 25,
    description: "Creamy melted hot chocolate blended smoothly with whole milk.",
    image: "/images/food/boost.jpg"
  },
  {
    id: "hb-5",
    name: "Masala Milk",
    category: "HOT BEVERAGES",
    price: 25,
    description: "Traditional hot spiced milk with cardamom, nutmeg, pistachios, and saffron.",
    image: "/images/food/masala_milk.jpg"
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
    name: "Shav Puri",
    category: "CHAATS",
    price: 59,
    description: "Crisp flat papdis topped with diced potatoes, onions, tomato chutneys, and a mountain of nylon sev.",
    image: "/images/food/sev_puri.jpg"
  },
  {
    id: "ch-5",
    name: "Unde Malasa",
    category: "CHAATS",
    price: 59,
    description: "Crispy fried snack balls tossed in sweet, tangy, and zesty chaat masalas with fresh herbs.",
    image: "/images/food/unde_masala.jpg"
  },

  // 4. SIGNATURE BURGERS
  {
    id: "bg-1",
    name: "Aloo Tikki Burgers",
    category: "SIGNATURE BURGERS",
    price: 89,
    description: "Crispy spiced potato patty with freshly sliced tomatoes, onions, and tangy burger mayo.",
    image: "/images/food/bg-1_aloo_tikki_burgers.jpg"
  },
  {
    id: "bg-2",
    name: "Mix Veg Tikki Burgers",
    category: "SIGNATURE BURGERS",
    price: 89,
    description: "Crisp garden vegetable patty topped with lettuce, pickled cucumbers, and house herb sauce.",
    image: "/images/food/bg-2_mix_veg_tikki_burgers.jpg"
  },
  {
    id: "bg-3",
    name: "Paneer Tikki Burgers",
    category: "SIGNATURE BURGERS",
    price: 109,
    description: "Grilled marinated paneer patty infused with tandoori spices and creamy mint mayo.",
    image: "/images/food/bg-3_paneer_tikki_burgers.jpg"
  },
  {
    id: "bg-4",
    name: "Cheese Burgers",
    category: "SIGNATURE BURGERS",
    price: 109,
    description: "Golden veg patty crowned with melted cheddar cheese slice and rich thousand island dressing.",
    image: "/images/food/bg-4_cheese_burgers.jpg"
  },
  {
    id: "bg-5",
    name: "Double Tikki Burgers",
    category: "SIGNATURE BURGERS",
    price: 109,
    description: "Double the crunch! Two crispy patties stacked with double sauce and crisp salad in toasted brioche bun.",
    image: "/images/food/bg-5_double_tikki_burgers.jpg"
  },

  // 5. SANDWICHES
  {
    id: "sw-1",
    name: "Veg Sandwich",
    category: "SANDWICHES",
    price: 69,
    description: "Fresh white bread filled with crisp cucumber, ripe tomatoes, onions, and mint butter.",
    image: "/images/food/sw-1_veg_sandwich.jpg"
  },
  {
    id: "sw-2",
    name: "Cheese Sandwich",
    category: "SANDWICHES",
    price: 79,
    description: "Toasted sandwich generously layered with shredded Amul cheese and mild spices.",
    image: "/images/food/sw-2_cheese_sandwich.jpg"
  },
  {
    id: "sw-3",
    name: "Paneer Sandwich",
    category: "SANDWICHES",
    price: 99,
    description: "Tender spiced cottage cheese cubes tossed with capsicum and toasted to perfection.",
    image: "/images/food/sw-3_paneer_sandwich.jpg"
  },
  {
    id: "sw-4",
    name: "Corn Cheese Sandwich",
    category: "SANDWICHES",
    price: 99,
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
    price: 69,
    description: "Classic golden french fries sprinkled lightly with sea salt.",
    image: "/images/food/fr-1_salted_fries.jpg"
  },
  {
    id: "fr-2",
    name: "Peri Peri Fries",
    category: "FRIES",
    price: 79,
    description: "Crispy french fries tossed with zesty and fiery African peri-peri spice mix.",
    image: "/images/food/fr-2_peri_peri_fries.jpg"
  },
  {
    id: "fr-3",
    name: "Loaded Cheese Fries",
    category: "FRIES",
    price: 99,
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

  // 7. MOJITOS
  {
    id: "mj-1",
    name: "Virgin Mojito",
    category: "MOJITOS",
    price: 69,
    description: "Crisp muddled mint leaves, fresh lime chunks, sugar, and sparkling soda.",
    image: "/images/food/virgin_mojito.jpg"
  },
  {
    id: "mj-2",
    name: "Mango Blossom",
    category: "MOJITOS",
    price: 79,
    description: "Luscious mango nectar shaken with fresh mint, lime, and fizzy soda.",
    image: "/images/food/mango_blossom.jpg"
  },
  {
    id: "mj-3",
    name: "Fruit Punch",
    category: "MOJITOS",
    price: 79,
    description: "Vibrant tropical mix of multi-fruit juices topped with crushed ice and soda.",
    image: "/images/food/fruit_punch.jpg"
  },
  {
    id: "mj-4",
    name: "Blue Ocean",
    category: "MOJITOS",
    price: 79,
    description: "Electric blue citrus curacao cooler blended with mint, lemon, and fizz.",
    image: "/images/food/blue_ocean.jpg"
  },
  {
    id: "mj-5",
    name: "Orange Blossom",
    category: "MOJITOS",
    price: 79,
    description: "Zesty sun-ripened orange syrup muddled with mint and topped with chilled soda.",
    image: "/images/food/orange_blossom.jpg"
  },

  // 8. FRESH JUICES
  {
    id: "fj-1",
    name: "Watermelon Juice",
    category: "FRESH JUICES",
    price: 69,
    description: "100% freshly pressed hydrating summer watermelon juice with zero added sugar.",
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

  // 9. MILK SHAKES
  {
    id: "ms-1",
    name: "Chikoo Shake",
    category: "MILK SHAKES",
    price: 69,
    description: "Creamy milkshake blended with sweet fresh sapota (chikoo) fruit and milk.",
    image: "/images/food/chikoo_shake.jpg"
  },
  {
    id: "ms-2",
    name: "Mango Shake",
    category: "MILK SHAKES",
    price: 69,
    description: "Thick luscious milkshake made with natural Alphonso mango pulp and vanilla.",
    image: "/images/food/mango_shake.jpg"
  },
  {
    id: "ms-3",
    name: "Apple Shake",
    category: "MILK SHAKES",
    price: 89,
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

  // 10. MOMOS
  {
    id: "mm-1",
    name: "Veg Momo",
    category: "MOMOS",
    price: 69,
    description: "Steamed translucent dumplings filled with minced cabbage, carrots, and onions, served with spicy red chutney.",
    image: "/images/food/veg_momo.jpg"
  },
  {
    id: "mm-2",
    name: "Paneer Momo",
    category: "MOMOS",
    price: 89,
    description: "Steamed soft momos stuffed with spiced grated paneer and herbs.",
    image: "/images/food/veg_momo.jpg"
  },
  {
    id: "mm-3",
    name: "Fried Veg Momo",
    category: "MOMOS",
    price: 79,
    description: "Golden crispy fried vegetable momos served with creamy mayonnaise and fiery garlic dip.",
    image: "/images/food/fried_momo.jpg"
  },
  {
    id: "mm-4",
    name: "Fried Paneer Momo",
    category: "MOMOS",
    price: 89,
    description: "Crunchy fried momos packed with soft spiced paneer filling.",
    image: "/images/food/fried_momo.jpg"
  },
  {
    id: "mm-5",
    name: "Corn Cheese Momo",
    category: "MOMOS",
    price: 99,
    description: "Delightful momos stuffed with sweet corn and melted gooey cheese.",
    image: "/images/food/veg_momo.jpg"
  },

  // 11. DESSERTS
  {
    id: "ds-1",
    name: "Brownie Ice Cream",
    category: "DESSERTS",
    price: 109,
    description: "Warm fudgy chocolate brownie topped with a scoop of vanilla ice cream and chocolate sauce.",
    image: "/images/food/ds-1_brownie_ice_cream.jpg"
  },
  {
    id: "ds-2",
    name: "Pineapple",
    category: "DESSERTS",
    price: 109,
    description: "Refreshing dessert made with sweet caramelized pineapple and whipped cream.",
    image: "/images/food/pineapple_dessert.jpg"
  },
  {
    id: "ds-3",
    name: "Truffle",
    category: "DESSERTS",
    price: 99,
    description: "Rich and dark Dutch chocolate truffle pastry layered with velvety ganache.",
    image: "/images/food/ds-3_truffle.jpg"
  },
  {
    id: "ds-4",
    name: "Black Forest",
    category: "DESSERTS",
    price: 129,
    description: "Classic German chocolate sponge layered with whipped cream, cherries, and chocolate curls.",
    image: "/images/food/ds-4_black_forest.jpg"
  },
  {
    id: "ds-5",
    name: "Red Velvet",
    category: "DESSERTS",
    price: 129,
    description: "Velvety crimson sponge layered with luxurious cream cheese frosting.",
    image: "/images/food/ds-5_red_velvet.jpg"
  },

  // 12. MAGGI (100% PURE VEG - NO EGGS)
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
    image: "/images/food/cheese_maggi.jpg"
  },
  {
    id: "mg-5",
    name: "Masala Maggi",
    category: "MAGGI",
    price: 79,
    description: "Extra spicy roadside-style Maggi prepared with special roasted spices and herbs.",
    image: "/images/food/masala_maggi.jpg"
  }
];

export const MENU_ITEMS = {
  "court-diyanvi": COC_MASTER_MENU
};
