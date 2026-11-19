// Seed catalogue for demo mode. A few items have no brand or category on purpose:
// the real dataset has many such rows and Pig has to deal with them.
const p = (productId, name, brand, categoryCode, price) => ({
  productId,
  categoryId: "2053013555631882655",
  name,
  brand,
  categoryCode,
  price,
  imageUrl: null,
});

export const PRODUCTS = [
  p(1003461, "Galaxy S23 128 GB", "samsung", "electronics.smartphone", 499),
  p(1004856, "Redmi Note 12", "xiaomi", "electronics.smartphone", 230),
  p(1005115, "iPhone 14", "apple", "electronics.smartphone", 799),
  p(1004767, "Moto G73", "motorola", "electronics.smartphone", 289),
  p(2200101, "ThinkBook 15", "lenovo", "computers.notebook", 640),
  p(2200102, "MacBook Air M2", "apple", "computers.notebook", 1199),
  p(2200103, "Vivobook 14", "asus", "computers.notebook", 520),
  p(2200104, "Nitro 5 gaming laptop", "acer", "computers.notebook", 899),
  p(3300101, "Bravia 50\" 4K", "sony", "electronics.video.tv", 599),
  p(3300102, "Crystal UHD 43\"", "samsung", "electronics.video.tv", 349),
  p(4400101, "WH-1000XM5", "sony", "electronics.audio.headphone", 349),
  p(4400102, "AirPods Pro", "apple", "electronics.audio.headphone", 249),
  p(4400103, "Tune 510BT", "jbl", "electronics.audio.headphone", 49),
  p(5500101, "Front-load washer 8 kg", "bosch", "appliances.kitchen.washer", 459),
  p(5500102, "Fridge freezer 300 L", "lg", "appliances.kitchen.refrigerators", 689),
  p(5500103, "Sewing machine 4411", "", "appliances.sewing_machine", 129),
  p(5500104, "Electric kettle 1.7 L", "", "appliances.kitchen.kettle", 24),
  p(6600101, "Watch SE", "apple", "electronics.clocks", 279),
  p(6600102, "USB-C cable 2 m", "", "", 6),
];
