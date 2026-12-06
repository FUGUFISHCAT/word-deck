// Stable internal keys also identify category cards in saved games.
const rows=[
  ['Food','食物'],
  ['Fruit','水果','Food'],
  ['Vegetables','蔬菜','Food'],
  ['Leafy Greens','绿叶蔬菜','Vegetables'],
  ['Baking','烘焙','Food'],
  ['Grains','谷物','Food'],
  ['Drinks','饮品','Food'],
  ['Animals','动物'],
  ['Seasons','季节'],
  ['Family','家庭成员'],
  ['Mammals','哺乳动物','Animals'],
  ['Felines','猫科动物','Mammals'],
  ['Marsupials','有袋动物','Mammals'],
  ['Primates','灵长类','Mammals'],
  ['Birds','鸟类','Animals'],
  ['Birds of Prey','猛禽','Birds'],
  ['Water Birds','水鸟','Birds'],
  ['Reptiles','爬行动物','Animals'],
  ['Marine Animals','海洋动物','Animals'],
  ['Clothing','服装'],
  ['Accessories','配饰','Clothing'],
  ['Jewelry','珠宝首饰','Accessories'],
  ['Footwear','鞋履','Clothing'],
  ['Outerwear','外穿衣物','Clothing'],
  ['Music','音乐'],
  ['Instruments','乐器','Music'],
  ['String Instruments','弦乐器','Instruments'],
  ['Wind Instruments','管乐器','Instruments'],
  ['Percussion','打击乐器','Instruments'],
  ['Art','艺术'],
  ['Painting','绘画','Art'],
  ['Painting Techniques','绘画技法','Painting'],
  ['Art Materials','美术材料','Painting'],
  ['Photography','摄影','Art'],
  ['Nature','自然'],
  ['Weather','天气','Nature'],
  ['Precipitation','降水','Weather'],
  ['Storms','风暴','Weather'],
  ['Landforms','地貌','Nature'],
  ['Plants','植物','Nature'],
  ['Trees','树木','Plants'],
  ['Flowers','花卉','Plants'],
  ['Emotions','情绪'],
  ['Positive Emotions','积极情绪','Emotions'],
  ['Relief','宽慰与放松','Positive Emotions'],
  ['Negative Emotions','消极情绪','Emotions'],
  ['Fear','恐惧与紧张','Negative Emotions'],
  ['Transport','交通工具'],
  ['Watercraft','水上交通工具','Transport'],
  ['Sailing Vessels','帆船','Watercraft'],
  ['Rail','轨道交通工具','Transport'],
  ['Road Vehicles','道路交通工具','Transport'],
  ['Everyday Objects','日常物件'],
  ['Kitchen','厨房用具','Everyday Objects'],
  ['Cutlery','餐具','Kitchen'],
  ['Cookware','烹调用具','Kitchen'],
  ['Furniture','家具','Everyday Objects'],
  ['Seating','座具','Furniture'],
  ['Storage Furniture','收纳家具','Furniture'],
  ['Stationery','文具','Everyday Objects'],
  ['Tools','工具'],
  ['Hand Tools','手动工具','Tools'],
  ['Garden Tools','园艺工具','Tools'],
  ['Sports','运动'],
  ['Team Sports','团队运动','Sports'],
  ['Winter Sports','冬季运动','Sports'],
  ['Places','场所'],
  ['Shops','商店','Places'],
  ['Public Places','公共场所','Places'],
  ['Buildings','建筑','Places'],
  ['Architecture','建筑构件'],
  ['Rooms','房间','Architecture'],
  ['Time','时间'],
  ['Body','人体'],
  ['Body Parts','身体部位','Body'],
  ['Face','面部','Body Parts'],
  ['Colors','颜色'],
  ['Writing','写作'],
  ['Punctuation','标点符号','Writing'],
];

export const taxonomy=Object.fromEntries(rows.map(([id,zh,parent])=>[id,{id,zh,parent}]));
export const groups=Object.fromEntries(rows.map(([id,zh])=>[id,zh]));

export function ancestry(id){
  const path=[];
  for(let node=taxonomy[id];node;node=taxonomy[node.parent])path.push(node.id);
  return path;
}
export const depth=Object.fromEntries(rows.map(([id])=>[id,ancestry(id).length]));
export const expandTags=tags=>[...new Set(tags.flatMap(ancestry))];

export function categoriesConflict(a,b){
  const pair=[a,b];
  const lineage=[...ancestry(a),...ancestry(b)];
  return ancestry(a).includes(b)||ancestry(b).includes(a)||
    pair.includes('Baking')&&lineage.includes('Kitchen')||
    pair.includes('Nature')&&lineage.includes('Animals')||
    pair.includes('Plants')&&lineage.includes('Food');
}
