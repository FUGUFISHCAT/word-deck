export {deal} from './deal.mjs';

export function peek(state,source){
  if(!source)return null;
  return (source.kind==='waste'?state.waste:state.columns[source.index])?.at(-1)||null;
}

export function movable(state,source){
  const card=peek(state,source);
  if(!card||card.up===false)return [];
  if(source.kind==='waste'||card.type==='category')return [card];
  const pile=state.columns[source.index];
  let start=pile.length-1;
  while(start>0){
    const underneath=pile[start-1];
    if(!underneath.up||underneath.type!=='word'||underneath.group!==card.group)break;
    start--;
  }
  return pile.slice(start);
}

export function canDraw(state){return state.stock.length>0||state.waste.length>0;}
export function draw(state){
  if(state.stock.length)state.waste.push(state.stock.shift());
  else state.stock=state.waste.splice(0);
}

// A migrated V0.1 board may have an already uncovered, face-down top card.
export function flip(state,index){
  const top=state.columns[index].at(-1);
  if(top)top.up=true;
}
export function isWon(state){return state.done.length===Object.keys(state.target).length;}

export function move(state,source,destination){
  const cards=movable(state,source);
  if(!cards.length||!destination||source.kind===destination.kind&&source.index===destination.index)return {ok:false};
  const lead=cards[0];
  const from=source.kind==='waste'?state.waste:state.columns[source.index];
  const position=destination.kind==='waste'?'waste':destination.kind+'-'+destination.index;
  const result={ok:true,position,group:lead.group,count:cards.length};

  if(destination.kind==='column'){
    const pile=state.columns[destination.index];
    const top=pile.at(-1);
    if(top&&(top.up===false||lead.type!=='word'||top.type!=='word'))return {ok:false,message:'请放到空牌列或同类单词上'};
    if(top&&top.group!==lead.group){
      return {ok:false,errors:cards.map(card=>card.id),message:'只有同类单词可以接龙'};
    }
    pile.push(...cards.map(card=>({...card,up:true})));
  }else if(destination.kind==='slot'){
    const slot=state.slots[destination.index];
    if(lead.type==='category'){
      if(slot)return {ok:false,message:'请把类别牌放进空槽'};
      state.slots[destination.index]={group:lead.group,words:[]};
    }else{
      if(!slot)return {ok:false,message:'先放一张类别牌，也可以先在牌列接龙'};
      if(slot.group!==lead.group){
        return {ok:false,errors:cards.map(card=>card.id),message:'这些单词不属于这个类别'};
      }
      slot.words.push(...cards.map(card=>card.id));
      if(slot.words.length===state.target[lead.group]){
        state.done.push(lead.group);
        state.slots[destination.index]=null;
        result.complete=true;
      }
    }
  }else if(destination.kind==='waste'&&source.kind==='column'){
    // The waste still deals one card at a time, including cards parked as a run.
    state.waste.push(...cards);
  }else{
    return {ok:false};
  }

  from.splice(-cards.length);
  const exposed=source.kind==='column'?from.at(-1):null;
  if(exposed?.up===false){
    exposed.up=true;
    result.flipped='column-'+source.index;
  }
  return result;
}

export function hint(state){
  if(isWon(state))return null;
  const active=new Map(state.slots.flatMap((slot,index)=>slot?[[slot.group,index]]:[]));
  const empty=state.slots.indexOf(null);
  const slotFor=card=>card.type==='word'?active.get(card.group):empty>=0?empty:undefined;
  const columns=state.columns.map((_,index)=>({kind:'column',index}));
  const sources=columns.concat({kind:'waste'});
  const faceUp=sources.filter(source=>movable(state,source).length>0);

  let merge;
  let mergeScore=-1;
  for(const source of faceUp){
    const top=peek(state,source);
    if(top.type!=='word')continue;
    const destination=columns.find(column=>{
      const other=peek(state,column);
      return (source.kind!=='column'||source.index!==column.index)&&other?.up&&other.type==='word'&&other.group===top.group;
    });
    if(!destination)continue;
    const uncover=source.kind==='column'&&state.columns[source.index].length>movable(state,source).length;
    const score=uncover?2:source.kind==='column'?1:0;
    if(score>mergeScore){merge={kind:'move',source,destination,message:'把高亮的同类单词叠在一起'};mergeScore=score;}
  }
  if(merge)return merge;

  const filing=faceUp.flatMap(source=>{
    const card=peek(state,source);
    const index=slotFor(card);
    if(index===undefined)return [];
    const count=movable(state,source).length;
    const slot=state.slots[index];
    // Finish open categories first, then file single words/runs, then open another category.
    const priority=slot? (slot.words.length+count===state.target[slot.group]?100:10)+count:0;
    return [{source,index,count,priority}];
  }).sort((a,b)=>b.priority-a.priority)[0];
  if(filing){
    return {kind:'move',source:filing.source,destination:{kind:'slot',index:filing.index},
      message:filing.count>1?'把整组单词移入高亮归类槽':'把高亮牌移入高亮归类槽'};
  }

  // Every unfinished valid board has at least one actionable card. Find the
  // nearest hidden one, then compare uncovering it with cycling the stock.
  const buried=columns.flatMap(source=>{
    const pile=state.columns[source.index];
    const index=pile.findLastIndex(card=>slotFor(card)!==undefined);
    return index<0?[]:[{source,blockers:pile.length-1-index}];
  }).sort((a,b)=>a.blockers-b.blockers)[0];
  const stockIndex=state.stock.findIndex(card=>slotFor(card)!==undefined);
  const recycleIndex=state.waste.findIndex(card=>slotFor(card)!==undefined);
  const draws=stockIndex>=0?stockIndex+1:recycleIndex>=0?state.stock.length+recycleIndex+2:Infinity;
  if(draws<Infinity&&(!buried||draws<=buried.blockers+1)){
    return {kind:'draw',message:state.stock.length?'抽牌，找能归类的牌':'点抽牌堆回收弃牌，再继续抽'};
  }

  if(!buried)return null;
  const {source}=buried;
  if(peek(state,source).up===false)return {kind:'flip',source,message:'翻开高亮牌列的顶牌'};
  const free=columns.find(({index})=>state.columns[index].length===0);
  return free
    ?{kind:'move',source,destination:free,message:'把挡路的牌移到空牌列'}
    :{kind:'move',source,destination:{kind:'waste'},message:'把挡路的牌移到弃牌堆'};
}

export function isStuck(state){return !isWon(state)&&!hint(state);}
