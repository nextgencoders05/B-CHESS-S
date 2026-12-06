// Access belongs to the current Supabase session. Never restore a cached grant.
window.InfluencerVisibility = (() => {
  const el = id => document.getElementById(id);
  let state = null, pending = null, saving = false, epoch = 0;
  const uid = () => auth.currentUser?.uid || null;
  const allowed = () => !!state && state.uid === uid() && (state.published || state.admin);
  function paint() {
    const button = document.querySelector('[data-influencer-enter]');
    if(button){
      button.disabled = !allowed();
      button.textContent = !allowed() ? 'Influencer Mode · Coming Soon' : state.published ? 'Influencer Mode' : 'Influencer Mode · Admin Preview';
    }
    el('infSavedVisibility').textContent = state ? (state.published ? 'Published to all' : 'View Only Admin') : 'Visibility unavailable';
    for(const button of document.querySelectorAll('[data-inf-release]')){
      const selected = state?.published === (button.dataset.infRelease === 'public');
      button.disabled = saving || !state?.admin || selected;
      button.setAttribute('aria-pressed', String(selected));
    }
    if(!allowed() && window.Influencer?.active){window.Influencer.leave();board?.resize();}
  }
  function refresh(){
    if(pending)return pending;
    const ticket=epoch, user=uid();
    pending=(async()=>{
      try{
        const data=await sbCall('influencer_access',{});
        if(ticket!==epoch || user!==uid())return false;
        state=data && data.uid===user && typeof data.published==='boolean' && typeof data.admin==='boolean' ? data : null;
      }catch{if(ticket===epoch)state=null;}
      if(ticket!==epoch)return false;
      paint();return allowed();
    })().finally(()=>{if(ticket===epoch)pending=null;});
    return pending;
  }
  function invalidate(){epoch++;state=null;pending=null;paint();}
  auth.onAuthStateChanged(()=>{invalidate();void refresh();});
  for(const button of document.querySelectorAll('[data-inf-release]'))button.onclick=async()=>{
    if(saving || !state?.admin || state.uid!==uid())return;
    saving=true;paint();
    const published=button.dataset.infRelease==='public';
    const msg=el('infVisibilityMessage');msg.textContent='Saving…';
    try{
      const {data,error}=await sb.from('influencer_visibility').update({published}).eq('id',1).select('published').single();
      if(error || data?.published!==published)throw Error(error?.message || 'Server did not confirm the change.');
      msg.textContent='Visibility saved.';
    }catch(e){msg.textContent='Save failed. '+e.message;}
    finally{epoch++;pending=null;saving=false;await refresh();}
  };
  // Re-read the server decision on notification. Polling also covers reconnects.
  window.sb?.channel('influencer-release').on('postgres_changes',{
    event:'UPDATE',schema:'public',table:'influencer_visibility'
  },()=>{if(!document.hidden)void refresh();}).subscribe();
  const watching=()=>el('specialModes')?.open || el('adminDashboard').style.display==='flex' || window.Influencer?.active;
  setInterval(()=>{if(!document.hidden && watching())void refresh();},5000);
  addEventListener('pageshow',()=>{invalidate();void refresh();});
  addEventListener('offline',invalidate);
  addEventListener('online',refresh);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden && watching())void refresh();});
  new MutationObserver(()=>{if(el('adminDashboard').style.display==='flex')void refresh();}).observe(el('adminDashboard'),{attributes:true,attributeFilter:['style']});
  void refresh();
  return {refresh,paint,allowed,isAdmin:()=>allowed() && state.admin};
})();
