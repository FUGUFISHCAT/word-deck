import {modes,sources,focusSense,reviewIds,newRound,makeChoices,answerRound,advanceRound} from './review-core.mjs';
import {definitionsHTML,ipaHTML,playPronunciation} from './study-ui.mjs';

const labels={
  saved:'先收藏几个单词，再回来复习。',
  queried:'长按游戏里的单词查词后，它会出现在这里。',
  seen:'翻开或抽到的单词会出现在这里。',
  weak:'游戏归类或复习中答错的词，以及到期的词会出现在这里。',
};
const button=(action,label,kind='soft',attributes='')=>'<button type="button" class="'+kind+
  '" data-review-action="'+action+'" '+attributes+'>'+label+'</button>';
const activeButton=(action,label,id,active)=>button(action,label,'soft',
  'data-value="'+id+'" aria-pressed="'+active+'"');
const answerButton=(option,chinese)=>button('answer',option.text,'review-option',
  'data-value="'+option.id+'"'+(chinese?'':' lang="en"'));

export function createReview({dialog,pool,profile,state,persist,onFavorite,restoreFocus, demo=false}){
  state.source??=demo?'seen':'saved';
  state.mode??='chinese';
  state.sessions??={};
  const options=()=>reviewIds(pool,profile,state.source);
  const current=()=>state.sessions[state.source];
  const start=(force=false)=>{
    const ids=options();
    if(force||!current()||(!current().queue.length&&ids.length))state.sessions[state.source]=newRound(ids);
    return current();
  };

  function render(){
    const round=start();
    const id=round.queue[round.index];
    const entry=pool[id];
    const mode=state.mode;
    const quick=mode==='quick';
    const complete=round.queue.length>0&&!entry;
    const answered=Boolean(round.result);
    const success=answered&&['spellCorrect','choiceCorrect'].includes(round.result.outcome);
    const shown=answered||round.revealed;
    const englishPrompt=quick||mode==='chinese';
    if(entry&&!shown&&['english','chinese'].includes(mode)&&!round.choices[mode]){
      round.choices[mode]=makeChoices(id,pool,mode);
    }

    let content;
    if(!entry){
      content=complete
        ?'<div class="practice-empty"><h3>本轮复习完成</h3><p>'+
          (round.missed.length?'还有 '+round.missed.length+' 个词可以再练一次。':'本轮已练习 '+round.count+' 个单词。')+
          '</p><div class="practice-actions">'+(round.missed.length?button('retry','复习错词','primary'):'')+
          button('restart','再来一轮',round.missed.length?'soft':'primary')+'</div></div>'
        :'<div class="practice-empty"><h3>这里还没有可复习的词</h3><p>'+labels[state.source]+'</p></div>';
    }else{
      const sense=focusSense(entry);
      const prompt=englishPrompt||shown
        ?'<h3 lang="en">'+entry.word+'</h3>'+(shown||!quick?ipaHTML(entry):'')
        :'<h3>'+sense.zh+'</h3><span class="ipa" lang="en">'+sense.pos+'</span>';
      const speak=englishPrompt||shown?button('speak','播放发音','soft sound-button'):'';
      const isSaved=Boolean(profile[id]?.saved);
      const star=button('favorite',isSaved?'★':'☆','soft star',
        'aria-label="'+(isSaved?'取消收藏':'收藏单词')+'" aria-pressed="'+isSaved+'"');
      let question='';
      if(shown){
        question=(answered?'<p class="practice-feedback '+(success?'correct':'incorrect')+'" role="status">'+
          (success?'答对了':round.result.outcome==='unknown'?'先看看这个词':'答错了，记一下正确答案')+'</p>':'')+
          (round.result?.mode==='spelling'&&round.result.outcome==='wrong'?'<p class="typed-answer"></p>':'')+
          definitionsHTML(entry)+button('next',!answered?'下一词':'继续','primary practice-next');
      }else if(quick){
        question='<p class="practice-instruction">先在心里想一想中文意思。</p>'+button('reveal','显示释义','primary practice-next');
      }else if(mode==='spelling'){
        question='<form class="practice-spelling"><label for="review-spelling">写出英文</label>'+
          '<input id="review-spelling" inputmode="text" lang="en" autocomplete="off" autocorrect="off" '+
          'autocapitalize="none" spellcheck="false" enterkeyhint="done" maxlength="120" required>'+
          '<button class="primary practice-next" type="submit">提交答案</button></form>';
      }else{
        question='<p class="practice-instruction">'+(englishPrompt?'选择这个词在游戏中的中文词义。':'选出与这条释义匹配的英文。')+
          '</p><div class="practice-options">'+round.choices[mode].map(option=>answerButton(option,englishPrompt)).join('')+'</div>';
      }
      content='<section class="practice-card"><div class="practice-word"><div>'+prompt+'</div>'+
        '<div class="practice-card-actions">'+star+'</div></div>'+(speak?'<div class="practice-speech">'+speak+
        '<p class="practice-speech-status" role="status"></p></div>':'')+question+
        (!shown?button('unknown','不认识','review-unknown'):'')+'</section>';
    }

    const total=round.queue.length;
    const displayIndex=Math.min(total,round.index+1);
    dialog.innerHTML='<div class="practice-header"><div class="practice-title"><h2 id="practice-title" tabindex="-1">单词复习</h2>'+
      button('close','×','icon','aria-label="关闭复习"')+'</div><div class="practice-progress"><div class="meter" role="progressbar" '+
      'aria-label="复习进度" aria-valuemin="0" aria-valuemax="'+Math.max(1,total)+'" aria-valuenow="'+Math.min(round.index,total)+
      '"><span style="width:'+(total?round.index/total*100:0)+'%"></span></div><span>'+displayIndex+' / '+total+
      '</span></div><div class="practice-modes" aria-label="复习方式">'+Object.entries(modes).map(([key,text])=>
        activeButton('mode',text,key,mode===key)).join('')+'</div>'+
      (demo?'':'<label class="practice-source">词汇来源 <select aria-label="词汇来源">'+Object.entries(sources).map(([key,text])=>
        '<option value="'+key+'" '+(state.source===key?'selected':'')+'>'+text+'</option>').join('')+'</select></label>')+
      '</div><div class="practice-body">'+content+'</div>';

    const input=dialog.querySelector('input');
    if(input)input.value=round.draft;
    const typed=dialog.querySelector('.typed-answer');
    if(typed)typed.textContent='你的拼写：'+round.result.answer;
    persist();
  }

  function open(){
    render();
    if(!dialog.open){
      dialog.showModal();
      dialog.querySelector('#practice-title').focus({preventScroll:true});
    }
  }

  function makeAnswer(answer){
    if(!answerRound(current(),profile,state.mode,answer,Date.now()))return;
    render();
    dialog.querySelector('.practice-next')?.focus({preventScroll:true});
  }

  dialog.addEventListener('click',event=>{
    const control=event.target.closest('[data-review-action]');
    if(!control){
      if(event.target===dialog){
        const box=dialog.getBoundingClientRect();
        if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)dialog.close();
      }
      return;
    }
    const round=current();
    const id=round.queue[round.index];
    const {reviewAction:action,value}=control.dataset;
    switch(action){
      case 'close':dialog.close();return;
      case 'mode':
        if(!Object.hasOwn(modes,value)||state.mode===value)return;
        state.mode=value;
        break;
      case 'reveal':round.revealed=true;break;
      case 'next':
        if(advanceRound(round,profile,Date.now()))break;
        return;
      case 'answer':makeAnswer(value);return;
      case 'unknown':makeAnswer(null);return;
      case 'favorite': {
        const entry=profile[id]??={};
        entry.saved=!entry.saved;
        entry.savedAt=Date.now();
        persist();
        onFavorite(id);
        control.textContent=entry.saved?'★':'☆';
        control.setAttribute('aria-pressed',entry.saved);
        control.setAttribute('aria-label',entry.saved?'取消收藏':'收藏单词');
        return;
      }
      case 'speak':
        playPronunciation(id,message=>{
          const status=dialog.querySelector('.practice-speech-status');
          if(status&&current().queue[current().index]===id)status.textContent=message;
        });
        return;
      case 'restart':start(true);break;
      case 'retry':state.sessions[state.source]=newRound(round.missed);break;
      default:return;
    }
    render();
    if(action==='mode')dialog.querySelector('[data-review-action="mode"][aria-pressed="true"]')?.focus({preventScroll:true});
    else dialog.querySelector('#practice-title').focus({preventScroll:true});
  });

  dialog.addEventListener('change',event=>{
    if(event.target.matches('select')&&Object.hasOwn(sources,event.target.value)){
      state.source=event.target.value;
      render();
      dialog.querySelector('select').focus({preventScroll:true});
    }
  });
  dialog.addEventListener('input',event=>{
    if(event.target.matches('input')){
      current().draft=event.target.value;
      persist();
    }
  });
  dialog.addEventListener('submit',event=>{
    if(!event.target.matches('.practice-spelling'))return;
    event.preventDefault();
    makeAnswer(current().draft);
  });
  dialog.addEventListener('close',restoreFocus);
  return {open,hasProgress:()=>Object.values(state.sessions).some(round=>round.index<round.queue.length)};
}
