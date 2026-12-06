function createSpecialMode(influencer, Voice) {
  const elementId=id=>influencer && id.startsWith('vc')?'inf'+id.slice(2):id;
  const $ = id => document.getElementById(elementId(id));
  const modeClass=influencer?'influencer-mode':'vc-mode';
  const piecesTable=influencer?'influencer_pieces':'vada_pieces';
  const musicTable=influencer?'influencer_music':'vada_music';
  const roles = {King:['e8'],Queen:['d8'],Rook:['a8','h8'],Bishop:['c8','f8'],Knight:['b8','g8'],Pawn:Array.from('abcdefgh',f=>f+'7')};
  const names = 'anbu chandra guna jawa-palani macha rajan senthil thambi velu padma'.split(' ');
  const defaults = {e8:'rajan',d8:'chandra',a8:'velu',h8:'velu',...Object.fromEntries(roles.Pawn.map(s=>[s,'macha']))};
  let assignments={}, roster={}, pending='', audio, generation=0;
  const css=document.head.appendChild(document.createElement('style'));
  function initial(rows) {
    const pieces={};
    for(const [slot,name] of Object.entries(influencer?{}:defaults)) pieces[slot]={character_id:name,png:'vada/'+name+'.png'};
    return Object.assign(pieces,rows);
  }
  function positions(history=game.history({verbose:true})) {
    const starting=initial(roster),pos={...starting};
    for(const m of history){
      const actor=pos[m.from]; delete pos[m.from]; delete pos[m.to];
      if(m.promotion){
        const files={q:'d',r:'ah',b:'cf',n:'bg'}[m.promotion];
        const rank=m.color==='b'?'8':'1';
        const replacement=Array.from(files,f=>starting[f+rank]).find(Boolean);
        if(replacement)pos[m.to]=replacement;
      }else if(actor)pos[m.to]=actor;
      if(m.flags.includes('e')) delete pos[m.to[0]+m.from[1]];
      if(/[kq]/.test(m.flags)){
        const rank=m.color==='b'?'8':'1';
        const short=m.flags.includes('k'), from=(short?'h':'a')+rank;
        if(pos[from]) pos[(short?'f':'d')+rank]=pos[from];
        delete pos[from];
      }
    }
    return pos;
  }
  const artCache=new Map();
  const localArt=new Set();
  async function localImage(png){
    const blob=await (await fetch(png)).blob();
    const url=URL.createObjectURL(blob);
    localArt.add(url);
    return url;
  }
  async function readInfluencerRoster(){
    const {data,error}=await sb.from(piecesTable).select('slot,character_id,art_id');
    if(error)throw error;
    const rows=Object.fromEntries(data.map(row=>[row.slot,row]));
    const groups=new Map();
    for(const row of data){
      const key=row.art_id || row.slot;
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(row);
    }
    const jobs=Array.from(groups.keys());
    // Start the three portraits first. The board needs the assignments for
    // move/voice rules immediately, but can paint each PNG as it arrives.
    const portraits=[];
    async function fetchArt(key){
      const members=groups.get(key);
      let url=artCache.get(key);
      if(!url){
        const query=members[0].art_id
          ? sb.from('influencer_piece_art').select('png').eq('id',key)
          : sb.from(piecesTable).select('png').eq('slot',key);
        const result=await query.single();
        if(result.error)throw result.error;
        url=await localImage(result.data.png);
        if(members[0].art_id)artCache.set(key,url);
      }
      for(const row of members)row.png=url;
      if(mode.active && roster===rows)mode.render();
      return url;
    }
    const errors=[];
    async function worker(){
      while(jobs.length){
        const task=fetchArt(jobs.shift());
        if(portraits.length<3)portraits.push(task);
        try{await task;}catch(error){errors.push(error);}
      }
    }
    const artwork=Promise.all(Array.from({length:Math.min(3,jobs.length)},worker)).then(()=>{
      if(errors.length)throw errors[0];
    });
    // Admin previews require the whole set. In-game, failed artwork uses
    // the standard piece and is retried on the next entry.
    artwork.catch(error=>console.warn('Influencer artwork:',error.message));
    const cast=Promise.all(portraits.map(async(task,index)=>{
      try{
        const img=new Image();
        img.src=await task;img.alt='';img.className=['left','right','center'][index];
        await img.decode();
        return img;
      }catch{return null;}
    }));
    return {rows,artwork,cast};
  }
  async function load(){
    if(influencer){
      const {rows,artwork}=await readInfluencerRoster();
      await artwork;
      return rows;
    }
    const result=await window.sb.from(piecesTable).select('*');
    if(result.error) throw result.error;
    return Object.fromEntries(result.data.map(r=>[r.slot,r]));
  }
  const valid=url=>localArt.has(url)||/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(url)||/^vada\/[a-z-]+\.png$/.test(url);
  let loadingVoices=null, pendingDialogue=null;
  const mode={
    dialogueBusy:()=>!!pendingDialogue || Voice.busy(),
    deferForDialogue(callback){
      if(!pendingDialogue)return Voice.defer(callback);
      const ticket=generation;
      pendingDialogue.then(()=>{
        if(ticket===generation && mode.active && !Voice.defer(callback))callback();
      });
      return true;
    },
    speakers:async()=>initial(await load()),
    active:false,
    leave(){loadingVoices=null;pendingDialogue=null;if(influencer){window.InfluencerEffects?.clear();document.body.style.removeProperty('--inf-drag-image');}generation++;music.pause();music.removeAttribute('src');music.load();$('vcIntro')?.remove();this.active=false;document.body.classList.remove(modeClass);css.textContent='';Voice.stop();},
    render(){if(!this.active)return;
      const pos=positions();
      css.textContent=game.board().flat().map((piece,i)=>piece && ({...piece,square:"abcdefgh"[i%8]+(8-Math.floor(i/8))})).filter(Boolean).map(p=>{
        const url=pos[p.square]?.png;
        const src=url&&valid(url)?url:'pieces/'+p.color+p.type+'.png';
        return '.'+modeClass+' #myBoard .square-'+p.square+' img[data-piece]{content:url("'+src+'");object-fit:contain}';
      }).join('\n');
    },
    imageAt(square,history){const src=positions(history)[square]?.png;return src && valid(src)?src:null;},
    sound(m){if(!this.active)return;
      const history=game.history({verbose:true});

      const prior=positions(history.slice(0,-1));
      const actor=prior[m.from]?.character_id,victim=prior[m.flags.includes('e')?m.to[0]+m.from[1]:m.to]?.character_id;
      const fen=game.fen().split(' ');fen[1]=m.color;fen[3]='-';
      const targets=new Set(new Chess(fen.join(' ')).moves({square:m.to,verbose:true}).filter(x=>x.captured).map(x=>x.to));
      const fork=targets.size+(game.in_check()?1:0)>=2;
      const king=Object.entries(positions()).find(([sq])=>game.get(sq)?.type==='k' && game.get(sq).color===(game.in_checkmate()?m.color:game.turn()));
      const context={match:influencer?influencerVoiceFacts(game,history,roster,prior,positions(history)):undefined,positionKey:influencer?history.length+'/'+game.fen():undefined,actor,victim,m,fork,check:game.in_check(),mate:game.in_checkmate(),king:king?.[1].character_id};
      if(!loadingVoices){Voice.move(context,soundEnabled);return;}
      // Keep the first move responsive when signing audio URLs is slow.
      // Resolve its dialogue before allowing the following turn.
      const ticket=generation;
      const dialogue=loadingVoices.then(()=>{
        if(ticket===generation && mode.active && context.positionKey===game.history().length+'/'+game.fen())Voice.move(context,soundEnabled);
      }).finally(()=>{if(pendingDialogue===dialogue)pendingDialogue=null;});
      pendingDialogue=dialogue;

    }
  };
  let prepared=null;
  function prepareEntry(){
    const user=currentUserId;
    if(prepared && prepared.user===user && performance.now()-prepared.time<15000)return prepared;
    const entry={user,time:performance.now(),roster:readInfluencerRoster(),skin:InfluencerBoard.read(),
      voices:Voice.load(),track:readTrack().catch(()=>defaultTrack)};
    prepared=entry;
    // A speculative read may fail while the menu is open. Retry on entry.
    Promise.all([entry.roster,entry.skin,entry.voices]).catch(()=>{if(prepared===entry)prepared=null;});
    return entry;
  }
  if(influencer){
    mode.warmEntry=()=>{
      if(currentUserId && window.InfluencerVisibility?.allowed())prepareEntry();
    };
    document.addEventListener('bchess-admin-open',()=>{prepared=null;});
  }
  document.addEventListener('click',async e=>{
    if(e.target.closest('#soundToggleBtn')&&!soundEnabled)Voice.stop(true);
    if(e.target.closest('#modeBooksBtn,#modePuzzlesBtn,#modeTournamentBtn,#modeHistoryBtn'))mode.leave();
    if(!e.target.closest(influencer?'[data-influencer-enter]':'#vcEnter,[data-vada-enter]'))return;
    if(!currentUserId)return triggerGoogleLogin();
    if(!requireTermsAccepted()||isOnlineMatchActive||quickBot&&!quickBot.over||window.bchessTournamentActive)return;
    if(influencer && (!window.InfluencerVisibility?.allowed() || $('vcIntro')))return;
    if(!influencer)setGameMode('bot');
    let ticket=++generation;
    const intro=document.createElement('div');
    intro.id=elementId('vcIntro');
    intro.textContent=influencer?'Entering into Influencer Mode':'Entering Vada Chennai Mode…';
    document.body.append(intro);
    const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
    const duration=reduced?100:1200;
    const started=performance.now();
    const entrance=new Promise(resolve=>setTimeout(resolve,duration));
    let rows,track,entry;
    try{
      if(influencer){
        const access=window.InfluencerVisibility.refresh();
        entry=prepareEntry();
        prepared=null;
        const allowed=await access;
        if(!allowed || ticket!==generation){
          intro.remove();
          if(ticket===generation)e.target.closest('dialog')?.showModal();
          return;
        }
        entry.roster.then(({cast})=>cast).then(images=>{
          if(!intro.isConnected || ticket!==generation || !window.InfluencerVisibility.allowed() ||
             performance.now()-started>duration-250)return;
          const group=document.createElement('div');group.className='cast';
          group.append(...images.filter(Boolean));
          intro.append(group);
        }).catch(()=>{});
        const [pieces,skin]=await Promise.all([entry.roster,entry.skin,entrance]);
        if(ticket!==generation || !window.InfluencerVisibility.allowed()){
          intro.remove();
          if(ticket===generation)e.target.closest('dialog')?.showModal();
          return;
        }
        setGameMode('bot');
        ticket=++generation;
        loadingVoices=entry.voices;
        entry.voices.finally(()=>{if(ticket===generation)loadingVoices=null;});
        rows=pieces.rows;
        InfluencerBoard.paint($('boardRelativeBox'),skin);
      }else{
        [rows,track]=await Promise.all([load().catch(()=>assignments),readTrack().catch(()=>defaultTrack),Voice.load(),entrance]);
      }
    }catch(error){
      intro.remove();
      if(ticket===generation)alert('Could not load the mode. '+error.message);
      return;
    }
    if(ticket!==generation)return;
    intro.remove();
    roster=rows;mode.active=true;document.body.classList.add(modeClass);startNewBotGame();board.resize();
    if(influencer)track=await entry.track;
    if(ticket!==generation)return;
    if(track.url)music.src=track.url;
    playMusic();
    if(influencer && window.InfluencerVisibility.isAdmin())void window.importInfluencerVoices();
  });
  function options(id,values){$(id).replaceChildren(...values.map(v=>new Option(v,v)));}
  options('vcCharacter',influencer?['custom']:[...names,'custom']);options('vcRole',Object.keys(roles));
  function roleSlots(){return roles[$('vcRole').value].map(s=>$('vcSide').value==='b'?s:s[0]+(s[1]==='7'?'2':'1'));}
  function slots(){const a=roleSlots();options('vcSlot',a.length>1?[...a,'All slots']:a);preview();}
  function draft(){const id=$('vcCharacter').value, png=pending||(!['custom','padma'].includes(id)?'vada/'+id+'.png':'');
    return ($('vcSlot').value==='All slots'?roleSlots():[$('vcSlot').value]).map(slot=>({slot,character_id:id==='custom'&&$('vcCustomName').value.trim()?'custom:'+$('vcCustomName').value.trim().toLowerCase():id,png}));}
  function preview(show=true){const pos=initial(assignments);for(const r of show===false?[]:draft())pos[r.slot]=r;
    const chess=new Chess(),cells=[];for(let rank=1;rank<=8;rank++)for(const f of 'hgfedcba'){const s=f+rank,p=chess.get(s),cell=document.createElement('span');cell.className=(f.charCodeAt(0)+rank)%2?'light':'dark';cell.title=s;if(p){const img=new Image();img.src=pos[s]?.png||'pieces/'+p.color+p.type+'.png';cell.append(img);}cells.push(cell);}$('vcPreview').replaceChildren(...cells);}
  $('vcSide').onchange=$('vcRole').onchange=slots;$('vcCharacter').onchange=()=>{$('vcCustomLabel').hidden=$('vcCharacter').value!=='custom';preview();};$('vcSlot').onchange=preview;slots();
  $('vcAdmin').ontoggle=async()=>{if($('vcAdmin').open)try{assignments=await load();preview(pending.length>0);}catch(e){$('vcStatus').textContent=e.message;}};
  let version=0;
  function clearFile(){version++;pending='';$('vcFile').value='';$('vcSave').disabled=false;}
  function encode(blob){
    return new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=()=>no(Error('Could not read PNG'));reader.readAsDataURL(blob);});
  }
  function preparePiece(data,width,height){
    const count=width*height;
    const visited=new Uint8Array(count),queue=new Int32Array(count);
    let tail=0;
    function light(i){
      const p=i*4,lo=Math.min(data[p],data[p+1],data[p+2]);
      return lo>=198 && Math.max(data[p],data[p+1],data[p+2])-lo<=21;
    }
    function seed(i){
      if(!visited[i] && light(i)){visited[i]=1;queue[tail++]=i;}
    }
    let rim=0,clear=0;
    for(let i=0;i<count;i++){
      const x=i%width;
      if(i>=width && i<count-width && x!==0 && x!==width-1)continue;
      rim++;if(data[i*4+3]<245)clear++;
      seed(i);
    }
    // Only remove a light matte when it dominates the perimeter.
    if(clear===0 && tail>=rim*.65){
      for(let head=0;head<tail;head++){
        const i=queue[head],x=i%width;data[i*4+3]=0;
        if(x>0)seed(i-1);
        if(x+1<width)seed(i+1);
        if(i>=width)seed(i-width);
        if(i+width<count)seed(i+width);
      }
    }
    let left=width,top=height,right=-1,bottom=-1;
    for(let i=0;i<count;i++){
      if(data[i*4+3]<12)continue;
      const x=i%width,y=Math.floor(i/width);
      left=Math.min(left,x);right=Math.max(right,x);
      top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
    if(right<left)throw Error('No visible piece found. Choose a cropped character image.');
    return {left,top,width:right-left+1,height:bottom-top+1};
  }
  $('vcFile').onchange=async()=>{
    const ticket=++version,file=$('vcFile').files[0];pending='';$('vcSave').disabled=!!file;
    if(!file){preview();return;}
    try{
      if(!influencer && file.size>2900000)throw Error('Choose an image under 2.9 MB.');
      if(influencer && file.size>8388608)throw Error('Choose an image up to 8 MiB.');
      const header=new Uint8Array(await file.slice(0,12).arrayBuffer());
      let type;
      if(header[0]===255 && header[1]===216 && header[2]===255) type='image/jpeg';
      else if(header.slice(0,8).join(',')==='137,80,78,71,13,10,26,10') type='image/png';
      else if(String.fromCharCode(...header.slice(0,4))==='RIFF' && String.fromCharCode(...header.slice(8,12))==='WEBP') type='image/webp';
      else throw Error('Choose a PNG, JPG or WebP image.');
      const image=new Image();
      const url=URL.createObjectURL(file.slice(0,file.size,type));
      let png;
      try{
        image.src=url;
        await image.decode();
        if(influencer && type==='image/png'){
          png=await encode(file.slice(0,file.size,type));
        }else{
          const scale=Math.min(1,384/Math.max(image.naturalWidth,image.naturalHeight));
          const canvas=document.createElement('canvas');
          canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
          canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
          const ctx=canvas.getContext('2d');
          ctx.drawImage(image,0,0,canvas.width,canvas.height);
          const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
          const box=preparePiece(pixels.data,canvas.width,canvas.height);
          ctx.putImageData(pixels,0,0);
          const piece=document.createElement('canvas');
          piece.width=box.width+4;piece.height=box.height+4;
          piece.getContext('2d').drawImage(canvas,box.left,box.top,box.width,box.height,2,2,box.width,box.height);
          png=piece.toDataURL('image/png');
        }
      }finally{URL.revokeObjectURL(url);}
      if(ticket!==version)return;
      pending=png;preview();$('vcSave').disabled=false;$('vcStatus').textContent='Ready to save.';
    }catch(e){if(ticket===version)$('vcStatus').textContent=e.message;}
  };
  $('vcSave').onclick=async()=>{
    const controls=Array.from($('vcAdmin').querySelectorAll('input,select,button'));controls.forEach(c=>c.disabled=true);
    try{
      if(influencer && !$('vcCustomName').value.trim())throw Error('Enter an influencer name.');
      const rows=draft();let png=rows[0].png;
      if(!valid(png))throw Error('Choose a PNG first.');
      if(png.startsWith('vada/')){
        const r=await fetch(png);if(!r.ok)throw Error('Character image unavailable.');
        png=await encode(new Blob([await r.arrayBuffer()],{type:'image/png'}));
      }
      if(influencer){
        $('vcStatus').textContent='Saving artwork…';
        const url=await localImage(png);
        const {data:id,error}=await sb.rpc('save_influencer_piece',{p_slots:rows.map(r=>r.slot),p_name:rows[0].character_id,p_png:png});
        if(error){URL.revokeObjectURL(url);localArt.delete(url);throw error;}
        artCache.set(id,url);
        for(const row of rows)assignments[row.slot]={...row,art_id:id,png:url};
        if(mode.active){Object.assign(roster,assignments);mode.render();}
        clearFile();preview(false);$('vcStatus').textContent='Saved for new games.';return;
      }
      rows.forEach(r=>r.png=png);
      const res=await sb.from(piecesTable).upsert(rows,{onConflict:'slot'}).select('slot,character_id,png');
      if(res.error)throw res.error;
      if(!rows.every(r=>res.data?.some(x=>x.slot===r.slot&&x.png===png&&x.character_id===r.character_id)))throw Error('Server did not confirm the assignment.');
      res.data.forEach(r=>assignments[r.slot]=r);if(influencer && mode.active){Object.assign(roster,assignments);mode.render();}clearFile();preview(false);$('vcStatus').textContent='Saved for new games.';
    }catch(e){$('vcStatus').textContent='Save failed: '+e.message;}
    finally{controls.forEach(c=>c.disabled=false);}
  };
  const music=new Audio(),sample=new Audio(),bucket=influencer?'influencer-bgm':'vada-bgm';
  const defaultTrack=influencer?{name:'Anirudh Mass BGM',url:'influencer/default-bgm.mp3'}:{name:'Vada Chennai Mass BGM',url:'vada/default-bgm.mp3'};
  let published=defaultTrack,enabled=localStorage.getItem(elementId('vcMusic'))!=='off',blocked=false,previewURL='';
  music.loop=true;
  async function trackURL(path){
    if(!influencer)return sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;
    const {data,error}=await sb.storage.from(bucket).createSignedUrl(path,14400);
    if(error)throw error;
    return data.signedUrl;
  }
  async function readTrack(){
    const {data,error}=await sb.from(musicTable).select('name,path').maybeSingle();
    if(error)throw error;
    return data?{name:data.name,url:await trackURL(data.path)}:defaultTrack;
  }
  function musicLabel(){
    $('vcMusicButton').textContent=(enabled&&!blocked?'🔊 ':'🔇 ')+(influencer?'Influencer BGM':'BGM');
    $('vcMusicButton').setAttribute('aria-label',enabled&&!blocked?'Mute BGM':'Play BGM');
    $('vcMusicButton').setAttribute('aria-pressed',String(enabled&&!blocked));
  }
  function playMusic(){
    const ticket=generation;blocked=false;musicLabel();
    if(enabled && music.getAttribute('src'))music.play().catch(()=>{if(ticket===generation){blocked=true;musicLabel();}});
    else music.pause();
  }
  $('vcMusicButton').onclick=()=>{enabled=blocked||!enabled;localStorage.setItem(elementId('vcMusic'),enabled?'on':'off');playMusic();};
  function stopPreview(){sample.pause();sample.removeAttribute('src');sample.load();if(previewURL)URL.revokeObjectURL(previewURL);previewURL='';}
  $('vcMusicAdmin').ontoggle=async()=>{
    if(!$('vcMusicAdmin').open){stopPreview();return;}
    try{published=await readTrack();$('vcTrackName').textContent=published.name;}
    catch(e){$('vcTrackStatus').textContent=e.message;}
  };
  new MutationObserver(()=>{if($('adminDashboard').style.display==='none')stopPreview();}).observe($('adminDashboard'),{attributes:true,attributeFilter:['style']});
  $('vcTrackFile').onchange=stopPreview;
  $('vcListen').onclick=async()=>{
    if(!sample.paused){stopPreview();return;}
    stopPreview();
    const file=$('vcTrackFile').files[0];
    if(!file && !published.url){$('vcTrackStatus').textContent='Choose an MP3 first.';return;}
    sample.src=file?(previewURL=URL.createObjectURL(file)):published.url;
    try{await sample.play();}catch(e){$('vcTrackStatus').textContent=e.message;}
  };
  $('vcPublish').onclick=async()=>{
    const file=$('vcTrackFile').files[0],button=$('vcPublish');
    button.disabled=true;
    try{
      if(!file||!file.name.toLowerCase().endsWith('.mp3')||file.size>50*1024*1024)throw Error('Choose an MP3 up to 50 MB.');
      const path=crypto.randomUUID()+'.mp3';
      const upload=await sb.storage.from(bucket).upload(path,file,{contentType:'audio/mpeg'});
      if(upload.error)throw upload.error;
      const save=await sb.from(musicTable).upsert({id:1,name:file.name,path}).select('path').single();
      if(save.error)throw save.error;
      if(save.data.path!==path)throw Error('Server did not confirm the track.');
      published={name:file.name,url:await trackURL(path)};
      if(influencer && mode.active){music.src=published.url;playMusic();}
      $('vcTrackName').textContent=file.name;$('vcTrackStatus').textContent='Saved for new games.';
    }catch(e){$('vcTrackStatus').textContent='Save failed: '+e.message;}
    finally{button.disabled=false;}
  };
  return mode;
}
window.VC=createSpecialMode(false,Voice);
window.Influencer=createSpecialMode(true,InfluencerVoice);
