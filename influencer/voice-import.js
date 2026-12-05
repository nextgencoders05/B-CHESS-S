// Runs with the signed-in admin's ordinary RLS permissions. Interrupted
// transfers resume on the next dashboard open. Existing rules take precedence.
(()=>{
  let pending=null, completedFor=null;
  async function transfer(){
    const msg=document.getElementById('infVMsg');
    try{
      const {data,error}=await sb.from('influencer_voice_import').select('path');
      if(error)throw error;
      for(const {path} of data){
        const item=await sb.from('influencer_voice_import').select('audio_base64').eq('path',path).maybeSingle();
        if(item.error)throw item.error;
        if(!item.data)continue;
        const bytes=Uint8Array.from(atob(item.data.audio_base64),c=>c.charCodeAt(0));
        const bucket=sb.storage.from('influencer-dialogue');
        const upload=await bucket.upload(path,bytes,{contentType:'audio/mpeg'});
        if(upload.error && !/duplicate|already exists/i.test(upload.error.message))throw upload.error;
        const read=await bucket.download(path);
        if(read.error)throw read.error;
        const digest=await crypto.subtle.digest('SHA-256',await read.data.arrayBuffer());
        const actual=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
        if(actual+'.mp3'!==path)throw Error('Stored audio failed verification.');
        const finish=await sb.rpc('finish_influencer_voice_import',{p_path:path});
        if(finish.error)throw finish.error;
      }
      completedFor=auth.currentUser?.uid;
      if(data.length&&msg)msg.textContent='Influencer voice pack saved. Reopen Character Voices to review.';
    }catch(e){if(msg)msg.textContent='Voice pack import pending. '+e.message;}
  }
  window.importInfluencerVoices=()=>{
    if(completedFor && completedFor===auth.currentUser?.uid)return Promise.resolve();
    if(!pending)pending=transfer().finally(()=>{pending=null;});
    return pending;
  };
  document.addEventListener('bchess-admin-open',window.importInfluencerVoices);
})();
