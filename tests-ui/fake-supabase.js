// Minimal in-memory stand-in for supabase-js used only for UI tests.
(function(){
  const role = (location.hash.match(/role=(\w+)/)||[])[1] || 'owner';
  const uid = 'u1';
  const D = window.__DB = {
    user_roles:[{user_id:uid, role}],
    workers:[{id:'w1',code:'01',name:'بهاء',dept:'مكنة',hourly_rate:86,active_status:'شغال'},{id:'w2',code:'02',name:'احمد حلوان',dept:'مكنة',hourly_rate:86,active_status:'شغال'},{id:'w3',code:'03',name:'فارس',dept:'مكنة',hourly_rate:65,active_status:'شغال'}],
    models:[{id:'m1',code:'02',name:'اكس رافيت',price_per_piece:230,client_id:null},{id:'m2',code:'Bg-01',name:'Red - black line',price_per_piece:220,client_id:null}],
    stages:[{id:'s1',name:'شد سوسته',display_order:1,model_id:'m2',price_per_piece:0},{id:'s2',name:'قفل دور بطانه',display_order:2,model_id:'m2',price_per_piece:1},{id:'s3',name:'تثبيت فيبيا',display_order:1,model_id:'m1',price_per_piece:0},{id:'s4',name:'تقفيل حاجز',display_order:0,model_id:null,price_per_piece:2},{id:'s5',name:'تحضير',display_order:2,model_id:'m1',price_per_piece:0,dept:'بنك',is_support:true}],
    clients:[{id:'c1',name:'lupo bianco'},{id:'c2',name:'naseeg'}],
    orders:[{id:'o1',order_no:'MO-001',order_date:'2026-12-08',client_id:'c1',model_id:'m1',quantity:150,due_date:'2026-12-01',status:'استلام أوردر',notes:null,client_name_snapshot:'lupo bianco',model_name_snapshot:'اكس رافيت'}],
    materials:[{id:'t1',model_id:'m1',name:'سوسته',quantity_per_piece:3.5,unit:'متر'},{id:'t2',model_id:'m1',name:'بطانه مطبوعه',quantity_per_piece:1.7,unit:'متر'}],
    attendance:[{id:'a1',work_date:'2026-12-06',worker_id:'w2',start_time:'08:00:00',end_time:'18:00:00',hours:10,hourly_rate_snapshot:86,worker_name_snapshot:'احمد حلوان'},{id:'a2',work_date:'2026-12-07',worker_id:'w2',start_time:'08:00:00',end_time:'20:00:00',hours:12,hourly_rate_snapshot:86,worker_name_snapshot:'احمد حلوان'}], production_logs:[{id:'l3',work_date:'2026-12-07',worker_id:'w3',stage_id:'s5',model_id:'m1',order_no:'MO-001',start_time:'08:00:00',end_time:'13:00:00',pieces:0,rejected:0,hours:5,hourly_rate_snapshot:65,worker_name_snapshot:'فارس',stage_name_snapshot:'تحضير',model_name_snapshot:'اكس رافيت',stage_order_snapshot:2},{id:'l4',work_date:'2026-12-08',worker_id:'w1',stage_id:'s2',model_id:'m2',order_no:null,start_time:'08:00:00',end_time:'12:00:00',pieces:20,rejected:0,hours:4,hourly_rate_snapshot:86,worker_name_snapshot:'بهاء',stage_name_snapshot:'قفل دور بطانه',model_name_snapshot:'Red - black line',stage_order_snapshot:2},{id:'l2',work_date:'2026-12-07',worker_id:'w2',stage_id:'s3',model_id:'m1',order_no:'MO-001',start_time:'08:00:00',end_time:'18:00:00',pieces:30,rejected:1,hours:10,hourly_rate_snapshot:86,worker_name_snapshot:'احمد حلوان',stage_name_snapshot:'تثبيت فيبيا',model_name_snapshot:'اكس رافيت',stage_order_snapshot:1},{id:'l1',work_date:'2026-12-02',worker_id:'w2',stage_id:'s2',model_id:'m2',order_no:'1',start_time:'11:46:00',end_time:'21:46:00',pieces:96,rejected:5,hours:10,hourly_rate_snapshot:86,worker_name_snapshot:'احمد حلوان',stage_name_snapshot:'قفل دور بطانه',model_name_snapshot:'Red - black line'}],
    departments:['مكنة','فاماتورة','مكنة رسم','قص','تشطيب وجودة','بنك','مخزن','إدارة'].map((n,i)=>({id:'dp'+i,name:n,display_order:i+1})), receipts:[], deliveries:[{id:'d1',delivery_date:'2026-12-07',model_id:'m1',client_id:'c1',quantity:20,unit_price_snapshot:230,amount_snapshot:4600,client_name_snapshot:'lupo bianco',model_name_snapshot:'اكس رافيت',order_no:'MO-001'}], payments:[], expenses:[], assets:[]
  };
  window.__users=[{id:uid,email:'test@carry.test',role,me:true,last_sign_in_at:'2026-12-08T10:00:00Z'},{id:'boss',email:'boss@carry.test',role:'owner',last_sign_in_at:null}];
  const RES=[['attendance','الحضور',4],['production','الإنتاج',4],['orders','أوامر التصنيع',4],['receipts','استلام خامات العميل',4],['payments','الوارد',4],['expenses','الصادر',4],['deliveries','التسليمات',4],['reports','التقارير',1],['money_figures','الأجور',1],['workers','العمال',4],['departments','الأقسام',4],['stages','المراحل',4],['models','الموديلات',4],['materials','اللوازم',4],['clients','العملاء',4],['assets','الأصول',4]];
  D.permission_resources=RES.map(([r,l,n],i)=>({resource:r,label:l,actions:n===4?['view','add','edit','delete']:['view'],display_order:i+1}));
  const tpl=(rl)=>D.permission_resources.flatMap(x=>{const w4=x.actions.length===4,r=x.resource;
    if(rl==='manager')return[{role:rl,resource:r,can_view:true,can_add:w4,can_edit:w4,can_delete:w4}];
    if(rl==='viewer')return[{role:rl,resource:r,can_view:true,can_add:false,can_edit:false,can_delete:false}];
    if(rl==='accountant'){const w=['clients','workers','orders','attendance','deliveries','payments','expenses'].includes(r);return[{role:rl,resource:r,can_view:true,can_add:w,can_edit:w,can_delete:w}]}
    if(rl==='supervisor'){if(!['attendance','production','orders','receipts','workers','departments','stages','models','materials','clients'].includes(r))return[];const w=['stages','production','materials','receipts','attendance'].includes(r);return[{role:rl,resource:r,can_view:true,can_add:w,can_edit:w,can_delete:false}]}
    return[]});
  D.permission_templates=['manager','accountant','supervisor','viewer'].flatMap(tpl);
  const custom=(location.hash.match(/perms=([^&]+)/)||[])[1];
  D.user_permissions=custom?JSON.parse(decodeURIComponent(custom)).map(([r,v,a,e,d])=>({user_id:uid,resource:r,can_view:!!v,can_add:!!a,can_edit:!!e,can_delete:!!d})):tpl(role).map(x=>({user_id:uid,resource:x.resource,can_view:x.can_view,can_add:x.can_add,can_edit:x.can_edit,can_delete:x.can_delete}));
  D.user_roles[0].read_only=role==='viewer'||/ro=1/.test(location.hash);
  D.permission_audit=[];
  const hasPerm=(r,a)=>{if(role==='owner')return true;if(D.user_roles[0].read_only&&a!=='view')return false;const x=D.user_permissions.find(p=>p.user_id===uid&&p.resource===r);return!!(x&&x['can_'+a])};
  window.__hasPerm=hasPerm;
  const RT={production_logs:'production'}, ACT={insert:'add',update:'edit',delete:'delete'};
  const W = ['owner','manager','accountant','supervisor'];
  const writers = {attendance:W, production_logs:['owner','manager','supervisor'], orders:['owner','manager','accountant'], receipts:['owner','manager','supervisor'], workers:['owner','manager','accountant'], stages:['owner','manager','supervisor'], models:['owner','manager'], materials:['owner','manager','supervisor'], clients:['owner','manager','accountant'], deliveries:['owner','manager','accountant'], payments:['owner','manager','accountant'], expenses:['owner','manager','accountant'], assets:['owner','manager'], departments:['owner','manager']};
  const PT=['user_permissions','user_roles','permission_audit','permission_templates','permission_resources'];
  const okW=(t,op)=>{if(PT.includes(t))return role==='owner';if(!D[t])return true;return hasPerm(RT[t]||t,ACT[op])};
  let n = 100;
  const hrs=(s,e)=>{const m=t=>+t.slice(0,2)*60+ +t.slice(3,5);let d=m(e)-m(s);if(d<0)d+=1440;return Math.round(d/60*100)/100};
  function fill(t,r){ // mimic server triggers
    if(t==='attendance'||t==='production_logs'){const w=D.workers.find(x=>x.id===r.worker_id);r.worker_name_snapshot=w.name;r.hourly_rate_snapshot=w.hourly_rate;r.hours=hrs(r.start_time,r.end_time);if(r.hours<=0)throw new Error('وقت الانصراف لازم يكون بعد وقت الحضور')}
    if(t==='production_logs'){const s=D.stages.find(x=>x.id===r.stage_id);r.stage_name_snapshot=s.name;r.stage_order_snapshot=s.display_order;if(s.model_id)r.model_id=s.model_id;const m=D.models.find(x=>x.id===r.model_id);r.model_name_snapshot=m?m.name:null}
    if(t==='orders'&&!r.order_no){const mx=Math.max(0,...D.orders.map(o=>+o.order_no.match(/(\d+)$/)[1]));r.order_no='MO-'+String(mx+1).padStart(3,'0');r.status=r.status||'استلام أوردر';r.client_name_snapshot=D.clients.find(c=>c.id===r.client_id).name;r.model_name_snapshot=D.models.find(c=>c.id===r.model_id).name}
    if(t==='stages'&&r.is_support===undefined)r.is_support=r.dept==='بنك';
    if(t==='deliveries'){const m=D.models.find(x=>x.id===r.model_id);r.model_name_snapshot=m.name;r.unit_price_snapshot=m.price_per_piece;r.amount_snapshot=Math.round(r.quantity*m.price_per_piece*100)/100;r.client_name_snapshot=D.clients.find(c=>c.id===r.client_id).name}
    if(t==='payments'){r.client_name_snapshot=D.clients.find(c=>c.id===r.client_id).name}
    if(t==='expenses'){if(r.category==='سلف عمالة'&&!r.worker_id)throw new Error('اختار العامل اللي واخد السلفة');if(r.worker_id){r.client_id=null;r.worker_name_snapshot=D.workers.find(w=>w.id===r.worker_id).name}r.client_name_snapshot=r.client_id?D.clients.find(c=>c.id===r.client_id).name:null}
    if(t==='receipts'){const m=D.materials.find(x=>x.id===r.material_id);r.material_name_snapshot=m.name;r.unit_snapshot=m.unit}
  }
  class Q{constructor(t){this.t=t;this.f=[];this.op='select'}
    select(){if(this.op==='select')this.op='select';this.ret=true;return this}
    eq(k,v){this.f.push(r=>r[k]===v);return this} gte(k,v){this.f.push(r=>r[k]>=v);return this} lte(k,v){this.f.push(r=>r[k]<=v);return this} not(k,o,v){this.f.push(r=>r[k]!==null&&r[k]!==undefined);return this}
    order(k,o){this.ord=[k,o&&o.ascending===false];return this} limit(){return this} range(a,b){this.rg=[a,b];return this}
    maybeSingle(){this.single=true;return this}
    insert(p){this.op='insert';this.p=p;return this} upsert(p,o){this.op='upsert';this.p=p;this.oc=(o&&o.onConflict||'id').split(',');return this} update(p){this.op='update';this.p=p;return this} delete(){this.op='delete';return this}
    then(res,rej){return Promise.resolve(this.run()).then(res,rej)}
    run(){const T=D[this.t];try{
      if(this.op==='insert'){if(!okW(this.t,'insert'))return{data:null,error:{message:'new row violates row-level security policy'}};const ps=Array.isArray(this.p)?this.p:[this.p];const rs=ps.map(x=>{const r=Object.assign({id:'n'+(n++)},x);fill(this.t,r);return r});rs.forEach(r=>T.push(r));window.__last={op:'insert',t:this.t,p:this.p};return{data:rs,error:null}}
      if(this.op==='upsert'){if(!okW(this.t,'update'))return{data:null,error:{message:'new row violates row-level security policy'}};const ps=Array.isArray(this.p)?this.p:[this.p];const out=ps.map(x=>{let r=T.find(y=>this.oc.every(k=>y[k]===x[k]));const before=r?Object.assign({},r):null;if(r)Object.assign(r,x);else{r=Object.assign({},x);T.push(r)}if(this.t==='user_permissions')D.permission_audit.push({user_id:r.user_id,resource:r.resource,before,after:Object.assign({},r),at:new Date().toISOString()});return r});return{data:out,error:null}}
      let rows=T.filter(r=>this.f.every(f=>f(r)));
      if(this.op==='update'){if(!okW(this.t,'update'))return{data:[],error:null};rows.forEach(r=>{Object.assign(r,this.p);fill(this.t,r)});window.__last={op:'update',t:this.t,p:this.p};return{data:rows,error:null}}
      if(this.op==='delete'){if(!okW(this.t,'delete'))return{data:[],error:null};rows.forEach(r=>T.splice(T.indexOf(r),1));return{data:rows,error:null}}
      if(this.ord){const[k,d]=this.ord;rows=rows.slice().sort((a,b)=>String(a[k]).localeCompare(String(b[k]))*(d?-1:1))}
      if(this.rg)rows=rows.slice(this.rg[0],this.rg[1]+1);
      const strip=r=>{const o=Object.assign({},r);if(this.t==='attendance'||this.t==='production_logs')delete o.hourly_rate_snapshot;if(this.t==='workers')delete o.hourly_rate;return o};
      if(this.single)return{data:rows[0]?strip(rows[0]):null,error:null};return{data:rows.map(strip),error:null}
    }catch(e){return{data:null,error:{message:e.message}}}}}
  let cb; const session={user:{id:uid,email:'test@carry.test'}};
  const fn={invoke:async(name,{body})=>{const U=window.__users;if(role!=='owner')return{data:null,error:{message:'x',context:{json:async()=>({error:'إدارة المستخدمين لصاحب المصنع بس.'})}}};
    if(body.action==='list')return{data:{users:U},error:null};
    if(body.action==='create'){if(U.some(u=>u.email===body.email))return{data:null,error:{message:'x',context:{json:async()=>({error:'الإيميل ده عنده حساب قبل كده.'})}}};const nid='u'+(n++);U.push({id:nid,email:body.email,role:body.role,last_sign_in_at:null});D.user_roles.push({user_id:nid,role:body.role,read_only:body.role==='viewer'});if(body.role!=='owner')tpl(body.role).forEach(x=>D.user_permissions.push({user_id:nid,resource:x.resource,can_view:x.can_view,can_add:x.can_add,can_edit:x.can_edit,can_delete:x.can_delete}));return{data:{ok:true},error:null}}
    if(body.action==='set_role'){U.find(u=>u.id===body.id).role=body.role;return{data:{ok:true},error:null}}
    if(body.action==='set_password'){window.__pw=body.password;return{data:{ok:true},error:null}}
    if(body.action==='delete'){U.splice(U.findIndex(u=>u.id===body.id),1);return{data:{ok:true},error:null}}}};
  const rpcImpl=async(name,args)=>{
    const mf=hasPerm('money_figures','view');
    if(name==='rate_rows'){const T=D[args.p_table]||[];return{data:mf?T.filter(r=>(!args.p_from||r.work_date>=args.p_from)&&(!args.p_to||r.work_date<=args.p_to)).map(r=>({id:r.id,rate:r.hourly_rate_snapshot})):[],error:null}}
    if(name==='worker_rates'){return{data:(mf||hasPerm('workers','edit'))?D.workers.map(w=>({id:w.id,hourly_rate:w.hourly_rate})):[],error:null}}
    if(name==='apply_template'){if(role!=='owner')return{data:null,error:{message:'الصلاحيات لصاحب المصنع بس'}};D.user_permissions=D.user_permissions.filter(x=>x.user_id!==args.p_user).concat(tpl(args.p_role).map(x=>({user_id:args.p_user,resource:x.resource,can_view:x.can_view,can_add:x.can_add,can_edit:x.can_edit,can_delete:x.can_delete})));return{data:null,error:null}}
if(name==='order_delivered'){const m={};D.deliveries.forEach(d=>{if(d.order_no){const k=d.order_no.trim().toLowerCase();m[k]=(m[k]||0)+Number(d.quantity)}});return{data:Object.keys(m).map(k=>({order_no:k,qty:m[k]})),error:null}}return{data:null,error:{message:'no rpc'}}};
  const rpc=(name,args)=>{const pr=rpcImpl(name,args);const o={order(){return o},range(a,b){o.rg=[a,b];return o},then(res,rej){return pr.then(r=>(o.rg&&r.data?{data:r.data.slice(o.rg[0],o.rg[1]+1),error:r.error}:r)).then(res,rej)}};return o};
  window.supabase={createClient:()=>({from:t=>new Q(t),functions:fn,rpc,auth:{onAuthStateChange:f=>{cb=f;setTimeout(()=>f('INITIAL_SESSION',session),0);return{data:{subscription:{unsubscribe(){}}}}},signInWithPassword:async()=>({error:null}),signOut:async()=>{cb('SIGNED_OUT',null)}}})};
})();
