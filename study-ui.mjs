export function definitionsHTML(entry){
  return '<dl class="definitions">'+entry.senses.map(({pos,zh})=>'<div><dt lang="en">'+pos+
    '</dt><dd>'+zh+'</dd></div>').join('')+'</dl>';
}

export function ipaHTML(entry){
  return '<span class="ipa" lang="en">/'+entry.ipa+'/</span>';
}

let audio;
let request=0;

export function playPronunciation(word,feedback,hasClip=true){
  const ticket=++request;
  const failure='无法播放，请检查设备的音频设置';
  const useClip=()=>{
    if(ticket!==request)return;
    if(!hasClip){feedback(failure);return;}
    audio??=document.body.appendChild(document.createElement('audio'));
    audio.preload='none';
    audio.src=new URL('./audio/'+encodeURIComponent(word)+'.mp3',import.meta.url);
    audio.play().catch(()=>{if(ticket===request)feedback(failure);});
  };

  audio?.pause();
  feedback('');
  if(!('speechSynthesis' in window)||!window.SpeechSynthesisUtterance){useClip();return;}
  try{
    const american=speechSynthesis.getVoices().filter(voice=>voice.lang.toLowerCase().replace('_','-')==='en-us');
    const voice=american.find(voice=>voice.localService)||american[0];
    speechSynthesis.cancel();
    if(!voice&&hasClip){useClip();return;}
    const utterance=new SpeechSynthesisUtterance(word);
    utterance.lang='en-US';
    if(voice)utterance.voice=voice;
    utterance.rate=.83;
    utterance.onerror=event=>{
      if(!['interrupted','canceled'].includes(event.error))useClip();
    };
    speechSynthesis.speak(utterance);
  }catch{
    useClip();
  }
}
