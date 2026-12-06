import {expandTags,groups} from './taxonomy.mjs';
import {vocabulary} from './vocabulary.mjs';

const definitions = [
  ['Fruit','水果',`
apple|ˈæpəl|苹果
pear|pɛr|梨
peach|pitʃ|桃子；桃色
grape|ɡreɪp|葡萄
plum|plʌm|李子；深紫色
apricot|ˈæprɪˌkɑt|杏；杏色
quince|kwɪns|榅桲
pomegranate|ˈpɑməˌɡrænət|石榴
lychee|ˈlitʃi|荔枝
fig|fɪɡ|无花果
`],
  ['Weather','天气',`
rain|reɪn|雨|下雨
snow|snoʊ|雪|下雪
wind|wɪnd|风|使气喘
fog|fɑɡ|雾|使起雾；使模糊
hail|heɪl|冰雹|下冰雹；招呼；称赞
drizzle|ˈdrɪzəl|毛毛雨|下毛毛雨；淋上少量液体
sleet|slit|冰粒；雨夹雪|下冰粒或雨夹雪
blizzard|ˈblɪzɚd|暴风雪
downpour|ˈdaʊnˌpɔr|倾盆大雨
thunder|ˈθʌndɚ|雷声|打雷；轰隆作响
`],
  ['Birds','鸟类',`
duck|dʌk|鸭子|低头躲避；迅速闪身
owl|aʊl|猫头鹰
goose|ɡus|鹅
crow|kroʊ|乌鸦|（公鸡）啼叫；得意地夸耀
swan|swɑn|天鹅
heron|ˈhɛrən|鹭
magpie|ˈmæɡˌpaɪ|喜鹊
kestrel|ˈkɛstrəl|红隼
kingfisher|ˈkɪŋˌfɪʃɚ|翠鸟
albatross|ˈælbəˌtrɑs|信天翁；沉重的负担
`],
  ['Clothing','衣物',`
shirt|ʃɝt|衬衫
skirt|skɝt|半身裙|沿边缘经过；绕开
coat|koʊt|外套；涂层|给……涂上一层
socks|sɑks|袜子（复数）
scarf|skɑrf|围巾
waistcoat|ˈweɪsˌkoʊt|西装马甲
cardigan|ˈkɑrdɪɡən|针织开衫
poncho|ˈpɑnˌtʃoʊ|披风式外衣
overalls|ˈoʊvɚˌɔlz|背带工作裤（复数）
blazer|ˈbleɪzɚ|休闲西装外套
`],
  ['Kitchen','厨房用具',`
fork|fɔrk|叉子；分岔处|分岔；用叉子叉
spoon|spun|勺子|用勺舀
plate|pleɪt|盘子；薄板|给……镀上一层金属
bowl|boʊl|碗|打保龄球；（板球）投球
pan|pæn|平底锅|严厉批评；横摇镜头
colander|ˈkɑləndɚ|滤水盆
ladle|ˈleɪdəl|长柄汤勺|用长柄勺舀
grater|ˈɡreɪtɚ|擦丝器
sieve|sɪv|筛子|用筛子筛
whisk|wɪsk|打蛋器|迅速搅打；迅速带走
`],
  ['Instruments','乐器',`
piano|piˈænoʊ|钢琴||轻柔的（音乐术语）|轻柔地
violin|ˌvaɪəˈlɪn|小提琴
flute|flut|长笛；细长的高脚杯
drum|drʌm|鼓；圆桶|打鼓；连续敲击
guitar|ɡɪˈtɑr|吉他
oboe|ˈoʊboʊ|双簧管
cello|ˈtʃɛloʊ|大提琴
clarinet|ˌklærəˈnɛt|单簧管
bassoon|bəˈsun|巴松管；大管
accordion|əˈkɔrdiən|手风琴
`],
  ['Transport','交通工具',`
bus|bʌs|公共汽车|用公共汽车运送；（美）收拾餐桌
train|treɪn|火车|训练
taxi|ˈtæksi|出租车|（飞机在地面）滑行
truck|trʌk|卡车|用卡车运送
ferry|ˈfɛri|渡轮|用渡轮运送；来回运送
gondola|ˈɡɑndələ|贡多拉小船；缆车吊厢
schooner|ˈskunɚ|纵帆船
moped|ˈmoʊˌpɛd|轻便摩托车
monorail|ˈmɑnəˌreɪl|单轨铁路；单轨列车
hovercraft|ˈhʌvɚˌkræft|气垫船
`],
  ['Furniture','家具',`
chair|tʃɛr|椅子；主席|主持
desk|dɛsk|书桌；办公桌
sofa|ˈsoʊfə|沙发
bed|bɛd|床；河床；花坛|给……安排睡处
stool|stul|凳子；粪便
ottoman|ˈɑtəmən|软垫脚凳；无靠背软座
sideboard|ˈsaɪdˌbɔrd|餐边柜
armchair|ˈɑrmˌtʃɛr|扶手椅
wardrobe|ˈwɔrˌdroʊb|衣柜；全部衣物
bookcase|ˈbʊkˌkeɪs|书柜
`],
  ['Vegetables','蔬菜',`
carrot|ˈkærət|胡萝卜；诱因
onion|ˈʌnjən|洋葱
pea|pi|豌豆
cabbage|ˈkæbɪdʒ|卷心菜
spinach|ˈspɪnɪtʃ|菠菜
artichoke|ˈɑrtəˌtʃoʊk|洋蓟
asparagus|əˈspærəɡəs|芦笋
parsnip|ˈpɑrsnɪp|欧洲防风草；其可食根
turnip|ˈtɝnɪp|芜菁
watercress|ˈwɔtɚˌkrɛs|西洋菜；豆瓣菜
`],
  ['Baking','烘焙',`
flour|ˈflaʊɚ|面粉|撒上面粉
yeast|jist|酵母
dough|doʊ|面团；（口语）钱
oven|ˈʌvən|烤箱
butter|ˈbʌtɚ|黄油|涂黄油
parchment paper|ˈpɑrtʃmənt ˌpeɪpɚ|烘焙纸
sourdough|ˈsaʊɚˌdoʊ|酸种面团；酸种面包
shortbread|ˈʃɔrtˌbrɛd|黄油酥饼
spatula|ˈspætʃələ|刮刀；锅铲
rolling pin|ˈroʊlɪŋ ˌpɪn|擀面杖
`],
];

const extraTags={
  bird:['Birds'],
  whisk:['Baking'],sieve:['Baking'],oven:['Cookware'],spatula:['Kitchen'],
  'rolling pin':['Kitchen'],peach:['Colors'],plum:['Colors'],orange:['Colors'],teal:['Water Birds'],
  train:['Rail'],monorail:['Rail'],ferry:['Watercraft'],gondola:['Watercraft'],
  schooner:['Sailing Vessels'],bus:['Road Vehicles'],taxi:['Road Vehicles'],
  truck:['Road Vehicles'],moped:['Road Vehicles'],hovercraft:['Watercraft'],
  owl:['Birds of Prey'],kestrel:['Birds of Prey'],duck:['Water Birds'],
  goose:['Water Birds'],swan:['Water Birds'],heron:['Water Birds'],
  whale:['Mammals'],dolphin:['Mammals'],seal:['Mammals'],narwhal:['Mammals'],manatee:['Mammals'],
  spinach:['Leafy Greens'],watercress:['Leafy Greens'],cabbage:['Leafy Greens'],
  scarf:['Accessories'],coat:['Outerwear'],poncho:['Outerwear'],blazer:['Outerwear'],
  fork:['Cutlery'],spoon:['Cutlery'],pan:['Cookware'],
  guitar:['String Instruments'],violin:['String Instruments'],cello:['String Instruments'],
  flute:['Wind Instruments'],oboe:['Wind Instruments'],clarinet:['Wind Instruments'],
  bassoon:['Wind Instruments'],accordion:['Wind Instruments'],drum:['Percussion'],
  chair:['Seating'],stool:['Seating'],sofa:['Seating'],armchair:['Seating'],ottoman:['Seating'],
  wardrobe:['Storage Furniture'],sideboard:['Storage Furniture'],bookcase:['Storage Furniture'],
  rain:['Precipitation'],snow:['Precipitation'],drizzle:['Precipitation'],hail:['Precipitation'],
  sleet:['Precipitation'],downpour:['Precipitation'],blizzard:['Storms'],
  brush:['Hand Tools'],knife:['Hand Tools'],shovel:['Hand Tools'],hoe:['Hand Tools'],
  rake:['Hand Tools'],trowel:['Hand Tools'],saw:['Garden Tools'],shears:['Hand Tools'],
  library:['Buildings'],museum:['Buildings'],school:['Buildings'],
  hospital:['Buildings'],courthouse:['Buildings'],observatory:['Buildings'],
  auditorium:['Buildings','Rooms'],planetarium:['Buildings'],palette:['Colors'],
  tongs:['Hand Tools'],water:['Nature'],
};

const bakingSupplies=new Set(['oven','parchment paper','spatula','rolling pin','whisk','sieve']);
const partsOfSpeech=['n.','v.','adj.','adv.'];
function entry(word,group,ipa,meanings,difficulty){
  const senses=meanings.flatMap((zh,i)=>zh.trim()?[{pos:partsOfSpeech[i],zh:zh.trim()}]:[]);
  const tags=expandTags([group,...(extraTags[word]||[])]).filter(tag=>tag!=='Food'||!bakingSupplies.has(word));
  return {word,ipa,zh:senses[0].zh,senses,group,tags,difficulty,frequency:difficulty==='basic'?'common':'stretch'};
}

const existing=definitions.flatMap(([group,,rows])=>rows.trim().split('\n').map((row,index)=>{
  const [word,ipa,...meanings]=row.split('|');
  return [word,entry(word,group,ipa,meanings,index<5?'basic':'advanced')];
}));
const added=vocabulary.flatMap(([group,rows])=>rows.trim().split('\n').map(row=>{
  const [word,ipa,...meanings]=row.split('|');
  const advanced=ipa.startsWith('+');
  return [word,entry(word,group,advanced?ipa.slice(1):ipa,meanings,advanced?'advanced':'basic')];
}));

export {groups};
export const words=Object.fromEntries([...existing,...added]);
