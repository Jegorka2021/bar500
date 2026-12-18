import { BALANCE } from './config.js';

export const MENU={coffee:{name:'Espresso',icon:'☕',time:7,price:55,station:'bar'},beer:{name:'Pivo',icon:'🍺',time:4,price:60,station:'bar'},burger:{name:'Burger',icon:'🍔',time:12,price:180,station:'kitchen'}};
// Floor plan of the hall picture (one unit = 1813/640 picture pixels). x/y is the table, ax/ay the spot where Vašek serves it,
// seats the most guests the table takes.
export const TABLES=[{x:166,y:206,ax:240,ay:240,seats:3},{x:480,y:200,ax:408,ay:240,seats:3},{x:126,y:252,ax:232,ay:264,seats:3},{x:504,y:252,ax:408,ay:264,seats:3}];
// pass: in front of the bar, left of the stools; sink: beside the LABORATOŘE door.
export const STATIONS={pass:{x:336,y:216},sink:{x:232,y:216}};
export const START={x:312,y:256};
// The aisle between the four tables, from the bar down to the front edge.
const FLOOR=[{x0:224,x1:416,y0:216,y1:272}];
const OPEN=['queued','preparing'];
export function walkable(x,y){return FLOOR.some(f=>x>=f.x0&&x<=f.x1&&y>=f.y0&&y<=f.y1)}
export function pathfind(a,b){const key=(x,y)=>x+','+y,s={x:Math.round(a.x/8)*8,y:Math.round(a.y/8)*8},g={x:Math.round(b.x/8)*8,y:Math.round(b.y/8)*8};let q=[s],seen=new Map([[key(s.x,s.y),null]]);for(let i=0;i<q.length;i++){let p=q[i];if(p.x===g.x&&p.y===g.y){let out=[];while(p){out.unshift(p);p=seen.get(key(p.x,p.y))}return out}for(let [dx,dy]of [[8,0],[-8,0],[0,8],[0,-8]]){let x=p.x+dx,y=p.y+dy,k=key(x,y);if(!seen.has(k)&&walkable(x,y)){seen.set(k,p);q.push({x,y})}}}return []}

// One shift. Three things are kept apart:
//   table  – the furniture: free → (a visit) → dirty → free;
//   party  – one visit of two or three guests: choosing → order → waiting → eating → [linger → order → …] → pay;
//   item   – one dish or drink of one order: queued → preparing → ready → tray → delivered (or cancelled).
// Nothing here uses real timers: every delay is a comparison with this.time inside tick(),
// so a paused, finished or restarted shift cannot fire anything late.
// this.effects lists what just happened for the page to answer with a sound or a light:
// 'order' an order was taken, 'pay' a table paid, 'tip' it left a tip, 'clear' dishes were taken off a table,
// 'ready' a drink or a dish is ready at its station ('bar' or 'kitchen').
export class Game{
// options.random replaces Math.random (tests), options.balance overrides single BALANCE values.
constructor(tutorial=false,{random=Math.random,balance={}}={}){Object.assign(this,{tutorial,random,rules:{...BALANCE,...balance},time:0,phase:'playing',paused:false,nextArrival:0,closed:false,serial:0,queue:[],items:[],panel:false,message:'Klepněte na stůl a přijměte objednávku.',effects:[],sink:{calling:false,since:0},tables:TABLES.map((t,i)=>({...t,id:i+1,state:'free',party:null,dirty:0})),v:{...START,path:[],target:null,tray:[],dirty:0,action:null},stats:{served:0,tips:0,revenue:0,lost:0,orders:0,items:0}})}
between(min,max){return min+(max-min)*this.random()}
go(kind,id){if(this.paused||this.phase!=='playing'||this.v.action)return;this.panel=false;let t=this.tables.find(t=>t.id===id),p=kind==='table'?{x:t.ax,y:t.ay}:STATIONS[kind];this.v.target={kind,id,party:t?.party?.id};this.v.path=pathfind(this.v,p)}
arrive(){let a=this.v.target;this.v.target=null;if(!a)return;if(a.kind==='pass'){this.panel=true;this.message='Vyberte hotové položky. Na podnose jsou tři místa.';return}if(a.kind==='sink'){if(this.v.dirty)this.v.action={type:'wash',left:1.2};else this.message='Nemáte žádné špinavé nádobí.';return}let t=this.tables[a.id-1];if(t.party?.id!==a.party)return;let type=t.state==='order'?'order':t.state==='waiting'?'deliver':t.state==='pay'?'pay':t.state==='dirty'?'clean':null;if(type)this.v.action={type,id:t.id,party:a.party,left:type==='deliver'?.5:1};else this.message='Hosté si zatím vybírají nebo jedí.'}
complete(a){
    if(a.type==='wash'){this.v.dirty=0;this.message='Nádobí je umyté.';if(this.tutorial&&this.stats.served)this.tutorialDone=true;return}
    let t=this.tables[a.id-1],p=t.party;
    if(p?.id!==a.party)return;
    if(a.type==='order'&&t.state==='order'){
        t.state='waiting';
        p.deadline=this.time+this.items.filter(i=>OPEN.includes(i.state)).reduce((s,i)=>s+i.left,0)+40;
        // Every item remembers when its order was taken: the barman's patience is counted per order.
        p.items=p.types.map(type=>{let i={id:++this.serial,type,party:p.id,table:t.id,left:MENU[type].time,state:'queued',accepted:this.time};this.items.push(i);return i});
        this.effects.push({type:'order'});
        this.message='Bar připravuje nápoje i jídlo.';
    }
    if(a.type==='deliver'&&t.state==='waiting'){
        let mine=this.v.tray.filter(i=>i.party===p.id);
        if(!mine.length)this.message='Na podnose není objednávka pro tento stůl.';
        // The bill grows item by item, so nothing is ever charged twice.
        for(let i of mine){i.state='delivered';p.bill+=MENU[i.type].price;this.stats.items++}
        this.v.tray=this.v.tray.filter(i=>!mine.includes(i));
        if(p.items.every(i=>i.state==='delivered')){
            let food=p.types.includes('burger');
            this.stats.orders++;p.ate=p.ate||food;p.consume=food?this.rules.eatSeconds:this.rules.drinkSeconds;
            t.state='eating';p.since=this.time;
        }
    }
    if(a.type==='pay'&&t.state==='pay'){
        this.stats.revenue+=p.bill;
        let gratuity=Math.round(p.bill*.15*p.s/100);
        this.stats.tips+=gratuity;
        this.effects.push({type:'pay'});
        if(gratuity>0)this.effects.push({type:'tip'});
        // One visit is one served table, however many rounds it ordered.
        this.stats.served++;
        t.dirty=Math.min(this.rules.trayCapacity,p.size);t.party=null;t.state='dirty';
        this.message='Účet je zaplacený. Teď skliďte nádobí.';
    }
    if(a.type==='clean'&&t.state==='dirty'){
        if(this.v.tray.length){this.message='Nejprve rozneste jídlo a nápoje.';return}
        let n=Math.min(this.rules.trayCapacity-this.v.dirty,t.dirty);
        this.v.dirty+=n;t.dirty-=n;
        if(n)this.effects.push({type:'clear'});
        if(!t.dirty)t.state='free';
        this.message='Odneste špinavé nádobí do myčky.';
    }
}
// Taking an item at the pass. The panel closes by itself once nothing more can be taken.
load(id){let i=this.items.find(i=>i.id===id);if(this.panel&&!this.paused&&this.phase==='playing'&&i?.state==='ready'&&!this.v.dirty&&this.v.tray.length<this.rules.trayCapacity){i.state='tray';this.v.tray.push(i);if(this.v.tray.length>=this.rules.trayCapacity||!this.items.some(i=>i.state==='ready')){this.panel=false;this.message='Doneste objednávku hostům.'}}}
unload(id){if(!this.panel||this.paused)return;let i=this.v.tray.find(i=>i.id===id);if(i){i.state='ready';i.accepted=this.time;this.v.tray=this.v.tray.filter(j=>j!==i)}}
cancel(p){for(let i of this.items)if(i.party===p.id&&i.state!=='delivered')i.state='cancelled';this.v.tray=this.v.tray.filter(i=>i.party!==p.id)}
// Guests who never got their first order walk out.
leave(t){this.stats.lost++;this.cancel(t.party);t.party=null;t.state='dirty';t.dirty=1}
// Guests who gave up on a repeat order stay for the bill: they pay what they had, without a tip.
giveUp(t){this.cancel(t.party);t.state='pay';t.party.since=this.time;this.message=`Stůl ${t.id} už nechce čekat a chce platit.`}
// Seconds the oldest open order has been with the barman, counted from the moment it was taken
// until its last item leaves the pass. Each item carries its own order time.
romanDelay(){return this.items.reduce((max,i)=>[...OPEN,'ready'].includes(i.state)?Math.max(max,this.time-i.accepted):max,0)}
// The counter shows five ready orders; every other ready order keeps its state in this.items.
counter(){return this.items.filter(i=>i.state==='ready').slice(0,this.rules.counterSlots)}
left(){return this.rules.shiftSeconds-this.time}
backlog(station){return this.items.reduce((s,i)=>MENU[i.type].station===station&&OPEN.includes(i.state)?s+i.left:s,0)}
// Seconds from the moment guests ask for these items until they have paid:
// taking the order, both stations with their current queues, trips with the tray, eating, the bill,
// plus what the waiter already has to do elsewhere.
// calm = the same with an empty bar and a free waiter: the quickest this order could ever be.
estimate(types,calm=false){
    let r=this.rules,step=r.stepSeconds;
    let prep=Math.max(...['bar','kitchen'].map(s=>{let mine=types.filter(k=>MENU[k].station===s);return mine.length?(calm?0:this.backlog(s))+mine.reduce((a,k)=>a+MENU[k].time,0):0}));
    let errands=calm?0:this.tables.filter(t=>['order','pay'].includes(t.state)).length+Math.ceil(this.items.filter(i=>i.state==='ready').length/r.trayCapacity);
    let trips=Math.ceil(types.length/r.trayCapacity);
    return step+prep+trips*step*1.5+(types.includes('burger')?r.eatSeconds:r.drinkSeconds)+step+errands*step/2;
}
fits(types,wait=0,calm=false){return this.tutorial||wait+this.estimate(types,calm)+this.rules.closingReserve<=this.left()}
// What a party asks for in its current round, trimmed until it can be finished before closing:
// first the food goes, then espresso becomes the quicker beer, then the round shrinks. null = no time for anything.
compose(p){
    if(this.tutorial)return ['coffee'];
    let r=this.rules,types;
    if(!p.round){
        // First round: a drink for everyone, burgers for some.
        types=Array.from({length:p.size},()=>this.random()<.6?'beer':'coffee');
        let room=Math.max(0,Math.min(p.size,r.orderItemsMax-p.size)),burgers=Math.floor(this.random()*(room+1));
        for(let i=0;i<burgers;i++)types.push('burger');
    }else{
        // Later rounds: another drink, more often espresso after food and in the last round; rarely a late burger.
        let coffee=(p.ate?.55:.3)+(p.round>1?.2:0),n=1+Math.floor(this.random()*p.size);
        types=Array.from({length:n},()=>this.random()<coffee?'coffee':'beer');
        if(!p.ate&&this.random()<.15)types[0]='burger';
    }
    let least=p.round?1:p.size;
    while(!this.fits(types)){
        let i=types.indexOf('burger');
        if(i>=0){if(types.length>least)types.splice(i,1);else types[i]='beer';continue}
        i=types.indexOf('coffee');
        if(i>=0){types[i]='beer';continue}
        if(types.length>least){types.pop();continue}
        return null;
    }
    return types;
}
// 1 = guests follow their own plan. Lower while others wait for a table or the target tables are slipping away.
reorderFactor(){
    let r=this.rules,f=1;
    if(this.queue.length)f*=r.reorderWhenQueue;
    if(this.stats.served<r.targetTables&&this.stats.served+1<r.targetTables*this.time/r.shiftSeconds)f*=r.reorderWhenBehind;
    return f;
}
party(){
    let r=this.rules,planned=r.ordersMin;
    if(planned<r.ordersMax&&this.random()<r.secondOrderChance)planned++;
    if(planned>=2&&planned<r.ordersMax&&this.random()<r.thirdOrderChance)planned++;
    return {id:++this.serial,size:0,s:100,since:this.time,planned:this.tutorial?1:planned,round:0,types:[],items:[],bill:0,ate:false};
}
arrivals(){
    let r=this.rules;
    if(this.tutorial){if(!this.serial)this.queue.push(this.party());return}
    this.queue=this.queue.filter(p=>{if(this.time-p.since>r.queuePatience){this.stats.lost++;return false}return true});
    if(this.closed)return;
    // New guests stop coming only when even the quickest round could no longer be finished.
    // Whoever still stands at the door then goes home; that is not held against the waiter.
    let quickest=Array(r.guestsMin).fill('beer');
    if(!this.fits(quickest,r.choosingSeconds,true)){this.closed=true;this.queue=[];return}
    // A busy bar or waiter only postpones the next party; it does not end the arrivals.
    if(this.time<this.nextArrival||!this.fits(quickest,r.choosingSeconds))return;
    let free=this.tables.filter(t=>t.state==='free').length;
    if(this.queue.length<r.queueLimit&&this.queue.length<=free){
        this.queue.push(this.party());
        this.nextArrival=this.time+this.between(r.arrivalIntervalMin,r.arrivalIntervalMax)*(free>=2?.6:free===1?1:1.4)*(this.left()<r.lastCallSeconds?r.lastCallArrivalFactor:1);
    }else this.nextArrival=this.time+1;
}
visit(t,dt){
    let r=this.rules,p=t.party;
    if(t.state==='free'&&this.queue.length){
        p=t.party=this.queue.shift();
        p.size=r.guestsMin+Math.floor(this.random()*(Math.min(r.guestsMax,t.seats)-r.guestsMin+1));
        p.since=this.time;t.state='choosing';
    }
    if(!p)return;
    let waited=this.time-p.since;
    if(t.state==='choosing'&&waited>=r.choosingSeconds){p.types=this.compose(p)||Array(p.size).fill('beer');t.state='order';p.since=this.time}
    else if(t.state==='eating'&&waited>=p.consume){
        // Another round only if the party planned one, the hall can afford it and there is time for it.
        let factor=this.reorderFactor(),gap=this.left()<90?r.reorderDelayMin:this.between(r.reorderDelayMin,r.reorderDelayMax)*(factor<1?.5:1);
        // During the last call a party that could still order usually does, so the hall stays lively to the end.
        let lastCall=this.left()<r.lastCallSeconds&&p.round+1<r.ordersMax&&this.random()<r.lastCallReorderChance;
        let more=(p.round+1<p.planned||lastCall)&&this.random()<factor&&this.fits(['beer'],gap);
        t.state=more?'linger':'pay';p.since=this.time;p.until=this.time+gap;
    }else if(t.state==='linger'&&this.time>=p.until){
        p.round++;
        let types=this.compose(p);
        if(types){p.types=types;t.state='order'}else{p.round--;t.state='pay'}
        p.since=this.time;
    }
    if(!this.tutorial&&((['order','pay'].includes(t.state)&&this.time-p.since>r.patienceGrace)||(t.state==='waiting'&&this.time>p.deadline))){
        p.s=Math.max(0,p.s-dt*r.moodDropPerSecond);
        if(!p.s&&t.state!=='pay'){if(p.round)this.giveUp(t);else this.leave(t)}
    }
}
tick(dt){
    if(this.paused||this.phase!=='playing')return;
    this.time+=dt;
    if(!this.tutorial&&this.time>=this.rules.shiftSeconds){this.time=this.rules.shiftSeconds;this.phase='result';this.panel=false;this.call(false);return}
    this.arrivals();
    for(let t of this.tables)this.visit(t,dt);
    for(let station of ['bar','kitchen']){let i=this.items.find(i=>MENU[i.type].station===station&&OPEN.includes(i.state));if(i){i.state='preparing';i.left-=dt;if(i.left<=0){i.state='ready';this.effects.push({type:'ready',station})}}}
    if(this.v.action){this.v.action.left-=dt;if(this.v.action.left<=0){this.complete(this.v.action);this.v.action=null}}
    else {let distance=dt*100;while(this.v.path.length&&distance>0){let p=this.v.path[0],dx=p.x-this.v.x,dy=p.y-this.v.y,d=Math.hypot(dx,dy);if(d<=distance){this.v.x=p.x;this.v.y=p.y;distance-=d;this.v.path.shift()}else{this.v.x+=dx/d*distance;this.v.y+=dy/d*distance;distance=0}}if(!this.v.path.length&&this.v.target)this.arrive()}
    // The dishwasher calls for the dishes from the moment Vašek starts clearing a table until he has handed them all over.
    this.call(this.v.dirty>0||this.v.action?.type==='clean');
}
// How much of a party's wait for the waiter is over: 0 when they have just asked for him (to order or to pay),
// 1 when their patience ends. The wait is the grace time and then the mood running down.
waitShare(t){let p=t.party,r=this.rules;if(!p||!['order','pay'].includes(t.state))return 0;let waited=this.time-p.since,left=Math.max(0,r.patienceGrace-waited)+p.s/r.moodDropPerSecond;return waited+left>0?waited/(waited+left):1}
// They wave at him only once it is plain that he has not been to them for long.
waving(t){return this.waitShare(t)>=this.rules.waveAfterShare}
// One state for the whole sink, so clearing several tables never starts a second call.
call(calling){if(this.sink.calling!==calling)this.sink={calling,since:this.time}}
result(){let r=this.rules,unfinished=this.tables.filter(t=>t.party).length,enough=this.stats.served>=r.targetTables;return {...this.stats,unfinished,target:r.targetTables,stars:(enough?1:0)+(this.stats.tips>=r.tipStar?1:0)+(enough&&!this.stats.lost?1:0)}}
}
