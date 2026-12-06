import {categoryName,lessons} from './onboarding.mjs';
import {groups,words} from './words.mjs';
import {deal,peek,movable,draw,flip,move,canDraw,hint,isWon,isStuck} from './game.mjs';
import {readProgress,writeProgress} from './storage.mjs';
import {createReview} from './review-ui.mjs';
import {definitionsHTML,ipaHTML,playPronunciation} from './study-ui.mjs';

const tutorialAudio=new Set(Object.values(lessons).flatMap(lesson=>Object.keys(lesson)));
const screen=document.querySelector('#screen');
const dialog=document.querySelector('#dialog');
const toast=document.querySelector('#toast');
const progress=readProgress();
const copy=value=>structuredClone(value);
let tab='game', wordTab='saved';
let selected=null, lastTap=null, pendingTap=null, animation=null, highlighted=[], hintSource=null, hintDestination=null;
let gesture=null, toastTimer, hintTimer, audioContext, storageAvailable=true;
let suppressClickUntil=0;
const blockedClick=()=>performance.now()<suppressClickUntil;

function notify(message){
  toast.textContent=message;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>toast.classList.remove('visible'),2250);
}

function persist(){storageAvailable=writeProgress(progress);}

function fresh(level){
  progress.board=deal({level,vocab:progress.settings.vocab,paper:progress.settings.paper,profile:progress.profile});
  progress.initial=copy(progress.board);
  progress.undo=[];
  for(const card of [...progress.board.columns.flat(),...progress.board.stock]){
    if(card.type==='word')record(card.id).lastSeen=level;
  }
  persist();
}

function record(id){
  return progress.profile[id]??={saved:false,lookups:0,errors:0,reviewed:0};
}

if(!progress.encounterTracking){
  for(const entry of Object.values(progress.profile)){
    if(entry.lastSeen!==undefined)entry.seenLegacy=true;
  }
  progress.encounterTracking=true;
}
if(!progress.board)fresh(1);
else persist();

const reviewState=progress.review??={
  source:Object.values(progress.profile).some(entry=>entry.saved)?'saved':'seen',
};
const review=createReview({
  dialog:document.querySelector('#practice-dialog'),pool:words,profile:progress.profile,state:reviewState,
  persist,onFavorite:render,
  restoreFocus:()=>{
    render();
    screen.querySelector('[data-action="start-review"]')?.focus({preventScroll:true});
  },
});

const position=source=>source.kind==='waste'?'waste':source.kind+'-'+source.index;
const same=(a,b)=>a?.kind===b?.kind && a?.index===b?.index;
const marked=pos=>{
  if(!highlighted.includes(pos))return '';
  if(pos===hintSource)return 'hint-target hint-source';
  if(pos===hintDestination)return 'hint-target hint-drop';
  return 'hint-target';
};
const motion=(pos)=>animation?.flipped===pos?'flip':animation?.position===pos?animation.kind:'';

function cardHTML(card,source,offset=0,layer=false){
  const pos=position(source);
  const id=card.type==='category'?card.group:card.id;
  const name=card.type==='category'?categoryName(id):id;
  const attrs='data-source="'+source.kind+'" data-index="'+(source.index??'')+'" data-card="'+card.id+'"';
  const style='style="--offset:'+offset+'px"';
  if(card.up===false){
    return '<button class="card back '+marked(pos)+'" '+attrs+' '+style+
      ' aria-label="翻开第 '+(source.index+1)+' 列顶牌"><span aria-hidden="true">◇</span></button>';
  }
  const category=card.type==='category';
  const saved=!category&&Boolean(progress.profile[id]?.saved);
  const classes=['card',category?'category':'',id.length>9?'long':'',layer?'under-card':'',
    same(selected,source)?'select-card':'',marked(pos),motion(pos)].join(' ');
  const count=progress.board.target[card.group];
  return '<button type="button" class="'+classes+'" '+attrs+' '+style+' lang="en" aria-label="'+name+
    (category?', category, 0 / '+count:'')+'">'+(category?'<small class="category-type" aria-hidden="true">类别</small>':'')+
    '<span>'+name+'</span><small class="foot" aria-hidden="true">'+(category?'0 / '+count:saved?'★':'')+'</small></button>';
}

const runSpacing=count=>count>=5?24:29;

function gameHTML(){
  const board=progress.board;
  const total=Object.keys(board.target).length;
  const placed=board.done.reduce((sum,group)=>sum+board.target[group],0)+
    board.slots.reduce((sum,slot)=>sum+(slot?.words.length||0),0);
  const wordCount=Object.values(board.target).reduce((sum,count)=>sum+count,0);
  const won=isWon(board);
  const slots=board.slots.map((slot,i)=>{
    const pos='slot-'+i;
    const data='data-dest="slot" data-index="'+i+'"';
    if(!slot)return '<button class="slot '+marked(pos)+' '+motion(pos)+'" '+data+' aria-label="空归类槽 '+(i+1)+
      '"><span class="empty-label"><b aria-hidden="true">+</b>类别槽</span></button>';
    return '<button class="slot active '+marked(pos)+' '+motion(pos)+'" '+data+' data-category="'+slot.group+'"><small class="category-type" aria-hidden="true">类别</small><strong lang="en">'+categoryName(slot.group)+
      '</strong><span class="count">'+slot.words.length+' / '+board.target[slot.group]+'</span></button>';
  }).join('');

  const piles=board.columns.map((pile,index)=>{
    const source={kind:'column',index};
    const activeLength=Math.max(1,movable(board,source).length);
    const covered=Math.max(0,pile.length-activeLength);
    const spacing=runSpacing(activeLength);
    const peak=covered*6+Math.max(0,activeLength-1)*spacing;
    const content=pile.map((card,i)=>i<covered
      ?'<span class="back-layer" aria-hidden="true" style="--offset:'+(i*7)+'px"></span>'
      :cardHTML(card,source,covered*6+(i-covered)*spacing,i<pile.length-1)).join('');
    return '<div class="pile '+marked(position(source))+'" style="--offset:'+peak+'px" data-dest="column" data-index="'+index+'">'+
      (pile.length?content:'<button class="well empty" aria-label="空牌列 '+(index+1)+'"><span aria-hidden="true">·</span></button>')+'</div>';
  }).join('');

  const waste=board.waste.length?cardHTML(board.waste.at(-1),{kind:'waste'}):
    '<button class="well" aria-label="空弃牌堆"><span aria-hidden="true">·</span></button>';
  const drawLabel=board.stock.length?'抽牌':board.waste.length?'回收弃牌':'抽牌';
  const chainHelp=[
    '先把绿色类别牌放进空槽。同类单词可以叠成一组，再一起归类',
    '长按一张牌试试查词。抽牌能补充牌面，抽完后可回收弃牌',
    '双击收藏想复习的词。归完一类就能腾出槽位',
  ][board.level-1]||'先腾出挡住类别牌的那一列，或集中完成一个已开启的类别';
  return '<section aria-label="牌局"><div class="heading"><h2>第 '+board.level+' 关</h2><p>'+placed+' / '+wordCount+' 词</p></div>'+
    '<div class="meter" role="progressbar" aria-label="本关已归类单词" aria-valuemin="0" aria-valuemax="'+wordCount+
    '" aria-valuenow="'+placed+'"><span style="width:'+(placed/wordCount*100)+'%"></span></div>'+
    (won?'<div class="win"><h3>牌桌已清空</h3><p>完成 '+total+' 类 · '+wordCount+' 个单词</p><button class="primary" data-action="next">下一关</button></div>':'')+
    '<div class="table"><div class="boardhead"><h3>归类区</h3><span>'+board.done.length+' / '+total+' 类完成</span></div>'+
    '<div class="slots" style="--slots:'+board.slots.length+'">'+slots+'</div>'+
    '<div class="boardhead"><h3>牌列</h3></div><div class="tableau" style="--columns:'+board.columns.length+'">'+piles+'</div>'+
    '<div class="supply"><div><button class="card back '+marked('stock')+' '+motion('stock')+
    '" data-action="draw" aria-label="'+drawLabel+'" '+(!canDraw(board)?'disabled':'')+'><span aria-hidden="true">'+
    (board.stock.length?'◇':board.waste.length?'↻':'◇')+'</span><small class="pile-count" aria-hidden="true">'+board.stock.length+
    '</small></button><p class="supply-label">'+drawLabel+'</p></div><div><div class="well '+marked('waste')+'" data-dest="waste">'+waste+
    '</div><button class="supply-label waste-label" data-dest="waste" aria-label="移到弃牌堆">弃牌 · '+board.waste.length+'</button></div>'+
    '<p class="supply-note">'+chainHelp+'</p></div></div>'+
    '<div class="actions"><button data-action="undo" '+(!progress.undo.length?'disabled':'')+
    '><b aria-hidden="true">↶</b>撤销</button><button data-action="hint" '+(won?'disabled':'')+
    '><b aria-hidden="true">◇</b>提示</button><button data-action="restart"><b aria-hidden="true">↻</b>重开</button></div>'+
    '<div class="table-review"><button class="soft" data-tab="words">词库</button><span>长按查词 · 双击收藏</span></div></section>';
}

function starHTML(id){
  const saved=Boolean(progress.profile[id]?.saved);
  return '<button class="soft star" data-action="save" data-id="'+id+'" aria-label="'+
    (saved?'取消收藏':'收藏')+' '+id+'" aria-pressed="'+saved+'">'+(saved?'★':'☆')+'</button>';
}

function wordsHTML(){
  const ids=Object.keys(progress.profile).filter(id=>words[id]&&(wordTab==='saved'?progress.profile[id].saved:progress.profile[id].lookups));
  const sortKey=wordTab==='saved'?'savedAt':'queriedAt';
  ids.sort((a,b)=>(progress.profile[b][sortKey]||0)-(progress.profile[a][sortKey]||0));
  const content=ids.map(id=>'<div class="wordrow"><div><strong lang="en">'+id+'</strong>'+ipaHTML(words[id])+definitionsHTML(words[id])+
    (wordTab==='history'?'<span class="secondary">查过 '+progress.profile[id].lookups+' 次</span>':'')+
    '</div><div class="wordrow-actions"><button class="soft" data-action="speak" data-id="'+id+'" aria-label="播放 '+id+
    ' 的发音">♫</button>'+starHTML(id)+'</div></div>').join('')||
    '<p class="secondary">'+(wordTab==='saved'?'还没有收藏。试玩时双击单词牌即可收藏。':'还没有查询记录。试玩时长按单词牌可查词。')+'</p>';

  return '<section class="panel"><div class="library-title"><h2>词库</h2><button class="primary" data-action="start-review">'+
    '开始复习'+'</button></div><div class="subtabs library-tabs">'+
    [['saved','收藏'],['history','查询历史']].map(([id,label])=>'<button data-wordtab="'+id+
      '" aria-pressed="'+(wordTab===id)+'">'+label+'</button>').join('')+'</div>'+content+'</section>';
}

function settingsHTML(){
  const options=(key,items)=>items.map(([id,text])=>'<option value="'+id+'" '+(String(progress.settings[key])===id?'selected':'')+'>'+text+'</option>').join('');
  return '<section class="panel"><h2>设置</h2><div class="setting"><div><label for="vocab">词汇难度</label><small>第 6 关起生效，混合约七成为常用词</small></div>'+
    '<select id="vocab">'+options('vocab',[['basic','基础'],['mixed','混合'],['advanced','进阶']])+'</select></div>'+
    '<div class="setting"><div><label for="paper">纸牌难度</label><small>改变类别、槽位和叠牌数量</small></div><select id="paper">'+
    options('paper',[['relaxed','轻松'],['classic','经典'],['tricky','挑战']])+'</select></div>'+
    '<div class="setting"><div><label for="sound">游戏音效</label><small>词汇发音可单独播放</small></div><select id="sound">'+
    options('sound',[['true','开启'],['false','关闭']])+'</select></div>'+
    '<p class="secondary">'+(storageAvailable?'牌局和词库保存在当前浏览器。':'当前浏览器限制了本地存储，刷新可能丢失记录。')+'</p></section>';
}

let nextLevelTimer;
function render(){
  clearTimeout(nextLevelTimer);
  if(isWon(progress.board)){
    const completed=progress.board;
    const advance=()=>{if(progress.board!==completed||!isWon(completed))return; if(document.querySelector("dialog[open]")){nextLevelTimer=setTimeout(advance,1200);return;} fresh(completed.level+1);resetSelection();render();notify("新一关开始了");};
    nextLevelTimer=setTimeout(advance,2400);
  }
  if(tab==='game'){
    let seen=false;
    for(const id of visibleWordIds()){
      const entry=record(id);
      if(entry.seenAt)continue;
      entry.seenAt=Date.now();
      seen=true;
    }
    if(seen)persist();
  }
  screen.innerHTML=tab==='game'?gameHTML():tab==='words'?wordsHTML():settingsHTML();
  document.querySelectorAll('[data-tab]').forEach(button=>{
    if(button.dataset.tab===tab)button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  });
  animation=null;
}

function resetSelection(){
  selected=null;
  cancelTap();
}

function cancelTap(){
  clearTimeout(pendingTap?.timer);
  pendingTap=null;
  lastTap=null;
}

function clearHint(){
  highlighted=[];
  hintSource=null;
  hintDestination=null;
  clearTimeout(hintTimer);
  document.querySelectorAll('.hint-target').forEach(el=>el.classList.remove('hint-target','hint-source','hint-drop'));
}

function playEffect(type){
  if(!progress.settings.sound)return;
  try {
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return;
    audioContext??=new Audio();
    if(audioContext.state==='suspended')audioContext.resume().catch(()=>{});
    const now=audioContext.currentTime;
    const tones=type==='clear'?[523,659,784]:type==='wrong'?[185]:[370];
    tones.forEach((frequency,i)=>{
      const oscillator=audioContext.createOscillator();
      const volume=audioContext.createGain();
      const start=now+i*.065;
      oscillator.frequency.value=frequency;
      oscillator.type='sine';
      volume.gain.setValueAtTime(.0001,start);
      volume.gain.exponentialRampToValueAtTime(.075,start+.012);
      volume.gain.exponentialRampToValueAtTime(.0001,start+.105);
      oscillator.connect(volume).connect(audioContext.destination);
      oscillator.start(start);
      oscillator.stop(start+.11);
    });
  } catch {}
}

function speechFeedback(message){
  const status=dialog.open&&dialog.querySelector('.speech-status');
  if(status)status.textContent=message;
  else notify(message);
}

function remember(id){
  const entry=record(id);
  entry.saved=!entry.saved;
  entry.savedAt=Date.now();
  persist();
  if(tab==='game'){
    screen.querySelectorAll('[data-card="'+id+'"] .foot').forEach(foot=>foot.textContent=entry.saved?'★':'');
  }else render();
  const button=dialog.open&&dialog.querySelector('.star');
  if(button?.dataset.id===id){
    button.textContent=entry.saved?'★':'☆';
    button.setAttribute('aria-pressed',entry.saved);
    button.setAttribute('aria-label',(entry.saved?'取消收藏':'收藏')+' '+id);
  }else notify(entry.saved?'已收藏 '+id:'已取消收藏 '+id);
}

function openDialog(content,sheet=false){
  dialog.classList.toggle('dictionary',sheet);
  dialog.innerHTML=content;
  if(!dialog.open)dialog.showModal();
}

function visibleWordIds(){
  const board=progress.board;
  const visible=board.columns.flatMap((_,index)=>movable(board,{kind:'column',index}));
  const waste=peek(board,{kind:'waste'});
  if(waste)visible.push(waste);
  return visible.filter(card=>card.type==='word').map(card=>card.id);
}

function inspect(card){
  cancelTap();
  const category=card.type==='category';
  const id=category?card.group:card.id;
  const entry=words[id];
  if(entry){
    const stats=record(id);
    stats.lookups++;
    stats.queriedAt=Date.now();
    persist();
  }
  const choices=category?[]:visibleWordIds();
  const switcher=choices.length>1?'<div class="word-switch" aria-label="切换可见单词">'+choices.map(word=>
    '<button class="soft" lang="en" data-action="inspect" data-id="'+word+'" aria-current="'+(id===word?'true':'false')+'">'+
    word+'</button>').join('')+'</div>':'';

  openDialog('<div class="sheet-heading"><div><h2 class="english" id="dialog-title" lang="en">'+(category?categoryName(id):id)+'</h2>'+
    (entry?ipaHTML(entry):'')+'</div><button class="icon" data-action="close" aria-label="关闭词典">×</button></div>'+
    (entry?definitionsHTML(entry):'<p>'+groups[id]+' · 把属于这个类别的单词归到一起。</p>')+
    '<div class="dictionary-actions"><button class="primary" data-action="speak" data-id="'+id+'">播放发音</button>'+
    (entry?starHTML(id):'')+'</div><p class="speech-status" role="status"></p>'+switcher,true);
  if(switcher){
    const rail=dialog.querySelector('.word-switch');
    const current=rail.querySelector('[aria-current="true"]');
    rail.scrollLeft=current.offsetLeft-rail.firstElementChild.offsetLeft-rail.clientWidth/3;
  }
}

function commit(before,effect){
  progress.undo.push(before);
  if(progress.undo.length>180)progress.undo.shift();
  resetSelection();
  clearHint();
  persist();
  playEffect(effect);
  render();
}

function applyMove(source,destination){
  const before=copy(progress.board);
  const result=move(progress.board,source,destination);
  if(result.ok){
    animation={position:result.position,kind:result.complete?'cleared':'enter',flipped:result.flipped};
    commit(before,result.complete?'clear':'move');
    if(result.complete)notify('已完成 '+result.group+'，归类槽已释放');
    if(isWon(progress.board))screen.querySelector('.win')?.scrollIntoView({block:'nearest',behavior:'smooth'});
    return;
  }
  if(result.errors){
    result.errors.forEach(id=>record(id).errors++);
    persist();
    playEffect('wrong');
  }
  if(result.message){
    notify(result.message);
    const selector='[data-dest="'+destination.kind+'"]'+(destination.index===undefined?'':'[data-index="'+destination.index+'"]');
    const target=screen.querySelector(selector);
    if(target){
      target.classList.remove('invalid');
      void target.offsetWidth;
      target.classList.add('invalid');
    }
  }
}

function cardAtElement(element,source){
  return movable(progress.board,source).find(card=>card.id===element?.dataset.card)||peek(progress.board,source);
}

function select(source){
  selected=same(selected,source)?null:source;
  screen.querySelectorAll('.select-card').forEach(el=>el.classList.remove('select-card'));
  if(selected)sourceElements(selected).forEach(el=>el.classList.add('select-card'));
}

function sourceElements(source){
  const selector='[data-source="'+source.kind+'"]'+(source.index===undefined?'':'[data-index="'+source.index+'"]');
  return [...screen.querySelectorAll(selector)];
}

function activateCard(element,source,keyboard){
  const card=cardAtElement(element,source);
  if(!card)return;
  const now=performance.now();
  if(!keyboard&&card.type==='word'&&lastTap?.id===card.id&&now-lastTap.time<360){
    cancelTap();
    remember(card.id);
    return;
  }
  cancelTap();
  if(card.up===false){
    if(selected&&!same(selected,source))return applyMove(selected,source);
    const before=copy(progress.board);
    flip(progress.board,source.index);
    animation={position:position(source),kind:'flip'};
    commit(before,'move');
    return;
  }

  if(card.type==='word'&&!keyboard)lastTap={id:card.id,time:now};
  if(selected&&source.kind==='column'&&!same(selected,source)){
    if(keyboard||card.type==='category')return applyMove(selected,source);
    // Delay a tap that would change the board until a second tap can claim it as a favorite gesture.
    const first=selected;
    pendingTap={id:card.id,timer:setTimeout(()=>{
      cancelTap();
      if(same(selected,first))applyMove(first,source);
    },360)};
    return;
  }
  select(source);
}

function showHint(){
  clearHint();
  const suggestion=hint(progress.board);
  if(!suggestion){
    if(isStuck(progress.board))notify('当前牌局没有可推进的操作，可以撤销或重开');
    return;
  }
  hintSource=suggestion.kind==='draw'?'stock':position(suggestion.source);
  hintDestination=suggestion.destination?position(suggestion.destination):null;
  highlighted=[hintSource,hintDestination];
  notify(suggestion.message);
  render();
  hintTimer=setTimeout(clearHint,3500);
}

function eventPosition(el,attribute){
  if(!el)return null;
  const kind=el.dataset[attribute];
  return kind==='waste'?{kind}:{kind,index:Number(el.dataset.index)};
}

function doAction(button){
  if(!dialog.open)cancelTap();
  const action=button.dataset.action;
  const id=button.dataset.id;
  switch(action){
    case 'draw': {
      if(!canDraw(progress.board))break;
      const before=copy(progress.board);
      const recycling=!progress.board.stock.length;
      draw(progress.board);
      animation={position:recycling?'stock':'waste',kind:'flip'};
      commit(before,'move');
      break;
    }
    case 'undo': {
      if(!progress.undo.length)break;
      progress.board=progress.undo.pop();
      resetSelection();
      clearHint();
      persist();
      render();
      notify('已撤销上一步');
      break;
    }
    case 'hint':showHint();break;
    case 'restart': {
      const update=lessons[progress.board.level]&&!progress.board.lesson;
      openDialog('<h2 id="dialog-title">重新开始本关？</h2><p>恢复这局的初始牌序，保留查词与收藏记录。</p><div class="dialog-actions">'+
        '<button class="soft" data-action="close">取消</button><button class="primary" data-action="confirm-restart">重新开始</button>'+
        (update?'<button class="soft" data-action="lesson-restart">换成新版教学牌局</button>':'')+'</div>');
      break;
    }
    case 'lesson-restart':
      dialog.close();
      fresh(progress.board.level);
      resetSelection();
      clearHint();
      render();
      break;
    case 'confirm-restart':
      dialog.close();
      progress.board=copy(progress.initial);
      progress.undo=[];
      resetSelection();
      clearHint();
      persist();
      render();
      notify('已恢复本关的初始牌序');
      break;
    case 'next':
      if(!isWon(progress.board))break;
      fresh(progress.board.level+1);
      resetSelection();
      clearHint();
      render();
      toast.classList.remove('visible');
      window.scrollTo(0,0);
      break;
    case 'help':
      openDialog('<h2 id="dialog-title">怎么玩</h2><p>同类单词可先在牌列叠成一组。抓住组内任意一张即可整组移动。把绿色类别牌放进空槽后，就能收下对应的单词或整组牌。</p><p>移走顶牌会自动翻开下面的牌。挡路的牌可移至空牌列或弃牌堆。抽牌堆用完后可以回收弃牌。</p><p>也可以点选牌再点目标。长按查词，双击收藏。键盘操作时可用 I 查词。</p><div class="dialog-actions"><button class="primary" data-action="close">开始玩</button></div>');
      break;
    case 'close':dialog.close();break;
    case 'speak':playPronunciation(categoryName(id),speechFeedback,Object.hasOwn(words,id)||tutorialAudio.has(id));break;
    case 'save':remember(id);break;
    case 'inspect':inspect({type:'word',id,group:words[id].group});break;
    case 'start-review':review.open();break;
  }
}

document.addEventListener('click',event=>{
  if(event.detail>0&&blockedClick())return;
  const target=event.target;
  const nav=target.closest('[data-tab]');
  const wordButton=target.closest('[data-wordtab]');
  const action=target.closest('[data-action]');
  if(nav){
    tab=nav.dataset.tab;
    if(tab==='words')wordTab='saved';
    resetSelection();
    clearHint();
    render();
    window.scrollTo(0,0);
  }else if(wordButton){
    wordTab=wordButton.dataset.wordtab;
    render();
  }else if(action){
    doAction(action);
  }else if(tab==='game'&&!dialog.open){
    const source=target.closest('[data-source]');
    const dest=target.closest('[data-dest]');
    if(selected&&dest&&!source){
      cancelTap();
      applyMove(selected,eventPosition(dest,'dest'));
    }else if(source){
      activateCard(source,eventPosition(source,'source'),event.detail===0);
    }
  }
});

screen.addEventListener('change',event=>{
  if(tab!=='settings'||!Object.hasOwn(progress.settings,event.target.id))return;
  const {id,value}=event.target;
  progress.settings[id]=id==='sound'?value==='true':value;
  persist();
  if(id!=='sound')notify('已保存，下一关生效');
});

document.addEventListener('keydown',event=>{
  if(event.key.toLowerCase()!=='i'||document.querySelector('dialog[open]'))return;
  const source=event.target.closest?.('[data-source]');
  const card=cardAtElement(source,eventPosition(source,'source')||selected);
  if(card&&card.up!==false)inspect(card);
});

dialog.addEventListener('click',event=>{
  if(event.target!==dialog)return;
  const box=dialog.getBoundingClientRect();
  if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)dialog.close();
});

function dropTarget(x,y){
  return document.elementFromPoint(x,y)?.closest('[data-dest]')||null;
}

document.addEventListener('pointerdown',()=>{if(!gesture)suppressClickUntil=0;});

screen.addEventListener('pointerdown',event=>{
  const element=event.target.closest('[data-source], [data-category]');
  if(!element||!event.isPrimary||event.button!==0||gesture)return;
  const category=element.dataset.category;
  const source=category?null:eventPosition(element,'source');
  const card=category?{type:'category',group:category}:cardAtElement(element,source);
  if(!card||card.up===false)return;
  if(pendingTap&&pendingTap.id===card.id)clearTimeout(pendingTap.timer);
  const current={id:event.pointerId,source,x:event.clientX,y:event.clientY,ghost:null,target:null};
  current.timer=setTimeout(()=>{
    if(gesture!==current)return;
    current.held=true;
    suppressClickUntil=performance.now()+450;
    inspect(card);
  },470);
  gesture=current;
});

window.addEventListener('pointermove',event=>{
  if(!gesture||gesture.id!==event.pointerId||gesture.held)return;
  const g=gesture;
  if(!g.ghost&&Math.hypot(event.clientX-g.x,event.clientY-g.y)<8)return;
  clearTimeout(g.timer);
  if(!g.source)return;
  if(!g.ghost){
    cancelTap();
    g.elements=sourceElements(g.source);
    const bounds=g.elements[0].getBoundingClientRect();
    g.ghost=document.createElement('div');
    g.ghost.className='ghost';
    g.ghost.setAttribute('aria-hidden','true');
    g.ghost.style.width=bounds.width+'px';
    g.elements.forEach((element,index)=>{
      const card=element.cloneNode(true);
      card.classList.remove('enter','flip','hint-target','hint-source','hint-drop','select-card');
      card.tabIndex=-1;
      card.style.setProperty('--offset',(index*runSpacing(g.elements.length))+'px');
      g.ghost.append(card);
      element.classList.add('dragging-source');
    });
    g.dx=g.x-bounds.left;
    g.dy=g.y-bounds.top;
    document.body.append(g.ghost);
  }

  g.ghost.style.left=(event.clientX-g.dx)+'px';
  g.ghost.style.top=(event.clientY-g.dy)+'px';
  g.pointer={x:event.clientX,y:event.clientY};
  highlightDrop(g);
  if(!g.scrollFrame)g.scrollFrame=requestAnimationFrame(()=>scrollDuringDrag(g));
});

function highlightDrop(g){
  const target=dropTarget(g.pointer.x,g.pointer.y);
  if(target===g.target)return;
  g.target?.classList.remove('drag-over');
  target?.classList.add('drag-over');
  g.target=target;
}

function scrollDuringDrag(g){
  g.scrollFrame=0;
  if(gesture!==g)return;
  const bottom=window.innerHeight-75;
  const y=g.pointer.y;
  const delta=y<65?-8:y>bottom?8:0;
  if(!delta)return;
  const before=window.scrollY;
  window.scrollBy(0,delta);
  if(window.scrollY===before)return;
  highlightDrop(g);
  g.scrollFrame=requestAnimationFrame(()=>scrollDuringDrag(g));
}

function endGesture(event,canceled){
  if(!gesture||gesture.id!==event.pointerId)return;
  const g=gesture;
  gesture=null;
  clearTimeout(g.timer);
  if(g.held||g.ghost)suppressClickUntil=performance.now()+100;
  if(canceled)cancelTap();
  if(!g.ghost)return;
  cancelAnimationFrame(g.scrollFrame);
  g.ghost.remove();
  g.elements.forEach(element=>element.classList.remove('dragging-source'));
  g.target?.classList.remove('drag-over');
  const target=eventPosition(dropTarget(event.clientX,event.clientY),'dest');
  if(!canceled&&target)applyMove(g.source,target);
}

window.addEventListener('pointerup',event=>endGesture(event,false));
window.addEventListener('pointercancel',event=>endGesture(event,true));
screen.addEventListener('contextmenu',event=>{
  if(event.target.closest('[data-source], [data-category]'))event.preventDefault();
});

render();


