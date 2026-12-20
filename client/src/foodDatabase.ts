// Built-in food database for MyFitnessPal-style search in 飲食 (added
// 20 Dec 2026 at Bryan's request: typing "hue" should immediately suggest
// Huel Black Edition etc. with serving size and macros).
//
// Values: branded items follow the UK pack label / retailer nutrition panel
// checked 20 Dec 2026 (Huel, Myprotein, Grenade, Pocari Sweat — sources in
// DATA-PLAN.md); flavours vary by a few grams, so the UI tells Bryan to
// check his pack. Generic foods use standard reference values per serving.
// Restaurant / Hong Kong items are typical-portion estimates and are
// labelled 估算 in the UI. Everything can be edited before adding.

export type FoodItem = {
  name: string;
  aliases: string[];
  /** Human serving label, e.g. "1 支 (500ml)", "2 匙粉 (90g)", "100g 熟". */
  servingLabel: string;
  /** Grams (or ml) in one serving; 0 when unknown (recent foods). */
  servingGrams: number;
  unit: "g" | "ml";
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** brand = pack label, generic = standard reference, estimate = 估算. */
  kind: "brand" | "generic" | "estimate";
  ingredients?: string;
  /** How many times Bryan has logged it (recent/frequent foods only). */
  timesLogged?: number;
};

type Row = [
  name: string,
  aliases: string[],
  servingLabel: string,
  servingGrams: number,
  unit: "g" | "ml",
  kcal: number,
  proteinG: number,
  carbsG: number,
  fatG: number,
  kind: FoodItem["kind"],
  ingredients?: string,
];

const HUEL_BLACK_RTD_ING =
  "水、豌豆蛋白、蠶豆蛋白、木薯澱粉、菜籽油、椰子奶粉、亞麻籽、椰子糖、維他命同礦物質、菊苣纖維、綠茶萃取、甜菊糖苷";
const HUEL_BLACK_POWDER_ING =
  "豌豆蛋白、糙米蛋白、木薯澱粉、亞麻籽、葵花籽、椰子 MCT、椰子糖、維他命同礦物質、益生菌（Bacillus coagulans）";
const HUEL_RTD_ING =
  "水、燕麥粉、豌豆蛋白、亞麻籽、菜籽油、糙米蛋白、椰子糖、維他命同礦物質、菊苣纖維";
const HUEL_POWDER_ING =
  "燕麥粉、豌豆蛋白、亞麻籽、糙米蛋白、葵花籽、椰子糖、維他命同礦物質";

const ROWS: Row[] = [
  // ---- Huel (Bryan's example: typing "hue" lands here first) ----
  ["Huel Black Edition 即飲 Chocolate", ["huel black rtd", "代餐", "meal shake", "朱古力"], "1 支 (500ml)", 500, "ml", 400, 35, 23, 17, "brand", HUEL_BLACK_RTD_ING],
  ["Huel Black Edition 即飲 Vanilla", ["huel black rtd", "代餐", "雲呢拿"], "1 支 (500ml)", 500, "ml", 400, 35, 22, 17, "brand", HUEL_BLACK_RTD_ING],
  ["Huel Black Edition 即飲 Strawberry & Banana", ["huel black rtd", "代餐", "士多啤梨香蕉"], "1 支 (500ml)", 500, "ml", 400, 35, 22, 17, "brand", HUEL_BLACK_RTD_ING],
  ["Huel Black Edition 即飲 Iced Latte", ["huel black rtd", "代餐", "咖啡", "latte"], "1 支 (500ml)", 500, "ml", 400, 35, 22, 17, "brand", HUEL_BLACK_RTD_ING],
  ["Huel Black Edition 即飲 Cookies & Cream", ["huel black rtd", "代餐", "曲奇"], "1 支 (500ml)", 500, "ml", 400, 35, 23, 17, "brand", HUEL_BLACK_RTD_ING],
  ["Huel Black Edition 即飲 Chocolate Peanut Butter", ["huel black rtd", "代餐", "花生醬"], "1 支 (500ml)", 500, "ml", 400, 35, 21, 18, "brand", HUEL_BLACK_RTD_ING],
  ["Huel Black Edition 即飲 Blueberry", ["huel black rtd", "代餐", "藍莓"], "1 支 (500ml)", 500, "ml", 400, 35, 22, 17, "brand", HUEL_BLACK_RTD_ING],
  ["Huel Black Edition 粉 Chocolate", ["huel black powder", "代餐粉", "朱古力"], "2 匙粉 (90g) + 水", 90, "g", 400, 40, 17, 17, "brand", HUEL_BLACK_POWDER_ING],
  ["Huel Black Edition 粉 Vanilla", ["huel black powder", "代餐粉", "雲呢拿"], "2 匙粉 (90g) + 水", 90, "g", 400, 40, 19, 16, "brand", HUEL_BLACK_POWDER_ING],
  ["Huel Black Edition 粉 Banana", ["huel black powder", "代餐粉", "香蕉"], "2 匙粉 (90g) + 水", 90, "g", 400, 40, 19, 17, "brand", HUEL_BLACK_POWDER_ING],
  ["Huel Black Edition 粉 Strawberry", ["huel black powder", "代餐粉", "士多啤梨"], "2 匙粉 (90g) + 水", 90, "g", 400, 40, 19, 17, "brand", HUEL_BLACK_POWDER_ING],
  ["Huel Black Edition 粉 Cookies & Cream", ["huel black powder", "代餐粉", "曲奇"], "2 匙粉 (90g) + 水", 90, "g", 400, 40, 19, 17, "brand", HUEL_BLACK_POWDER_ING],
  ["Huel Black Edition 粉 Salted Caramel", ["huel black powder", "代餐粉", "焦糖"], "2 匙粉 (90g) + 水", 90, "g", 400, 40, 19, 17, "brand", HUEL_BLACK_POWDER_ING],
  ["Huel Black Edition 粉 Cinnamon Swirl", ["huel black powder", "代餐粉", "肉桂"], "2 匙粉 (90g) + 水", 90, "g", 400, 40, 19, 17, "brand", HUEL_BLACK_POWDER_ING],
  ["Huel Black Edition 粉 Coffee Caramel", ["huel black powder", "代餐粉", "咖啡焦糖"], "2 匙粉 (90g) + 水", 90, "g", 400, 40, 19, 17, "brand", HUEL_BLACK_POWDER_ING],
  ["Huel Black Edition 粉 Matcha Latte", ["huel black powder", "代餐粉", "抹茶"], "2 匙粉 (90g) + 水", 90, "g", 400, 40, 19, 17, "brand", HUEL_BLACK_POWDER_ING],
  ["Huel 即飲 Vanilla", ["huel rtd ready to drink", "代餐", "雲呢拿"], "1 支 (500ml)", 500, "ml", 400, 20, 34, 19, "brand", HUEL_RTD_ING],
  ["Huel 即飲 Chocolate", ["huel rtd ready to drink", "代餐", "朱古力"], "1 支 (500ml)", 500, "ml", 400, 20, 32, 19, "brand", HUEL_RTD_ING],
  ["Huel 即飲 Banana", ["huel rtd ready to drink", "代餐", "香蕉"], "1 支 (500ml)", 500, "ml", 400, 20, 34, 19, "brand", HUEL_RTD_ING],
  ["Huel 即飲 Berry", ["huel rtd ready to drink", "代餐", "雜莓"], "1 支 (500ml)", 500, "ml", 400, 20, 34, 19, "brand", HUEL_RTD_ING],
  ["Huel 粉 Vanilla (v3.1)", ["huel powder", "代餐粉", "雲呢拿"], "2 匙粉 (100g) + 水", 100, "g", 400, 30, 36, 13, "brand", HUEL_POWDER_ING],
  ["Huel 粉 Chocolate (v3.1)", ["huel powder", "代餐粉", "朱古力"], "2 匙粉 (100g) + 水", 100, "g", 400, 30, 36, 13, "brand", HUEL_POWDER_ING],
  ["Huel 粉 Banana (v3.1)", ["huel powder", "代餐粉", "香蕉"], "2 匙粉 (100g) + 水", 100, "g", 400, 30, 36, 13, "brand", HUEL_POWDER_ING],
  ["Huel Essential 粉", ["huel essential powder", "代餐粉"], "2 匙粉 (100g) + 水", 100, "g", 400, 20, 57, 9, "brand", HUEL_POWDER_ING],
  ["Huel Hot & Savoury 熱餐", ["huel hot savoury", "代餐", "熱餐"], "2 匙 (約 100g) + 熱水", 100, "g", 400, 25, 45, 9, "estimate", "穀物、豌豆蛋白、亞麻籽、蔬菜、香料（唔同口味差異大，以包裝為準）"],

  // ---- Protein supplements / bars ----
  ["Myprotein Impact Whey Protein", ["whey", "乳清蛋白", "蛋白粉", "protein powder", "shake"], "1 匙 (25g) + 水", 25, "g", 100, 19, 2, 1.9, "brand", "乳清蛋白濃縮物、卵磷脂、香料、甜味劑（口味唔同蛋白 18–21g）"],
  ["Myprotein Impact Whey Isolate", ["whey isolate", "分離乳清", "蛋白粉", "protein powder"], "1 匙 (25g) + 水", 25, "g", 90, 23, 1, 0.5, "estimate", "分離乳清蛋白、卵磷脂、香料、甜味劑"],
  ["Optimum Nutrition Gold Standard Whey", ["on whey", "乳清蛋白", "蛋白粉", "protein powder"], "1 匙 (30g) + 水", 30, "g", 120, 24, 3, 1.5, "brand", "乳清蛋白分離物／濃縮物／水解物、卵磷脂、香料、甜味劑"],
  ["Whey Protein 蛋白粉（一般）", ["whey", "乳清", "蛋白粉", "protein shake", "朱古力蛋白"], "1 匙 (30g) + 水", 30, "g", 120, 24, 3, 1.5, "generic", "乳清蛋白、香料、甜味劑"],
  ["Casein 酪蛋白粉", ["casein", "蛋白粉", "睡前蛋白"], "1 匙 (30g) + 水", 30, "g", 110, 24, 3, 0.8, "generic", "酪蛋白、香料、甜味劑"],
  ["Creatine 肌酸", ["creatine monohydrate", "補充劑"], "1 匙 (5g)", 5, "g", 0, 0, 0, 0, "generic", "一水肌酸"],
  ["Grenade Carb Killa Protein Bar", ["grenade", "蛋白棒", "protein bar"], "1 條 (60g)", 60, "g", 214, 21, 18, 8, "brand", "牛奶蛋白、膠原蛋白水解物、朱古力塗層、大豆蛋白脆粒、甜味劑（麥芽糖醇）"],
  ["Grenade Carb Killa Chocolate Chip Salted Caramel", ["grenade", "蛋白棒", "protein bar", "焦糖"], "1 條 (60g)", 60, "g", 222, 21, 20, 9.3, "brand", "牛奶蛋白、膠原蛋白水解物、朱古力塗層、大豆蛋白脆粒、甜味劑（麥芽糖醇）"],
  ["Grenade Carb Killa Peanut Nutter", ["grenade", "蛋白棒", "protein bar", "花生"], "1 條 (60g)", 60, "g", 214, 21, 20, 8.4, "brand", "牛奶蛋白、膠原蛋白水解物、花生、朱古力塗層、甜味劑（麥芽糖醇）"],
  ["Barebells Protein Bar", ["barebells", "蛋白棒", "protein bar"], "1 條 (55g)", 55, "g", 200, 20, 16, 7, "estimate", "牛奶蛋白、膠原蛋白、朱古力塗層、甜味劑"],
  ["Quest Protein Bar", ["quest", "蛋白棒", "protein bar"], "1 條 (60g)", 60, "g", 190, 21, 22, 8, "estimate", "乳清／牛奶蛋白分離物、膳食纖維、堅果、甜味劑"],
  ["UFIT High Protein Shake", ["ufit", "蛋白奶", "protein shake"], "1 支 (500ml)", 500, "ml", 300, 50, 20, 2, "estimate", "牛奶、牛奶蛋白、香料、甜味劑"],

  // ---- Everyday protein foods ----
  ["雞胸肉（熟，去皮）", ["chicken breast", "雞胸", "gaai hung"], "100g 熟", 100, "g", 165, 31, 0, 3.6, "generic"],
  ["雞胸肉（生，去皮）", ["chicken breast raw", "生雞胸", "雞胸"], "100g 生", 100, "g", 120, 22.5, 0, 2.6, "generic"],
  ["雞髀肉（熟，去皮去骨）", ["chicken thigh", "雞髀", "雞腿"], "100g 熟", 100, "g", 209, 26, 0, 10.9, "generic"],
  ["雞髀（連皮，熟）", ["chicken drumstick", "雞髀", "雞腿", "雞鎚"], "1 隻 (約 100g 肉)", 100, "g", 215, 24, 0, 12, "estimate"],
  ["白飯（熟）", ["white rice", "飯", "米飯", "jasmine rice"], "1 碗 (200g 熟)", 200, "g", 260, 5.4, 56, 0.6, "generic"],
  ["白飯（熟）100g", ["white rice", "飯", "米飯"], "100g 熟", 100, "g", 130, 2.7, 28, 0.3, "generic"],
  ["糙米飯（熟）", ["brown rice", "糙米", "飯"], "1 碗 (200g 熟)", 200, "g", 224, 4.6, 46, 1.8, "generic"],
  ["雞蛋（大）", ["egg", "蛋", "烚蛋", "boiled egg"], "1 隻 (約 50g)", 50, "g", 72, 6.3, 0.4, 5, "generic"],
  ["蛋白", ["egg white", "蛋清"], "1 隻蛋白 (33g)", 33, "g", 17, 3.6, 0.2, 0.1, "generic"],
  ["香蕉", ["banana"], "1 隻中型 (118g)", 118, "g", 105, 1.3, 27, 0.4, "generic"],
  ["希臘乳酪 0%（Greek Yogurt）", ["greek yogurt", "乳酪", "yoghurt"], "170g 杯", 170, "g", 97, 17, 6, 0.7, "generic", "牛奶、乳酸菌"],
  ["Fage Total 0% 希臘乳酪", ["fage", "greek yogurt", "乳酪"], "170g 杯", 170, "g", 97, 17, 5, 0.7, "brand", "牛奶、乳酸菌"],
  ["Skyr 冰島乳酪", ["skyr", "乳酪", "yogurt"], "150g 杯", 150, "g", 95, 17, 6, 0.3, "generic", "脫脂牛奶、乳酸菌"],
  ["Lindahls Kvarg 蛋白乳酪", ["kvarg", "lindahls", "蛋白乳酪", "yogurt"], "150g 杯", 150, "g", 90, 15, 5, 0.3, "estimate", "牛奶、乳酸菌、香料、甜味劑"],
  ["燕麥（乾）", ["oats", "oatmeal", "麥皮", "porridge"], "40g 乾", 40, "g", 154, 5.3, 27, 2.6, "generic"],
  ["半脫脂牛奶", ["semi skimmed milk", "牛奶", "奶"], "250ml", 250, "ml", 115, 8.5, 12, 4.5, "generic"],
  ["全脂牛奶", ["whole milk", "牛奶", "奶"], "250ml", 250, "ml", 160, 8.5, 12, 9.3, "generic"],
  ["豆奶（無糖）", ["soy milk", "豆漿", "豆奶"], "250ml", 250, "ml", 83, 8.3, 1.5, 4.5, "generic"],
  ["吞拿魚罐頭（水浸，瀝乾）", ["tuna", "吞拿魚", "金槍魚"], "100g 瀝乾", 100, "g", 116, 26, 0, 1, "generic"],
  ["三文魚柳（熟）", ["salmon", "三文魚"], "100g 熟", 100, "g", 208, 20, 0, 13, "generic"],
  ["瘦牛肉碎 5%（生）", ["beef mince", "牛肉碎", "免治牛肉"], "100g 生", 100, "g", 137, 21, 0, 5.7, "generic"],
  ["牛扒（西冷，熟）", ["steak", "牛扒", "sirloin"], "100g 熟", 100, "g", 211, 27, 0, 11, "generic"],
  ["豬扒（熟，去肥）", ["pork chop", "豬扒"], "100g 熟", 100, "g", 231, 27, 0, 13, "generic"],
  ["豆腐（硬）", ["tofu", "豆腐"], "100g", 100, "g", 90, 9, 2, 5, "generic"],
  ["茅屋芝士 Cottage Cheese", ["cottage cheese", "芝士"], "100g", 100, "g", 98, 11, 3.4, 4.3, "generic"],
  ["車打芝士 Cheddar", ["cheddar", "芝士", "cheese"], "30g", 30, "g", 125, 7.5, 0.1, 10.3, "generic"],
  ["全麥麵包", ["wholemeal bread", "麵包", "多士", "toast"], "1 片 (40g)", 40, "g", 95, 4, 16, 1, "generic"],
  ["白麵包", ["white bread", "麵包", "多士", "toast"], "1 片 (40g)", 40, "g", 106, 3.6, 20, 1.2, "generic"],
  ["Bagel 貝果", ["bagel", "貝果"], "1 個 (約 105g)", 105, "g", 270, 10, 53, 2, "generic"],
  ["意粉（熟）", ["pasta", "意粉", "spaghetti"], "100g 熟", 100, "g", 158, 5.8, 31, 0.9, "generic"],
  ["意粉（乾）", ["pasta dry", "意粉乾"], "100g 乾", 100, "g", 371, 13, 75, 1.5, "generic"],
  ["焗薯", ["baked potato", "薯仔", "馬鈴薯"], "1 個中型 (200g)", 200, "g", 186, 4, 42, 0.2, "generic"],
  ["番薯（熟）", ["sweet potato", "番薯", "地瓜"], "100g 熟", 100, "g", 86, 1.6, 20, 0.1, "generic"],
  ["牛油果", ["avocado", "牛油果"], "半個 (70g)", 70, "g", 112, 1.4, 6, 10.3, "generic"],
  ["花生醬", ["peanut butter", "花生醬"], "1 湯匙 (16g)", 16, "g", 94, 4, 3, 8, "generic"],
  ["杏仁", ["almonds", "堅果", "nuts"], "一小把 (28g)", 28, "g", 164, 6, 6, 14, "generic"],
  ["橄欖油", ["olive oil", "油"], "1 湯匙 (15ml)", 15, "ml", 119, 0, 0, 13.5, "generic"],
  ["蘋果", ["apple"], "1 個中型 (182g)", 182, "g", 95, 0.5, 25, 0.3, "generic"],
  ["藍莓", ["blueberries", "藍莓"], "100g", 100, "g", 57, 0.7, 14, 0.3, "generic"],
  ["西蘭花（熟）", ["broccoli", "西蘭花"], "100g 熟", 100, "g", 35, 2.4, 7, 0.4, "generic"],
  ["Weetabix", ["weetabix", "麥片", "cereal"], "2 塊 (37.5g)", 37.5, "g", 136, 4.5, 26, 0.8, "brand", "全麥、麥芽大麥、糖、鹽"],
  ["即食麥皮 Porridge Pot", ["porridge", "麥皮", "oats"], "1 杯 (約 57g 乾)", 57, "g", 215, 7, 36, 4.5, "estimate"],

  // ---- Drinks ----
  ["Pocari Sweat 寶礦力", ["pocari", "寶礦力", "sports drink", "電解質"], "1 支 (500ml)", 500, "ml", 125, 0, 31, 0, "brand", "糖、果葡糖漿、果汁、鹽、氯化鉀、乳酸鈣、氯化鎂、維他命 C"],
  ["維他檸檬茶", ["vita lemon tea", "檸檬茶", "維他"], "250ml 盒", 250, "ml", 95, 0, 23, 0, "estimate", "水、糖、紅茶、檸檬汁"],
  ["維他奶豆奶", ["vitasoy", "維他奶", "豆奶"], "250ml 盒", 250, "ml", 140, 7, 18, 4.5, "estimate", "水、大豆、糖"],
  ["益力多 Yakult", ["yakult", "益力多"], "1 支 (65ml)", 65, "ml", 50, 0.9, 11, 0, "estimate", "水、糖、脫脂奶粉、乳酸菌"],
  ["可口可樂 Coke", ["coke", "cola", "可樂"], "1 罐 (330ml)", 330, "ml", 139, 0, 35, 0, "brand"],
  ["Coke Zero 無糖可樂", ["coke zero", "可樂", "cola"], "1 罐 (330ml)", 330, "ml", 1, 0, 0, 0, "brand"],
  ["橙汁", ["orange juice", "橙汁", "果汁"], "250ml", 250, "ml", 112, 1.8, 26, 0.5, "generic"],
  ["Latte 咖啡（半脫脂奶）", ["latte", "咖啡", "coffee"], "中杯 (350ml)", 350, "ml", 150, 10, 15, 5.5, "estimate"],
  ["Americano 黑咖啡", ["americano", "咖啡", "coffee black"], "中杯 (350ml)", 350, "ml", 5, 0.3, 0.5, 0, "generic"],
  ["港式奶茶", ["milk tea", "奶茶", "絲襪奶茶"], "1 杯 (約 350ml)", 350, "ml", 180, 4, 24, 7, "estimate", "紅茶、淡奶、糖"],
  ["檸檬茶（茶餐廳）", ["lemon tea", "檸茶"], "1 杯 (約 400ml)", 400, "ml", 140, 0, 36, 0, "estimate", "紅茶、檸檬、糖漿"],

  // ---- Hong Kong / cha chaan teng (typical-portion estimates) ----
  ["叉燒飯", ["char siu rice", "叉燒", "cha siu"], "1 碟", 450, "g", 750, 32, 95, 26, "estimate", "白飯、叉燒、菜、叉燒汁"],
  ["燒肉飯", ["siu yuk rice", "燒肉", "脆皮燒肉"], "1 碟", 450, "g", 850, 30, 92, 40, "estimate", "白飯、燒腩肉、菜"],
  ["豉油雞飯", ["soy sauce chicken rice", "豉油雞"], "1 碟", 450, "g", 720, 38, 92, 22, "estimate", "白飯、豉油雞、菜"],
  ["海南雞飯", ["hainanese chicken rice", "海南雞"], "1 碟", 450, "g", 780, 36, 88, 30, "estimate", "油飯、白切雞、醬汁"],
  ["雲吞麵", ["wonton noodles", "雲吞", "wonton"], "1 碗", 400, "g", 450, 22, 62, 12, "estimate", "蛋麵、雲吞（蝦、豬肉）、湯、菜"],
  ["牛腩麵", ["beef brisket noodles", "牛腩", "牛腩河"], "1 碗", 450, "g", 650, 34, 70, 24, "estimate", "麵／河粉、牛腩、湯、菜"],
  ["乾炒牛河", ["beef chow fun", "炒河", "牛河"], "1 碟", 450, "g", 900, 30, 95, 42, "estimate", "河粉、牛肉、芽菜、豉油、油"],
  ["揚州炒飯", ["fried rice", "炒飯"], "1 碟", 400, "g", 800, 22, 105, 30, "estimate", "白飯、蛋、叉燒、蝦、青豆、油"],
  ["皮蛋瘦肉粥", ["congee", "粥", "皮蛋瘦肉"], "1 碗 (約 450g)", 450, "g", 280, 16, 38, 6, "estimate", "米、皮蛋、瘦肉、薑、蔥"],
  ["蝦餃", ["har gow", "蝦餃", "點心", "dim sum"], "1 件", 30, "g", 40, 2.5, 5, 1.2, "estimate", "蝦、豬肉、澄麵皮"],
  ["燒賣", ["siu mai", "燒賣", "點心", "dim sum"], "1 件", 30, "g", 55, 3.5, 4, 2.8, "estimate", "豬肉、蝦、雲吞皮"],
  ["叉燒包", ["char siu bao", "叉燒包", "點心", "dim sum"], "1 個", 70, "g", 180, 6, 30, 4, "estimate", "麵粉、叉燒、叉燒汁"],
  ["腸粉（齋）", ["cheung fun", "腸粉", "點心"], "1 條", 80, "g", 110, 2, 20, 2, "estimate", "米漿皮、豉油、芝麻醬"],
  ["菠蘿包", ["pineapple bun", "菠蘿包"], "1 個", 90, "g", 320, 6, 48, 11, "estimate", "麵粉、糖、牛油、脆皮面"],
  ["蛋撻", ["egg tart", "蛋撻"], "1 個", 60, "g", 180, 4, 22, 8.5, "estimate", "撻皮、蛋漿、糖、奶"],
  ["魚蛋（咖喱）", ["fish balls", "魚蛋"], "6 粒", 90, "g", 130, 9, 10, 5.5, "estimate", "魚肉、澱粉、咖喱汁"],
  ["午餐肉", ["spam", "午餐肉"], "2 片 (60g)", 60, "g", 190, 7, 2, 17, "estimate", "豬肉、澱粉、鹽"],
  ["即食麵（公仔麵）", ["instant noodles", "公仔麵", "出前一丁"], "1 包 (約 100g 乾)", 100, "g", 450, 9, 60, 19, "estimate", "麵餅、調味粉、調味油"],
  ["白切雞（去皮）", ["poached chicken", "白切雞", "切雞"], "100g 肉", 100, "g", 190, 27, 0, 8.5, "estimate"],

  // ---- UK high-street (estimates, check the shop's panel) ----
  ["Greggs Sausage Roll", ["greggs", "sausage roll"], "1 條", 100, "g", 327, 9, 25, 21, "estimate", "酥皮、豬肉腸餡"],
  ["Greggs Chicken Bake", ["greggs", "chicken bake"], "1 個", 150, "g", 437, 14, 40, 24, "estimate", "酥皮、雞肉、白汁"],
  ["McDonald's Big Mac", ["big mac", "mcdonalds", "麥當勞", "漢堡包"], "1 個", 219, "g", 508, 26, 42, 25, "estimate", "牛肉餅、麵包、生菜、芝士、醬汁"],
  ["McDonald's 中薯條", ["fries", "mcdonalds", "薯條", "麥當勞"], "中份", 114, "g", 337, 3.5, 44, 16, "estimate", "薯仔、油、鹽"],
  ["McDonald's McChicken Sandwich", ["mcchicken", "mcdonalds", "麥當勞", "雞包"], "1 個", 178, "g", 388, 19, 40, 16, "estimate", "炸雞扒、麵包、生菜、蛋黃醬"],
  ["超市雞肉三文治 Meal Deal", ["meal deal", "sandwich", "三文治"], "1 份三文治", 180, "g", 420, 22, 45, 15, "estimate", "麵包、雞肉、生菜、蛋黃醬"],
  ["Nando's 雞胸配飯（估算）", ["nandos", "nando", "烤雞"], "1 份", 400, "g", 700, 55, 65, 20, "estimate", "烤雞胸、辣味飯、醬汁"],
];

export const FOOD_DATABASE: FoodItem[] = ROWS.map(
  ([name, aliases, servingLabel, servingGrams, unit, kcal, proteinG, carbsG, fatG, kind, ingredients]) => ({
    name,
    aliases,
    servingLabel,
    servingGrams,
    unit,
    kcal,
    proteinG,
    carbsG,
    fatG,
    kind,
    ingredients,
  }),
);

const POPULAR_NAMES = [
  "Huel Black Edition 即飲 Chocolate",
  "Huel Black Edition 粉 Chocolate",
  "雞胸肉（熟，去皮）",
  "白飯（熟）",
  "雞蛋（大）",
  "Whey Protein 蛋白粉（一般）",
  "香蕉",
  "希臘乳酪 0%（Greek Yogurt）",
  "燕麥（乾）",
  "Pocari Sweat 寶礦力",
];

export function popularFoods(): FoodItem[] {
  return POPULAR_NAMES.flatMap((name) => {
    const item = FOOD_DATABASE.find((food) => food.name === name);
    return item ? [item] : [];
  });
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/[\s\-_·/()（）,，]/g, "");
}

/**
 * Live search over the built-in database. Partial English ("hue" -> Huel)
 * and partial Chinese ("雞" -> 雞胸/雞髀) both match; earlier rows (Huel,
 * everyday protein foods) rank first within the same match quality.
 */
export function searchFoods(query: string, limit = 14): FoodItem[] {
  const q = normalize(query.trim());
  if (!q) return [];
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean).map(normalize);
  const scored: { item: FoodItem; score: number; index: number }[] = [];
  const queryIsCjk = /[\u3400-\u9fff]/.test(q);
  FOOD_DATABASE.forEach((item, index) => {
    const rawHaystacks = [item.name, ...item.aliases];
    const haystacks = rawHaystacks.map(normalize);
    let score = 0;
    for (const hay of haystacks) {
      if (hay === q) score = Math.max(score, 100);
      else if (hay.startsWith(q)) score = Math.max(score, 80);
      // Chinese partial terms match anywhere; Latin terms match at a word
      // start so "egg" finds eggs, not Greggs.
      else if (queryIsCjk && hay.includes(q)) score = Math.max(score, 60);
    }
    if (score === 0 && !queryIsCjk) {
      const words = rawHaystacks
        .join(" ")
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(Boolean);
      if (words.some((word) => word.startsWith(q))) score = 70;
    }
    if (score === 0 && tokens.length > 1) {
      const combined = haystacks.join(" ");
      if (tokens.every((token) => combined.includes(token))) score = 40;
    }
    if (score > 0) scored.push({ item, score, index });
  });
  return scored
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.item);
}

/** Does a recent/frequent food match the typed query? */
export function recentMatchesQuery(name: string, query: string): boolean {
  const q = normalize(query.trim());
  if (!q) return true;
  return normalize(name).includes(q);
}
