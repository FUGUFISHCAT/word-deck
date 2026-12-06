import {lessons} from './onboarding.mjs';
import {reviewDealWeight} from './review-core.mjs';
import {words} from './words.mjs';
import {categoriesConflict,depth,groups} from './taxonomy.mjs';

const eligible={basic:{},mixed:{},advanced:{}};
for(const id of Object.keys(groups)){
  const matches=Object.values(words).filter(word=>word.tags.includes(id));
  eligible.mixed[id]=matches;
  for(const tier of ['basic','advanced'])eligible[tier][id]=matches.filter(word=>word.difficulty===tier);
}

const settings={
  relaxed:{offset:0,slots:3,table:.61},
  classic:{offset:1,slots:3,table:.65},
  tricky:{offset:2,slots:2,table:.69},
};

export function levelPlan(level,paper){
  const {offset,slots,table}=settings[paper];
  const lesson=lessons[level];
  if(lesson){
    const sizes=Object.values(lesson).map(items=>items.length);
    const shape=[
      {columns:3,slots:2,depths:offset===2?[1,2,3]:[1,2,2]},
      {columns:4,slots:2,depths:[1,2,3+offset,3]},
      {columns:4,slots:3,depths:[2,3,4+offset,4]},
      {columns:4,slots,table},
      {columns:4,slots,table},
    ][level-1];
    return {...shape,lessonStarter:Object.keys(lesson)[0],categories:sizes.length,words:sizes.reduce((a,b)=>a+b),maxPer:Math.max(...sizes)};
  }

  const band=level<=10?0:level<=20?1:2;
  const categories=[6,8,9][band]+offset+(band===2&&offset===2&&level%3===0?1:0);
  const words=[36,40,45][band]+offset*[4,7,7][band]+
    (band===0?Math.floor((level-6)*.8):band===1?Math.floor((level-11)*.65):(level-21)%7);
  const narrow=band===0?(level>=8?1:0):band===1?2:4+offset;
  const medium=band===0?3:band===1?4:Math.min(4,categories-narrow);
  return {categories,words,columns:band===0?4:5,slots,maxPer:8,table,
    tiers:[...Array(narrow).fill(3),...Array(medium).fill(2),...Array(categories-narrow-medium).fill(1)]};
}

function shuffle(items,random){
  const result=[...items];
  for(let index=result.length-1;index>0;index--){
    const other=Math.floor(random()*(index+1));
    [result[index],result[other]]=[result[other],result[index]];
  }
  return result;
}

function unambiguous(group,chosen,pools){
  return pools[group].filter(word=>!word.tags.some(tag=>tag!==group&&chosen.includes(tag)));
}

function chooseCategories(plan,pools,random){
  const candidates=Object.keys(pools).filter(id=>pools[id].length>=3);
  let best=[];
  let bestCapacity=0;
  for(let attempt=0;attempt<64;attempt++){
    const chosen=[];
    const ordered=shuffle(candidates,random);
    for(const tier of plan.tiers){
      const allowed=id=>!chosen.includes(id)&&chosen.every(other=>!categoriesConflict(id,other))&&
        [...chosen,id].every(group=>unambiguous(group,[...chosen,id],pools).length>=3);
      const group=ordered.find(id=>depth[id]===tier&&allowed(id))||ordered.find(allowed);
      if(!group)break;
      chosen.push(group);
    }
    if(chosen.length!==plan.categories)continue;
    const capacity=chosen.reduce((sum,id)=>sum+Math.min(plan.maxPer,unambiguous(id,chosen,pools).length),0);
    if(capacity>bestCapacity){best=chosen;bestCapacity=capacity;}
    if(capacity>=plan.words)return chosen;
  }
  if(best.length===plan.categories)return best;
  throw new Error('词库不足，无法生成无歧义的牌局');
}

function sizesFor(plan,counts,random){
  const sizes=counts.map(()=>3);
  const limit=Math.min(plan.words,counts.reduce((sum,count)=>sum+count,0));
  for(let total=sizes.length*3;total<limit;total++){
    const room=sizes.flatMap((size,index)=>size<counts[index]?[index]:[]);
    sizes[room[Math.floor(random()*room.length)]]++;
  }
  if(sizes.every(size=>size===sizes[0])&&sizes[0]>3){
    const grow=sizes.findIndex((size,index)=>size<counts[index]);
    if(grow>=0){
      sizes[grow]++;
      sizes[(grow+1)%sizes.length]--;
    }
  }
  return sizes;
}

function weightedPick(pool,profile,level,random){
  const weights=pool.map(({word})=>{
    const entry=profile[word]||{};
    const interest=Math.min(1.5,(entry.lookups||0)*.15+(entry.errors||0)*.24+(entry.saved?.32:0));
    const recent=level-(entry.lastSeen??-100);
    return (1+interest)*reviewDealWeight(entry)*(recent===1?.18:recent===2?.54:1);
  });
  let ticket=random()*weights.reduce((total,weight)=>total+weight,0);
  const index=weights.findIndex(weight=>(ticket-=weight)<0);
  return pool.splice(index<0?pool.length-1:index,1)[0];
}

function pileDepths(plan,total,random){
  if(plan.depths)return shuffle(plan.depths,random);
  // The eight-card depth cap takes precedence over the target ratio on the largest boards.
  const size=Math.min(plan.columns*8-1,Math.round(total*plan.table));
  const depths=Array(plan.columns).fill(4);
  for(let count=plan.columns*4;count<size;count++){
    const room=depths.flatMap((value,index)=>value<8?[index]:[]);
    depths[room[Math.floor(random()*room.length)]]++;
  }
  if(depths.every(value=>value===depths[0])){
    depths[0]++;
    depths[1]--;
  }
  return depths;
}

function wordFor(queue,pile){
  const last=pile.at(-1);
  const next=queue.findIndex(card=>card.group!==last?.group);
  return queue.splice(Math.max(0,next),1)[0];
}

function distribute(cards,keys,depths,plan,paper,random){
  const shuffled=shuffle(cards,random);
  const first=plan.lessonStarter?shuffled.splice(shuffled.findIndex(card=>card.group!==plan.lessonStarter),1)[0]:shuffled.shift();
  const second=shuffled.splice(shuffled.findIndex(card=>card.group===first.group),1)[0];
  const keyDeck=shuffle(keys,random);
  const starter=keyDeck.splice(keyDeck.findIndex(card=>plan.lessonStarter?card.group===plan.lessonStarter:card.group!==first.group),1)[0];
  const opening=[starter,first,second];
  const columns=depths.map((_,index)=>[{...(opening[index]||wordFor(shuffled,[])),up:true}]);

  // Piles are assembled from top to bottom. Bury category cards in different columns
  // and behind different groups to create reasons to free a column early.
  const buriedCount=plan.table?Math.min(columns.length,keyDeck.length-1):1;
  const buriedColumns=shuffle(columns.map((_,index)=>index).filter(index=>depths[index]>1),random).slice(0,buriedCount);
  const positions=new Map(buriedColumns.map(index=>{
    const max=depths[index]-1;
    const at=paper==='tricky'?Math.max(1,max-1):1+Math.floor(random()*Math.min(4,max));
    return [index,{at,card:keyDeck.shift()}];
  }));
  for(let layer=1;layer<Math.max(...depths);layer++){
    columns.forEach((pile,index)=>{
      if(layer>=depths[index])return;
      const reserved=positions.get(index);
      const card=reserved?.at===layer?reserved.card:wordFor(shuffled,pile);
      pile.push({...card,up:false});
    });
  }
  const stock=shuffled;
  keyDeck.forEach((card,index)=>{
    const window=(index+1)/(keyDeck.length+1);
    const skew=paper==='tricky'?.1:paper==='relaxed'?-.08:0;
    stock.splice(Math.floor(stock.length*Math.max(0,Math.min(1,window+skew))),0,card);
  });
  return {columns:columns.map(pile=>pile.reverse()),stock};
}

function commonCounts(pools,sizes,random){
  const limits=pools.map((pool,index)=>{
    const common=pool.filter(word=>word.frequency==='common').length;
    return {min:Math.max(0,sizes[index]-(pool.length-common)),max:Math.min(sizes[index],common)};
  });
  const counts=limits.map(limit=>limit.min);
  const goal=Math.min(Math.round(sizes.reduce((a,b)=>a+b)*.7),limits.reduce((sum,limit)=>sum+limit.max,0));
  for(let count=counts.reduce((a,b)=>a+b);count<goal;count++){
    const available=counts.flatMap((value,index)=>value<limits[index].max?[index]:[]);
    counts[available[Math.floor(random()*available.length)]]++;
  }
  return counts;
}

export function deal({level,vocab,paper,profile,random=Math.random}){
  const plan=levelPlan(level,paper);
  const lesson=lessons[level];
  const pools=eligible[vocab];
  const chosen=lesson?Object.keys(lesson):chooseCategories(plan,pools,random);
  const poolsForLevel=lesson?null:chosen.map(id=>unambiguous(id,chosen,pools));
  const sizes=lesson?Object.values(lesson).map(ids=>ids.length):
    sizesFor(plan,poolsForLevel.map(pool=>Math.min(plan.maxPer,pool.length)),random);
  const target=Object.fromEntries(chosen.map((id,index)=>[id,sizes[index]]));
  const keys=chosen.map(group=>({id:'@'+group,type:'category',group}));
  const common=!lesson&&vocab==='mixed'?commonCounts(poolsForLevel,sizes,random):null;
  const cards=chosen.flatMap((group,index)=>{
    let ids;
    if(lesson)ids=lesson[group];
    else if(common){
      const pool=poolsForLevel[index];
      const everyday=pool.filter(word=>word.frequency==='common');
      const stretch=pool.filter(word=>word.frequency==='stretch');
      ids=Array.from({length:sizes[index]},(_,n)=>weightedPick(n<common[index]?everyday:stretch,profile,level,random).word);
    }else ids=Array.from({length:sizes[index]},()=>weightedPick(poolsForLevel[index],profile,level,random).word);
    return ids.map(id=>({id,type:'word',group}));
  });
  const {columns,stock}=distribute(cards,keys,pileDepths(plan,keys.length+cards.length,random),plan,paper,random);
  return {level,vocab,paper,target,columns,stock,lesson:Boolean(lesson),slots:Array(plan.slots).fill(null),waste:[],done:[]};
}
