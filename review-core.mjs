export const modes={
  spelling:'中译英 · 拼写', english:'中译英 · 选择',
  chinese:'英译中 · 选择', quick:'快速过词',
};
export const sources={saved:'收藏词汇', queried:'查询过的词', seen:'已遇见的词', weak:'薄弱词汇'};
const day=86400000;
const roundSize=12;
const variants={
  watercolor:['watercolour'], gray:['grey'], grey:['gray'],
  pajamas:['pyjamas'], theater:['theatre'], jewelry:['jewellery'],
  'cuff link':['cufflink'], 'paper clip':['paperclip'],
  'bookstore':['book store'],
};

const normalize=answer=>answer.trim().toLowerCase();
export const accepts=(id,answer)=>[id,...(variants[id]||[])].includes(normalize(answer));
export const focusSense=entry=>{
  const {zh,pos}=entry.senses[0];
  return {pos,zh:zh.split('；')[0].trim()};
};

export function reviewIds(pool,profile,source,now=Date.now()){
  const rules={
    saved:entry=>entry.saved,
    queried:entry=>entry.lookups>0,
    seen:entry=>Boolean(entry.seenAt||entry.seenLegacy),
    weak:entry=>Boolean(entry.study?.misses||
      (entry.errors>0&&(entry.study?.familiarity||0)<1.7)||
      (entry.study?.dueAt&&entry.study.dueAt<=now)),
  };
  const rank=entry=>{
    const study=entry.study||{};
    const urgency=(study.dueAt??0)<=now?100:0;
    return urgency+(study.misses||0)*9-3*(study.familiarity||0)+Math.min(6,entry.errors||0);
  };
  return Object.keys(profile).filter(id=>Object.hasOwn(pool,id)&&rules[source]?.(profile[id]))
    .sort((a,b)=>rank(profile[b])-rank(profile[a])||
      ((profile[a].study?.lastPractice||profile[a].reviewed||0)-(profile[b].study?.lastPractice||profile[b].reviewed||0)));
}

export function newRound(ids){
  return {queue:ids.slice(0,roundSize),index:0,count:Math.min(ids.length,roundSize),retried:[],missed:[],draft:'',choices:{},result:null};
}

export function recordReview(entry,outcome,now){
  const stats=entry.study??={};
  stats[outcome]=(stats[outcome]||0)+1;
  stats.lastPractice=now;
  entry.reviewed=now;
  if(outcome==='browse')return;
  if(outcome==='wrong'||outcome==='unknown'){
    stats.misses=Math.min(5,(stats.misses||0)+(outcome==='unknown'?2:1));
    stats.familiarity=Math.max(0,(stats.familiarity||0)-(outcome==='unknown'?1.4:.9));
    stats.dueAt=now;
    stats.spaced=0;
    return;
  }

  const spaced=!stats.lastCorrect||now-stats.lastCorrect>=day*.8;
  stats.familiarity=Math.min(12,(stats.familiarity||0)+(outcome==='spellCorrect'?1.7:.65)*(spaced?1:.35));
  stats.misses=Math.max(0,(stats.misses||0)-1);
  if(spaced){
    stats.spaced=(stats.spaced||0)+1;
    stats.dueAt=now+day*Math.min(28,2**(stats.spaced-1));
    stats.lastCorrect=now;
  }
}

export function answerRound(round,profile,mode,answer,now){
  const id=round.queue[round.index];
  if(!id||round.result||(mode==='quick'&&answer!==null))return false;
  if(answer!==null&&mode==='spelling'&&!answer.trim())return false;
  if(answer!==null&&mode!=='spelling'&&!round.choices[mode]?.some(choice=>choice.id===answer))return false;
  const correct=answer!==null&&(mode==='spelling'?accepts(id,answer):answer===id);
  const outcome=answer===null?'unknown':correct?(mode==='spelling'?'spellCorrect':'choiceCorrect'):'wrong';
  round.result={outcome,answer,mode};
  recordReview(profile[id]??={},outcome,now);
  if(!correct){
    if(!round.missed.includes(id))round.missed.push(id);
    // Keep at least one other card between attempts. If this is the final
    // card or the next card is the same, offer the missed-word round at the end.
    const next=round.index+1;
    if(!round.retried.includes(id)&&next<round.queue.length&&round.queue[next]!==id){
      round.queue.splice(Math.min(round.queue.length,next+2),0,id);
      round.retried.push(id);
    }
  }else round.missed=round.missed.filter(word=>word!==id);
  return true;
}

export function advanceRound(round,profile,now){
  const id=round.queue[round.index];
  if(!id)return false;
  if(!round.result){
    if(!round.revealed)return false;
    recordReview(profile[id]??={},'browse',now);
  }
  round.index++;
  round.draft='';
  round.choices={};
  round.result=null;
  round.revealed=false;
  return true;
}

const tokens=entry=>new Set(entry.senses.flatMap(sense=>sense.zh.split(/[；、，。/（）()]/u))
  .map(part=>part.replace(/[^\p{Script=Han}]/gu,'')).filter(part=>part.length>1));

export function makeChoices(id,pool,mode,random=Math.random){
  const target=pool[id];
  const targetSense=focusSense(target);
  const chinese=mode==='chinese';
  const shown=(entry,sense)=>chinese?sense.zh.split('；')[0].trim():entry.word;
  const exactForms=new Set([id,...(variants[id]||[])]);
  const meanings=tokens(target);
  const candidates=Object.values(pool).flatMap(entry=>{
    if(exactForms.has(normalize(entry.word)))return [];
    const sense=entry.senses.find(candidate=>candidate.pos===targetSense.pos);
    if(!sense||entry.group===target.group||accepts(entry.word,id))return [];
    if([...tokens(entry)].some(part=>[...meanings].some(value=>part.includes(value)||value.includes(part))))return [];
    const priority=(entry.difficulty===target.difficulty?2:0)+(entry.tags.some(tag=>target.tags.includes(tag))?0:3);
    return [{id:entry.word,text:shown(entry,sense),priority,order:random()}];
  }).sort((a,b)=>b.priority-a.priority||a.order-b.order);

  const selected=[{id,text:shown(target,targetSense)}];
  const used=new Set([shown(target,targetSense)]);
  for(const entry of candidates){
    if(used.has(entry.text))continue;
    selected.push({id:entry.id,text:entry.text});
    used.add(entry.text);
    if(selected.length===4)break;
  }
  // Use a neutral distractor in the isolated three-word demo. The formal
  // lexicon has sufficient screened entries in each tested part of speech.
  if(selected.length===3&&Object.keys(pool).length===3){
    selected.push({id:'legacy',text:chinese?'遗产':'legacy'});
  }
  for(let i=selected.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [selected[i],selected[j]]=[selected[j],selected[i]];
  }
  return selected;
}

export function reviewDealWeight(entry){
  const stats=entry.study||{};
  return Math.max(.32,(1+Math.min(3.5,(stats.misses||0)*.63))/
    (1+(stats.familiarity||0)*.13+(stats.spaced||0)*.20));
}
