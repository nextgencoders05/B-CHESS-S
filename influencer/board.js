const InfluencerBoard = (() => {
  const el = id => document.getElementById(id);
  const original = {png:null, l:0, t:0, r:100, b:100, ratio:1};
  const stage = el('infBoardStage'), grid = el('infBoardGrid');
  const fields = el('infBoardFields'), message = el('infBoardMessage');
  const inputs = {};
  let draft, revision = 0, busy = false;
  async function decode(row) {
    const image = new Image();
    image.src = row.png;
    await image.decode();
    return {...row, ratio:image.naturalWidth/image.naturalHeight};
  }
  async function read() {
    const {data,error} = await sb.from('influencer_board').select('*').eq('id',1).gte('design_version',2).maybeSingle();
    if(error) throw Error(error.message);
    return data?.design_version >= 2 ? decode(data) : {...original};
  }
  function paint(target, skin) {
    const style = target.style;
    target.dataset.infGrid = skin.png===original.png?'original':'custom';
    style.setProperty('--inf-surface',skin.png ? 'url("'+new URL(skin.png,document.baseURI).href+'")' : 'none');
    style.setProperty('--inf-ratio',skin.ratio);
    for(const [key,value] of Object.entries({left:skin.l,top:skin.t,width:skin.r-skin.l,height:skin.b-skin.t}))
      style.setProperty('--inf-'+key,value+'%');
  }
  function showDraft(skin) {
    draft=skin;
    for(const key in inputs) inputs[key].value=skin[key];
    paint(stage,skin);
    el('infBoardSave').disabled=skin.png===original.png;
  }
  function calibrate() {
    const bounds=Object.fromEntries(Object.entries(inputs).map(([key,input])=>[key,input.valueAsNumber]));
    const {l,t,r,b}=bounds;
    const valid=l>=0 && l<r && r<=100 && t>=0 && t<b && b<=100;
    el('infBoardSave').disabled=!valid || draft.png===original.png;
    if(valid){Object.assign(draft,bounds);paint(stage,draft);}
    message.textContent=valid?'':'Check that left is before right and top is above bottom.';
  }
  for(const [key,name] of Object.entries({l:'Left',r:'Right',t:'Top',b:'Bottom'})){
    const label=document.createElement('label'),input=document.createElement('input');
    Object.assign(input,{type:'number',min:'0',max:'100',step:'any',oninput:calibrate});
    label.append(name+' (%)',input);el('infBoardEdges').append(label);inputs[key]=input;
  }
  el('infBoardEditor').ontoggle=async function(){
    if(!this.open || busy)return;
    const token=++revision;
    fields.disabled=true;message.textContent='Loading saved board…';
    try{
      const [skin,pieces]=await Promise.all([read(),Influencer.speakers()]);
      if(token!==revision)return;
      const chess=new Chess();grid.replaceChildren();
      for(let rank=8;rank>=1;rank--)for(const file of 'abcdefgh'){
        const sq=file+rank,p=chess.get(sq),cell=document.createElement('span');
        cell.className=(file.charCodeAt(0)+rank)%2?'light':'dark';
        if(p){const img=new Image();img.src=pieces[sq]?.png || 'pieces/'+p.color+p.type+'.png';cell.append(img);}
        grid.append(cell);
      }
      el('infBoardFile').value='';showDraft(skin);fields.disabled=false;message.textContent='Current board';
    }catch(e){if(token===revision)message.textContent='Could not load board. '+e.message;}
  };
  el('infBoardFile').onchange=async function(){
    const file=this.files[0];if(!file)return;
    const token=++revision;fields.disabled=true;
    try{
      if(file.size>8388608 || new Uint8Array(await file.slice(0,8).arrayBuffer()).join()!=='137,80,78,71,13,10,26,10')throw Error('Choose a PNG up to 8 MiB.');
      const png=await new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=()=>no(Error('Cannot read file'));reader.readAsDataURL(new Blob([file],{type:'image/png'}));});
      const skin=await decode({png,l:0,t:0,r:100,b:100});
      if(token===revision){showDraft(skin);message.textContent='Unsaved preview';}
    }catch(e){if(token===revision){this.value='';message.textContent=e.message;}}
    finally{if(token===revision)fields.disabled=false;}
  };
  el('infBoardSave').onclick=async()=>{
    busy=true;fields.disabled=true;message.textContent='Saving…';
    try{
      const {png,l,t,r,b}=draft;
      const {error}=await sb.from('influencer_board').upsert({id:1,design_version:2,png,l,t,r,b}).select('id').single();
      if(error)throw Error(error.message);
      if(Influencer.active){paint(el('boardRelativeBox'),draft);board.resize();}
      message.textContent='Board saved.';
    }catch(e){message.textContent='Save failed. '+e.message;}
    finally{fields.disabled=false;busy=false;}
  };
  return {read,paint};
})();
