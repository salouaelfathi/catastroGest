// Algorithms: Dijkstra, VRP (H*), TSP, calcStocks

class MinHeap {
  constructor() { this.h = []; }
  push(node, p) { this.h.push({node,p}); this._up(this.h.length-1); }
  pop() {
    const m = this.h[0]; const l = this.h.pop();
    if (this.h.length) { this.h[0]=l; this._dn(0); }
    return m;
  }
  empty() { return !this.h.length; }
  _up(i) { while(i>0){const p=((i-1)/2)|0; if(this.h[p].p<=this.h[i].p)break; [this.h[p],this.h[i]]=[this.h[i],this.h[p]]; i=p;} }
  _dn(i) { const n=this.h.length; while(true){let m=i,l=2*i+1,r=2*i+2; if(l<n&&this.h[l].p<this.h[m].p)m=l; if(r<n&&this.h[r].p<this.h[m].p)m=r; if(m===i)break; [this.h[m],this.h[i]]=[this.h[i],this.h[m]]; i=m;} }
}

function dijkstra(graph, src) {
  const dist={}, prev={};
  for(const n of Object.keys(graph)){dist[n]=Infinity;prev[n]=null;}
  dist[src]=0;
  const q=new MinHeap(); q.push(src,0); const vis=new Set();
  while(!q.empty()){
    const {node:u}=q.pop();
    if(vis.has(u))continue; vis.add(u);
    for(const {to:v,w} of (graph[u]||[])){
      if(dist[u]+w<dist[v]){dist[v]=dist[u]+w;prev[v]=u;q.push(v,dist[v]);}
    }
  }
  return {dist,prev};
}

function buildPath(prev,t){const p=[];let c=t;while(c!==null){p.unshift(c);c=prev[c];}return p;}

function dist_km(la1,ln1,la2,ln2){
  const R=6371,d1=(la2-la1)*Math.PI/180,d2=(ln2-ln1)*Math.PI/180;
  const a=Math.sin(d1/2)**2+Math.cos(la1*Math.PI/180)*Math.cos(la2*Math.PI/180)*Math.sin(d2/2)**2;
  return R*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));
}

// Stocks calculation (Eq 9.3-9.21)
function calcStocks(pop,tau_exp,tau_vuln,d,q_eau=15,tau_dep=0.30,tau_bles=0.15,tau_grav=0.05){
  const Pv=Math.round(pop*tau_exp*tau_vuln);
  const eau=Math.round(Pv*q_eau*d*1.20);
  const alim=Math.round(Pv*2.1*d/1000*1.25*10)/10;
  const tentes=Math.ceil(Pv*tau_dep/6);
  const kits=Math.ceil(Pv*tau_bles/100);
  const amb=Math.ceil(Pv*tau_grav/500);
  const s_ent=Math.round((alim*2+eau/1000+Pv*0.002)/5*1.35);
  return {Pv,eau_L:eau,alim_t:alim,tentes,kits,amb,s_entrepot:s_ent};
}

// H* — best hospital (VRP Eq 10.8)
function hstar(plat,plng,hopitaux){
  let best=null,bScore=Infinity;
  for(const h of hopitaux){
    const dispo=h.lits_total-h.lits_occupe;
    if(dispo<=0)continue;
    const rho=h.lits_occupe/h.lits_total;
    const d=dist_km(plat,plng,h.lat||32.3,h.lng||-6.35);
    const score=d*(1+rho);
    if(score<bScore){bScore=score;best={...h,eta_min:Math.round(d/0.667),score:Math.round(score*10)/10,rho:Math.round(rho*100)/100};}
  }
  return best;
}

// E* — best enclos (TSP Eq 10.11)
function etoile(dlat,dlng,enclos,nb_tetes,lambda=0.0001){
  let best=null,bScore=Infinity;
  const COORDS={1:[32.337,-6.350],2:[31.970,-6.570],4:[32.883,-6.917],5:[32.933,-5.683]};
  for(const e of enclos){
    const dispo=e.capacite-e.occupe;
    if(dispo<nb_tetes)continue;
    const [elat,elng]=COORDS[e.province_id]||[32.0,-6.5];
    const d=dist_km(dlat,dlng,elat,elng);
    const score=d+lambda*Math.abs(dispo-nb_tetes);
    if(score<bScore){bScore=score;best={...e,distance_km:Math.round(d*10)/10,score:Math.round(score*100)/100};}
  }
  return best;
}

// TSP nearest-neighbor
function solveTSP(douars,enclos){
  const RHO=2.3; let cur={lat:32.337,lng:-6.350};
  const rem=[...douars]; const tour=[]; let totalDist=0;
  while(rem.length){
    let ni=-1,nd=Infinity;
    for(let i=0;i<rem.length;i++){const d=dist_km(cur.lat,cur.lng,rem[i].lat,rem[i].lng);if(d<nd){nd=d;ni=i;}}
    const douar=rem.splice(ni,1)[0];
    const nb=Math.round((douar.pv||0)*RHO);
    const E=etoile(douar.lat,douar.lng,enclos,nb);
    totalDist+=nd;
    tour.push({etape:tour.length+1,douar:douar.nom,pv:douar.pv||0,nb_tetes:nb,
      enclos:E?E.nom:'Aucun disponible',enclos_id:E?E.id:null,
      distance_km:Math.round(nd*10)/10,statut:'planifie'});
    cur=douar;
  }
  return {tour,total_km:Math.round(totalDist*10)/10};
}

// Simple Dijkstra on the regional road network
const ROAD_GRAPH = {
  'Depot_BM':    [{to:'BM_Centre',w:4},{to:'Fquih',w:32}],
  'BM_Centre':   [{to:'Depot_BM',w:4},{to:'Azilal',w:58},{to:'Khouribga',w:68}],
  'Azilal':      [{to:'BM_Centre',w:58},{to:'Z_AitHamza',w:22},{to:'Z_Tizi',w:34},{to:'Khenifra',w:95}],
  'Z_AitHamza':  [{to:'Azilal',w:22},{to:'Z_Agoudi',w:14}],
  'Z_Tizi':      [{to:'Azilal',w:34},{to:'Z_Agoudi',w:20}],
  'Z_Agoudi':    [{to:'Z_AitHamza',w:14},{to:'Z_Tizi',w:20}],
  'Fquih':       [{to:'Depot_BM',w:32},{to:'BM_Centre',w:30}],
  'Khouribga':   [{to:'BM_Centre',w:68}],
  'Khenifra':    [{to:'Azilal',w:95}],
};

function solveRoutes(depot,zones){
  const {dist,prev}=dijkstra(ROAD_GRAPH,depot||'Depot_BM');
  return (zones||['Z_AitHamza','Z_Tizi','Z_Agoudi']).map(z=>({
    zone:z, chemin:buildPath(prev,z),
    cout:dist[z]===Infinity?null:Math.round(dist[z]*10)/10,
    ok:dist[z]!==Infinity
  }));
}

module.exports={calcStocks,hstar,etoile,solveTSP,solveRoutes,dist_km};
