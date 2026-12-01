(function(){
  const stage=document.getElementById('tv-stage');
  const hide=document.getElementById('hideTvPlayer');
  if(!stage||!hide)return;
  const key='brahminsTvPlayerHidden';
  const show=document.createElement('button');
  show.type='button';show.id='showTvPlayer';show.textContent='▶ Show Brahmins TV';
  show.setAttribute('aria-controls','tv-stage');
  show.setAttribute('aria-expanded','false');
  const siteHeader=document.querySelector('body > header');
  if(siteHeader)siteHeader.insertAdjacentElement('afterend',show);
  else stage.parentNode.insertBefore(show,stage);
  let resumeAfterShow=false;
  function sendPlayerCommand(func){
    const frame=stage.querySelector('.tv-screen iframe');
    if(!frame||!frame.contentWindow)return false;
    frame.contentWindow.postMessage(JSON.stringify({event:'command',func,args:[]}), '*');
    return true;
  }
  function setHidden(hidden,remember){
    if(hidden){
      // A hidden player must never continue playing audio/video in the background.
      resumeAfterShow=!stage.classList.contains('tv-player-hidden') &&
        !stage.querySelector('.tv-screen-overlay:not([hidden])');
      sendPlayerCommand('pauseVideo');
      sendPlayerCommand('mute');
    }
    stage.classList.toggle('tv-player-hidden',hidden);
    show.classList.toggle('is-visible',hidden);
    show.setAttribute('aria-expanded',String(!hidden));
    stage.setAttribute('aria-hidden',String(hidden));
    if(remember){try{localStorage.setItem(key,hidden?'1':'0')}catch(e){}}
    if(hidden){window.scrollTo({top:0,behavior:'smooth'});}
    else if(resumeAfterShow){
      // The Show button is a user gesture, so resuming playback is appropriate.
      sendPlayerCommand('playVideo');
      resumeAfterShow=false;
    }
  }
  hide.addEventListener('click',()=>setHidden(true,true));
  show.addEventListener('click',()=>{
    // Stop the separate homepage hero video before revealing the continuous channel.
    document.querySelectorAll('video.hero-video').forEach(video=>{
      try{video.pause();video.currentTime=0;}catch(e){}
    });
    setHidden(false,true);
    stage.scrollIntoView({behavior:'smooth',block:'start'});
  });
  let initiallyHidden=false;
  try{initiallyHidden=localStorage.getItem(key)==='1'}catch(e){}
  setHidden(initiallyHidden,false);
})();