/** Fictional product catalog for the demo: name, category, drink?, shelf price, unit cost, popularity, store offers [store, pack size, pack price]. */
const C = 'Warehouse Club', B = 'Bulk Depot', M = 'Supermart';
const P = [
  // name, category, drink, price, cost, weight, offers
  ['Cola 12oz', 'Soda', 1, 1.75, 0.55, 10, [[C, 36, 18.72], [M, 24, 14.64]]],
  ['Diet Cola 12oz', 'Soda', 1, 1.75, 0.55, 6, [[C, 36, 18.72], [M, 24, 14.64]]],
  ['Citrus Soda 12oz', 'Soda', 1, 1.75, 0.61, 7, [[C, 36, 19.08], [B, 36, 20.16]]],
  ['Root Beer 12oz', 'Soda', 1, 1.75, 0.58, 3.4, [[M, 24, 13.92]]],
  ['Ginger Ale 12oz', 'Soda', 1, 1.75, 0.57, 2.8, [[C, 36, 20.52]]],
  ['Energy Drink Original', 'Energy drinks', 1, 3.5, 1.62, 7.5, [[C, 24, 38.88], [B, 24, 36.96]]],
  ['Energy Drink Zero', 'Energy drinks', 1, 3.5, 1.62, 6.5, [[C, 24, 38.88], [B, 24, 36.96]]],
  ['Energy Drink Berry', 'Energy drinks', 1, 3.5, 1.66, 4.2, [[C, 24, 39.84]]],
  ['Sports Drink Lemon-Lime', 'Sports, water & tea', 1, 2.5, 0.88, 7, [[C, 24, 19.92], [M, 12, 11.76]]],
  ['Sports Drink Fruit Punch', 'Sports, water & tea', 1, 2.5, 0.88, 6, [[C, 24, 19.92], [M, 12, 11.76]]],
  ['Spring Water 16.9oz', 'Sports, water & tea', 1, 1.25, 0.16, 8, [[C, 40, 6.4], [B, 40, 5.6]]],
  ['Peach Iced Tea', 'Sports, water & tea', 1, 2.25, 0.79, 3.8, [[M, 12, 9.48]]],
  ['Sparkling Water Lime', 'Sports, water & tea', 1, 1.75, 0.52, 2.6, [[B, 24, 12.48]]],
  ['Vanilla Latte Can', 'Coffee & protein drinks', 1, 3.75, 1.58, 4.6, [[C, 12, 18.96], [B, 12, 17.64]]],
  ['Mocha Cold Brew', 'Coffee & protein drinks', 1, 3.75, 1.66, 3.6, [[C, 12, 19.92]]],
  ['Chocolate Protein Shake', 'Coffee & protein drinks', 1, 3.25, 2.95, 3.9, [[C, 18, 49.5], [B, 15, 44.25]]],
  ['Peanut Butter Cups', 'Candy & chocolate', 0, 2, 0.92, 6.4, [[C, 36, 33.12], [B, 36, 31.68]]],
  ['Caramel Nougat Bar', 'Candy & chocolate', 0, 2, 0.92, 6, [[C, 48, 44.16]]],
  ['Chocolate Wafer Bar', 'Candy & chocolate', 0, 2, 0.94, 4.4, [[C, 36, 33.84]]],
  ['Sour Gummy Worms', 'Candy & chocolate', 0, 2.25, 0.98, 4.8, [[M, 12, 11.76]]],
  ['Fruit Chews', 'Candy & chocolate', 0, 1.75, 0.86, 3, [[C, 36, 30.96]]],
  ['Mint Gum', 'Candy & chocolate', 0, 1.5, 0.71, 1.1, [[C, 20, 14.2]]],
  ['Classic Potato Chips', 'Chips & salty', 0, 1.75, 0.58, 6.6, [[C, 50, 25.5], [M, 20, 11.6]]],
  ['BBQ Potato Chips', 'Chips & salty', 0, 1.75, 0.58, 4.6, [[C, 50, 25.5]]],
  ['Nacho Tortilla Chips', 'Chips & salty', 0, 1.75, 0.6, 6.8, [[C, 50, 26.5]]],
  ['Cheese Puffs', 'Chips & salty', 0, 1.75, 0.58, 4, [[C, 50, 29]]],
  ['Pretzel Twists', 'Chips & salty', 0, 1.25, 0.94, 3.4, [[M, 18, 16.92]]],
  ['Trail Mix', 'Chips & salty', 0, 2, 0.81, 3, [[C, 24, 19.44]]],
  ['Beef Stick', 'Chips & salty', 0, 2.25, 1.24, 3, [[C, 24, 29.76], [B, 28, 31.92]]],
  ['Honey Glazed Bun', 'Pastries & cookies', 0, 2.25, 0.62, 4.6, [[C, 24, 14.88]]],
  ['Mini Chocolate Donuts', 'Pastries & cookies', 0, 2.5, 1.02, 3.7, [[M, 10, 10.2]]],
  ['Sandwich Cookies', 'Pastries & cookies', 0, 1.75, 0.66, 3.6, [[C, 30, 19.8]]],
  ['Blueberry Muffin', 'Pastries & cookies', 0, 2.5, 1.22, 1.6, [[B, 12, 14.64]]],
  ['Peanut Protein Bar', 'Bars & meals', 0, 3, 1.66, 3.8, [[C, 14, 23.24], [B, 20, 31]]],
  ['Oat & Honey Bar', 'Bars & meals', 0, 1.5, 0.42, 3.1, [[C, 49, 20.58]]],
  ['Spicy Noodle Cup', 'Bars & meals', 0, 2.75, 1.08, 2, [[M, 12, 12.96]]],
];
const T = [
  ['Pocket Power Bank Black', 'Power banks', 26.99, 12.4], ['Pocket Power Bank White', 'Power banks', 26.99, 12.4], ['Pocket Power Bank Blue', 'Power banks', 26.99, 12.4], ['Pocket Power Bank Coral', 'Power banks', 26.99, 12.4],
  ['Wireless Earbuds', 'Audio', 22.99, 11.2], ['Wired Earbuds USB-C', 'Audio', 11.99, 4.6],
  ['USB-C Cable 6ft', 'Cables & chargers', 9.99, 2.9], ['Phone Cable 6ft', 'Cables & chargers', 11.99, 3.8], ['Wall Charger 20W', 'Cables & chargers', 14.99, 5.9],
  ['Travel Care Kit', 'Travel & care', 8.99, 3.6], ['Phone Grip Stand', 'Travel & care', 7.99, 2.4], ['Screen Wipes', 'Travel & care', 4.99, 1.5],
];
const byName = {};
P.forEach((p) => { byName[p[0]] = { name: p[0], cat: p[1], drink: !!p[2], price: p[3], cost: p[4], w: p[5], offers: p[6] }; });
T.forEach((p) => { byName[p[0]] = { name: p[0], cat: p[1], drink: false, price: p[2], cost: p[3], tech: true }; });
module.exports = { byName, snacks: P.map((p) => byName[p[0]]), tech: T.map((p) => byName[p[0]]), stores: { C, B, M } };
