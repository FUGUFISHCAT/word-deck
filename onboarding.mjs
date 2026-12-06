// Curated lessons use the same word IDs and game engine as generated levels.
export const lessons={
  1:{
    Animals:['cat','dog','rabbit'],
    Seasons:['spring','summer','autumn','winter'],
    Colors:['red','blue','green'],
  },
  2:{
    Weather:['sunny','rainy','windy','cloudy'],
    Fruit:['apple','banana','orange','grape'],
    Clothing:['shirt','dress','coat','socks'],
    Animals:['bird','fish','dog'],
  },
  3:{
    'Body Parts':['hand','eye','nose','ear','foot'],
    Family:['mother','father','sister','brother'],
    Seasons:['spring','summer','autumn','winter'],
    Food:['bread','rice','milk','egg','cheese'],
    Colors:['yellow','pink','black','white'],
  },
  4:{
    Animals:['cat','horse','bird','fish','duck','magpie'],
    Weather:['sunny','rainy','windy','cloudy','fog','drizzle'],
    Fruit:['apple','banana','orange','pear','grape','fig'],
    Clothing:['shirt','dress','coat','socks','jeans'],
    Family:['mother','father','sister','brother'],
    'Body Parts':['hand','leg','eye','nose'],
  },
  5:{
    Animals:['dog','rabbit','bird','fish','horse','heron'],
    Weather:['sunny','rainy','windy','cloudy','snow','downpour'],
    Food:['bread','rice','milk','egg','cheese','dough'],
    Clothing:['shirt','dress','coat','socks','jeans','cardigan'],
    'Body Parts':['hand','eye','nose','ear','foot'],
    Colors:['red','blue','green','yellow','pink','black','white'],
  },
};

export const categoryName=id=>({Fruit:'Fruits',Clothing:'Clothes'}[id]||id);
