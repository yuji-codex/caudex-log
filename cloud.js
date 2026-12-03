/* Independent browser client. Only session token is persisted; plant data/photos stay in cloud. */
const cloud=(()=>{
 const cfg=window.CAUDEX_CONFIG||{}, base=String(cfg.url||'').replace(/\/$/,''), key=String(cfg.key||'');
 const configured=/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base)&&/^sb_publishable_/.test(key);
 const sessionKey='caudex-session:'+base; let session=null,refreshing=null,revision=0;
 function store(s){session=s;try{s?localStorage.setItem(sessionKey,JSON.stringify(s)):localStorage.removeItem(sessionKey)}catch{}}
 try{session=JSON.parse(localStorage.getItem(sessionKey)||'null')}catch{}
 async function auth(path,body){let r=await fetch(base+'/auth/v1/'+path,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok)throw Error('ログイン・認証に失敗しました ('+r.status+')');let s=await r.json();if(!s.access_token||!s.user?.id)throw Error('認証応答が不正です');s.expiry=Date.now()+Number(s.expires_in||3600)*1000;store(s);return s}
 async function token(){if(!session)throw Error('ログインしてください');if(session.expiry>Date.now()+90000)return session.access_token;if(!refreshing)refreshing=auth('token?grant_type=refresh_token',{refresh_token:session.refresh_token}).finally(()=>refreshing=null);return (await refreshing).access_token}
 async function request(path,opts={}){let t=await token();let r=await fetch(base+path,{...opts,cache:'no-store',headers:{apikey:key,Authorization:'Bearer '+t,...opts.headers}});if(!r.ok){let error=Error('クラウド処理失敗 ('+r.status+')');error.status=r.status;throw error}return r}
 const json=(method,body,prefer)=>({method,headers:{'Content-Type':'application/json',...(prefer?{Prefer:prefer}:{})},body:JSON.stringify(body)});
 const rowPath=()=>'/rest/v1/caudex_collections?owner=eq.'+encodeURIComponent(session.user.id);
 async function load(){let r=await request(rowPath()+'&select=revision,payload'),a=await r.json();if(!a.length){await request('/rest/v1/caudex_collections?on_conflict=owner',json('POST',{owner:session.user.id},'resolution=ignore-duplicates,return=minimal'));a=await (await request(rowPath()+'&select=revision,payload')).json()}if(a.length!==1||!Array.isArray(a[0].payload))throw Error('台帳の設定を確認してください');revision=a[0].revision;return a[0].payload}
 async function save(payload){let r=await request(rowPath()+'&revision=eq.'+revision,json('PATCH',{revision:revision+1,payload,updated_at:new Date().toISOString()},'return=representation'));let a=await r.json();if(a.length!==1)throw Error('別端末で更新されました。再読み込みしてから再実行してください。');revision=a[0].revision}
 function pathValid(p){return typeof p==='string'&&/^cloud:[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(p)&&p.startsWith('cloud:'+session?.user?.id+'/')}
 function objectPath(p){if(!pathValid(p))throw Error('写真参照が不正です');return p.slice(6).split('/').map(encodeURIComponent).join('/')}
 async function upload(blob){let ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[blob.type];if(!ext||blob.size>5242880||!blob.size)throw Error('非対応の画像または5MB超過');let p='cloud:'+session.user.id+'/'+crypto.randomUUID()+'.'+ext;await request('/storage/v1/object/caudex-photos/'+objectPath(p),{method:'POST',headers:{'Content-Type':blob.type,'x-upsert':'false','cache-control':'0'},body:blob});return p}
 async function get(p){return (await request('/storage/v1/object/authenticated/caudex-photos/'+objectPath(p))).blob()}
 async function remove(paths){let a=[...new Set(paths)].filter(pathValid);for(let i=0;i<a.length;i+=50){await request('/storage/v1/object/caudex-photos',json('DELETE',{prefixes:a.slice(i,i+50).map(p=>p.slice(6))}))}}
 async function logout(){try{await request('/auth/v1/logout',{method:'POST'})}catch{}finally{store(null)}}
 async function research(key){let r=await request('/functions/v1/plant-research',json('POST',{key}));return r.json()}
 return {research,configured,login:(email,password)=>auth('token?grant_type=password',{email,password}),hasSession:()=>!!session,load,save,upload,get,remove,pathValid,logout};
})();
