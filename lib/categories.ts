export const CATEGORIES = [
 ["nature","Nature"],["fashion","Fashion"],["travel","Travel"],["food","Food"],
 ["technology","Technology"],["animals","Animals"],["art","Art"],["lifestyle","Lifestyle"],
 ["home-decor","Home Decor"],["diy-crafts","DIY & Crafts"],["beauty","Beauty"],["fitness","Fitness"],
 ["cars","Cars"],["architecture","Architecture"],["wedding","Wedding"],["photography","Photography"]
] as const;
export const categoryName=(slug?:string|null)=>CATEGORIES.find(c=>c[0]===slug)?.[1]||"Ideas";
