const key='word-deck.new.v1';

export function readProgress(){
  const defaults={activity:'word-deck',settings:{vocab:'mixed',paper:'relaxed',sound:true},
    profile:{},board:null,initial:null,undo:[]};
  try {
    const value=JSON.parse(localStorage.getItem(key));
    return value?.activity===defaults.activity ? value : defaults;
  } catch {
    return defaults;
  }
}

export function writeProgress(progress){
  try {
    localStorage.setItem(key,JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}

