export const dishCopy = {
  jollof_rice: {
    label: "Jollof rice",
    steps: [
      "Blend tatashe, tomatoes, scotch bonnet and onion",
      "Fry the pepper base in oil until the oil floats on top",
      "Add stock, seasoning and bay leaves, then taste for salt",
      "Wash the rice until the water runs clear",
      "Add the rice, cover with foil and a lid, then cook on low",
      "Check and stir from the bottom. Add a splash of stock if dry.",
      "Rest off the heat, covered",
    ],
    holdNote: "Holds well covered.",
  },
  fried_rice: {
    label: "Fried rice",
    steps: [
      "Parboil the rice",
      "Cut carrots, green beans, green pepper and onion",
      "Cook the liver or prawns",
      "Stir-fry the rice with the vegetables in batches",
    ],
  },
  moi_moi: {
    label: "Moi moi",
    steps: [
      "Soak the beans",
      "Peel the soaked beans",
      "Blend the beans with peppers and onion",
      "Mix in oil, stock, seasoning, eggs or fish",
      "Fill the leaves or tins",
      "Steam the moi moi",
      "Rest the moi moi",
    ],
    holdNote: "You can soak the beans the night before.",
  },
  chicken_nigerian: {
    label: "Chicken",
    steps: [
      "Season and marinate",
      "Boil with onion and seasoning",
      "Fry or grill until golden",
    ],
    holdNote: "Marinating overnight is better.",
    safety: "Chicken is safe at 74°C in the thickest part.",
  },
  turkey_nigerian: {
    label: "Nigerian turkey",
    steps: [
      "Marinate the turkey overnight",
      "Boil the turkey",
      "Grill or fry the turkey",
    ],
    safety: "Turkey is safe at 74°C in the thickest part.",
  },
  beef_stew: {
    label: "Beef stew",
    steps: [
      "Boil the beef with onion and seasoning",
      "Fry the pepper base until the oil floats",
      "Combine the beef and pepper base, then simmer",
    ],
  },
  dodo: {
    label: "Dodo",
    steps: [
      "Peel and slice the plantains",
      "Fry the plantains",
    ],
    holdNote: "Serve hot.",
  },
  nigerian_salad: {
    label: "Nigerian salad",
    steps: [
      "Chop and shred the vegetables",
      "Chill the salad",
      "Dress just before serving",
    ],
  },
  coleslaw: {
    label: "Coleslaw",
    steps: [
      "Chop and shred the vegetables",
      "Chill the coleslaw",
      "Dress just before serving",
    ],
  },
  egusi_soup: {
    label: "Egusi soup",
    steps: [
      "Boil the meat and stockfish",
      "Fry the ground egusi",
      "Simmer the soup",
      "Add the leaves",
    ],
  },
  pepper_soup_goat: {
    label: "Goat pepper soup",
    steps: [
      "Boil the goat meat with pepper soup spice",
      "Add spice and scent leaves",
    ],
  },
  puff_puff: {
    label: "Puff puff",
    steps: [
      "Mix the batter",
      "Let the batter rise",
      "Fry the puff puff",
    ],
  },
  chapman: {
    label: "Chapman",
    steps: [
      "Mix the Chapman",
      "Chill the Chapman",
    ],
  },
  zobo: {
    label: "Zobo",
    steps: [
      "Boil the zobo",
      "Steep and cool",
      "Strain and chill",
    ],
    holdNote: "You can make the zobo the day before.",
  },
  roast_turkey: {
    label: "Roast turkey",
    steps: [
      "Take the turkey out of the fridge",
      "Preheat the oven to 165°C / 325°F",
      "Roast the unstuffed turkey",
      "Baste or check the turkey",
      "Check that the thickest part of the thigh reads 74°C / 165°F",
      "Rest under foil. Carve just before serving.",
      "Thaw the turkey in the fridge",
    ],
    safety: "Turkey is safe at 74°C in the thickest part.",
  },
  roast_chicken: {
    label: "Roast chicken",
    steps: [
      "Roast the chicken at 190°C / 375°F",
      "Rest the chicken",
    ],
    safety: "Chicken is safe at 74°C in the thickest part.",
  },
  roast_potatoes: {
    label: "Roast potatoes",
    steps: [
      "Peel and cut the potatoes",
      "Parboil the potatoes",
      "Drain and rough up the potatoes",
      "Roast at 220°C / 425°F",
    ],
  },
  mashed_potatoes: {
    label: "Mashed potatoes",
    steps: [
      "Peel the potatoes",
      "Boil the potatoes",
      "Mash with butter and milk",
    ],
  },
  gravy: {
    label: "Gravy",
    steps: [
      "Make gravy from the drippings",
    ],
  },
  brussels_sprouts: {
    label: "Brussels sprouts",
    steps: [
      "Trim the sprouts",
      "Roast the sprouts",
    ],
  },
} as const;

export const plannerCopy = {
  twoRicePots: "Use two pots for the rice.",
  activeCollision: "(two things at once here, a helper would help)",
  ovenCollision: "Two dishes need the oven at different temperatures at the same time.",
  thawTooSoon: "There isn't enough time to thaw the turkey in the fridge. Check cold-water thawing guidance or choose a different plan.",
  estimate: "(my estimate)",
} as const;
