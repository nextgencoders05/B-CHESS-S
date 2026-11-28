// Effects use board coordinates so the same move works from either orientation.
window.InfluencerEffects = (() => {
  const root = document.getElementById('myBoard');
  const square = name => root.querySelector('[data-square="'+name+'"]');
  let timers = [], last = '';
  const later = (callback, ms) => timers.push(setTimeout(callback, ms));
  function clear() {
    timers.forEach(clearTimeout);
    timers = [];
    last = '';
    root.querySelectorAll('.inf-danger,.inf-defeated').forEach(el=>el.classList.remove('inf-danger','inf-defeated'));
    root.querySelectorAll('.inf-shard,.inf-ember').forEach(el=>el.remove());
  }
  function scatter(cell, color, artwork) {
    if(!cell)return;
    for(let i=0;i<14;i++){
      const chip=document.createElement('i');
      chip.className='inf-shard';
      const theta=i*2.4;
      chip.style.setProperty('--dx',Math.cos(theta)*(310+i*23)+'%');
      chip.style.setProperty('--dy',(-540-Math.sin(theta)*330)+'%');
      chip.style.setProperty('--chip',color==='w'?'#352821':'#ecdabd');
      chip.style.backgroundImage='url("'+artwork+'")';
      chip.style.backgroundSize='400% 400%';
      chip.style.backgroundPosition=(i%4)*30+'% '+(Math.floor(i/4))*30+'%';
      cell.append(chip);
      later(()=>chip.remove(),560);
    }
  }
  function ignite(cell,mate) {
    for(let i=0;i<3;i++){
      const flame=document.createElement('i');
      flame.className='inf-ember';
      flame.style.left=(20+20*i)+'%';
      flame.style.animationDelay=(-i*.12)+'s';
      cell.append(flame);
      if(mate)later(()=>flame.remove(),1100);
    }
  }
  function move(m) {
    const fen=game.fen();
    if(fen===last)return;
    clear();last=fen;
    const check=game.in_check(),mate=check&&game.in_checkmate();
    later(()=>{
      if(game.fen()!==fen || !window.Influencer.active)return;
      if(m.captured){
        const taken=m.flags.includes('e')?m.to[0]+m.from[1]:m.to;
        const victim=window.Influencer.imageAt(taken, game.history({verbose:true}).slice(0,-1))
          || 'pieces/'+game.turn()+m.captured+'.png';
        scatter(square(taken),m.color,victim);
      }
      if(!check)return;
      const king=[...root.querySelectorAll('[data-square]')].find(el=>{
        const p=game.get(el.dataset.square);return p?.type==='k' && p.color===game.turn();
      });
      if(!king)return;
      king.classList.add('inf-danger');
      if(mate && ['r','b','q'].includes(m.piece)){
        const k=king.dataset.square, dx=k.charCodeAt(0)-m.to.charCodeAt(0),dy=Number(k[1])-Number(m.to[1]);
        if(!dx || !dy || Math.abs(dx)===Math.abs(dy)){
          for(let n=0;n<8;n++){
            const cell=square(String.fromCharCode(m.to.charCodeAt(0)+Math.sign(dx)*n)+(Number(m.to[1])+Math.sign(dy)*n));
            if(!cell)break;
            cell.classList.add('inf-danger');
          }
        }
      }
      ignite(king,mate);
      if(mate)later(()=>king.classList.add('inf-defeated'),900);
    },matchMedia('(prefers-reduced-motion: reduce)').matches?0:100);
  }
  function drag(source){
    const src=window.Influencer.imageAt(source);
    if(src)document.body.style.setProperty('--inf-drag-image','url("'+src+'")');
    else document.body.style.removeProperty('--inf-drag-image');
  }
  return {move,clear,drag};
})();
