// ── API client ────────────────────────────────────────────────
const API = {
  async get(p) { const r=await fetch('/api'+p); if(!r.ok)throw new Error(await r.text()); return r.json(); },
  async post(p,b){ const r=await fetch('/api'+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}); if(!r.ok)throw new Error(await r.text()); return r.json(); },
  async put(p,b){ const r=await fetch('/api'+p,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}); if(!r.ok)throw new Error(await r.text()); return r.json(); }
};

// ── UI helpers ────────────────────────────────────────────────
const $ = id => document.getElementById(id);
const fmt = n => n==null?'—':Number(n).toLocaleString('fr-FR');

function chip(t,cls){ return `<span class="chip ${cls}">${t}</span>`; }
function chipEtat(e){ return e==='critique'?chip('CRITIQUE','ch-red'):e==='grave'?chip('GRAVE','ch-amber'):e==='stable'?chip('STABLE','ch-green'):chip(e,'ch-gray'); }
function chipStatut(s){
  const m={active:'ch-red',terminee:'ch-gray',suspendue:'ch-amber',en_attente:'ch-gray',en_route:'ch-amber',arrive:'ch-blue',soigne:'ch-green',planifie:'ch-gray',en_cours:'ch-amber',livre:'ch-green'};
  const l={active:'Active',terminee:'Terminée',suspendue:'Suspendue',en_attente:'En attente',en_route:'En route',arrive:'Arrivé',soigne:'Soigné',planifie:'Planifié',en_cours:'En cours',livre:'Livré'};
  return chip(l[s]||s,m[s]||'ch-gray');
}
function chipType(t){
  const m={inondation:'ch-blue',seisme:'ch-red',feu:'ch-amber',epidemie:'ch-teal',chaleur:'ch-amber',froid:'ch-gray'};
  const l={inondation:'Inondation',seisme:'Séisme',feu:'Feu de forêt',epidemie:'Épidémie',chaleur:'Chaleur extrême',froid:'Froid / Neige'};
  return chip(l[t]||t,m[t]||'ch-gray');
}
function pb(val,color){
  const w=Math.min(100,Math.max(0,+val||0));
  const c=color||(w<40?'#C0392B':w<70?'#B85C00':'#2A7A4B');
  return `<div class="pb-wrap"><div class="pb-fill" style="width:${w}%;background:${c}"></div></div>`;
}
function toast(msg,type='info'){
  const t=document.createElement('div');
  t.className=`toast ${type}`;t.textContent=msg;
  document.body.appendChild(t);setTimeout(()=>t.remove(),3000);
}
function loading(el){ el.innerHTML='<div class="spinner-wrap"><div class="spinner"></div></div>'; }

// ── Router ─────────────────────────────────────────────────────
const TITLES={dashboard:'Tableau de bord',catastrophes:'Catastrophes',stocks:'Stocks & Entrepôts',routes:'Optimisation des Routes',medical:'Évacuation Médicale',betail:'Sécurité Bétail',alertes:'Alertes',stats:'Statistiques'};
let _page='';

function goTo(page){
  if(_page===page)return;
  _page=page;
  document.querySelectorAll('.nav-btn').forEach(b=>b.classList.toggle('active',b.dataset.page===page));
  $('page-title').textContent=TITLES[page]||page;
  const body=$('page-body');
  loading(body);
  PAGES[page]?.(body);
  document.getElementById('sidebar').classList.remove('open');
}

// ── Badge refresh ──────────────────────────────────────────────
async function refreshBadges(){
  try{
    const d=await API.get('/dashboard');
    const nc=d.cats?.length||0, nb=(d.bl_stats?.critique||0)+(d.bl_stats?.grave||0), na=d.alertes_count||0;
    $('nb-cat').textContent=nc; $('nb-bles').textContent=nb; $('nb-alert').textContent=na;
    const tag=$('status-tag'),lbl=$('status-label');
    if(nc>0){tag.className='status-tag crit';lbl.textContent=nc+' catastrophe'+(nc>1?'s':'')+' active'+(nc>1?'s':'');}
    else{tag.className='status-tag ok';lbl.textContent='Situation normale';}
    const sa=$('sidebar-alert'),st=$('sa-text');
    if(nc>0&&d.cats[0]){sa.style.display='block';st.textContent=`Alerte Niv.${d.cats[0].niveau} — ${d.cats[0].type} · ${d.cats[0].province_nom||''}`;
    }else sa.style.display='none';
  }catch(e){}
}

// ══════════════════════════════════════════════════════════════
// PAGES
// ══════════════════════════════════════════════════════════════
const PAGES = {};

// ── DASHBOARD ────────────────────────────────────────────────
PAGES.dashboard = async el => {
  try{
    const d=await API.get('/dashboard');
    const {cats,total_pv,bl_stats,alertes,entrepots,enclos}=d;
    const bT=(bl_stats.critique||0)+(bl_stats.grave||0)+(bl_stats.stable||0);
    const pe=entrepots.length?Math.round(entrepots.reduce((s,e)=>s+(+e.pe||0),0)/entrepots.length):0;

    el.innerHTML=`
${alertes.slice(0,2).map(a=>`
<div class="alert-strip ${a.niveau==='critique'?'crit':a.niveau==='warning'?'warn':'info'}">
  <span class="as-dot"></span>
  <div class="as-text"><strong>${(a.type||'').replace(/_/g,' ').toUpperCase()}</strong> — ${a.message}</div>
  <span class="as-time">${(a.created_at||'').slice(11,16)}</span>
</div>`).join('')}

<div class="kpi-grid">
  <div class="kpi ${cats.length>0?'red':'green'}">
    <div class="kpi-label">Catastrophes actives</div>
    <div class="kpi-value">${cats.length}</div>
    <div class="kpi-sub">Niveaux : ${cats.map(c=>c.niveau).join(', ')||'—'}</div>
  </div>
  <div class="kpi blue">
    <div class="kpi-label">Population vulnérable (Pv)</div>
    <div class="kpi-value">${fmt(total_pv)}</div>
    <div class="kpi-sub">Somme par catastrophe active</div>
  </div>
  <div class="kpi ${(bl_stats.critique||0)>0?'red':'amber'}">
    <div class="kpi-label">Blessés actifs</div>
    <div class="kpi-value">${fmt(bT)}</div>
    <div class="kpi-sub">${bl_stats.critique||0} critique · ${bl_stats.grave||0} grave</div>
  </div>
  <div class="kpi teal">
    <div class="kpi-label">Stock eau moyen</div>
    <div class="kpi-value">${pe}%</div>
    <div class="kpi-sub">5 entrepôts provinciaux</div>
  </div>
</div>

<div class="g2">
  <div class="card">
    <div class="card-hd">
      <div class="card-title"><span class="card-dot" style="background:var(--red)"></span>Catastrophes en cours</div>
      <span class="card-action" onclick="goTo('catastrophes')">Tout voir →</span>
    </div>
    ${cats.length===0?'<div class="empty">Aucune catastrophe active</div>':`
    <div class="table-wrap"><table>
      <thead><tr><th>Type</th><th>Province</th><th>Niveau</th><th>Pv estimé</th><th>Depuis</th></tr></thead>
      <tbody>${cats.map(c=>`<tr>
        <td>${chipType(c.type)}</td>
        <td class="td-main">${c.province_nom||'—'}</td>
        <td><strong>${c.niveau}</strong></td>
        <td class="mono">${fmt(c.pv_estime)}</td>
        <td style="color:var(--faint);font-size:11px">${(c.created_at||'').slice(0,10)}</td>
      </tr>`).join('')}</tbody>
    </table></div>`}
    <div class="btn-row"><button class="btn btn-red" onclick="goTo('catastrophes')">+ Déclarer</button></div>
  </div>

  <div class="card">
    <div class="card-hd">
      <div class="card-title"><span class="card-dot" style="background:var(--navy)"></span>Activité récente</div>
    </div>
    <div class="timeline">
      ${alertes.slice(0,5).map((a,i)=>`
      <div class="tl-item">
        <div class="tl-col">
          <div class="tl-dot" style="background:${a.niveau==='critique'?'var(--red)':a.niveau==='warning'?'var(--amber)':'var(--blue)'}"></div>
          ${i<4?'<div class="tl-line"></div>':''}
        </div>
        <div class="tl-body">
          <div class="tl-t">${a.message.slice(0,60)}${a.message.length>60?'…':''}</div>
          <div class="tl-s">${(a.created_at||'').slice(0,16).replace('T',' ')}</div>
        </div>
      </div>`).join('')}
      ${alertes.length===0?'<div class="empty">Aucune activité</div>':''}
    </div>
  </div>
</div>

<div class="g3">
  <div class="card">
    <div class="card-hd"><div class="card-title"><span class="card-dot" style="background:var(--blue)"></span>Stocks — eau potable</div></div>
    ${entrepots.map(e=>`
      <div style="margin-bottom:10px">
        <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:2px">
          <span style="font-weight:500">${e.pn}</span>
          <span class="mono" style="color:${(+e.pe||0)<50?'var(--red)':(+e.pe||0)<75?'var(--amber)':'var(--green)'}">${e.pe||0}%</span>
        </div>
        ${pb(e.pe||0)}
      </div>`).join('')}
    <div class="btn-row"><button class="btn btn-ghost btn-sm" onclick="goTo('stocks')">Détail stocks →</button></div>
  </div>

  <div class="card">
    <div class="card-hd"><div class="card-title"><span class="card-dot" style="background:var(--red)"></span>Triage blessés</div></div>
    <div class="triage-row">
      <div class="triage-box crit"><div class="triage-n">${bl_stats.critique||0}</div><div class="triage-lbl">Critique</div><div class="triage-sub">≤ 45 min</div></div>
      <div class="triage-box grave"><div class="triage-n">${bl_stats.grave||0}</div><div class="triage-lbl">Grave</div><div class="triage-sub">≤ 90 min</div></div>
      <div class="triage-box stable"><div class="triage-n">${bl_stats.stable||0}</div><div class="triage-lbl">Stable</div><div class="triage-sub">Attente</div></div>
    </div>
    <button class="btn btn-red btn-sm" onclick="goTo('medical')">Gérer l'évacuation →</button>
  </div>

  <div class="card">
    <div class="card-hd"><div class="card-title"><span class="card-dot" style="background:var(--teal)"></span>Enclos bétail</div></div>
    ${enclos.map(e=>`
      <div style="margin-bottom:9px">
        <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:2px">
          <span style="font-weight:500">${e.nom.replace(/Enclos /,'')}</span>
          <span class="mono" style="color:${(+e.pct||0)>85?'var(--red)':'var(--green)'}">${e.pct||0}%</span>
        </div>
        <div style="font-size:10.5px;color:var(--faint)">${fmt(e.dispo)} places dispo.</div>
        ${pb(e.pct||0)}
      </div>`).join('')}
  </div>
</div>`;
  }catch(e){el.innerHTML=`<div class="alert-strip crit"><span class="as-dot"></span><div class="as-text">Erreur : ${e.message}</div></div>`;}
};

// ── CATASTROPHES ─────────────────────────────────────────────
PAGES.catastrophes = async el => {
  const [cats,provs]=await Promise.all([API.get('/catastrophes'),API.get('/provinces')]);
  el.innerHTML=`
<div class="g2 mb14">
<div class="card">
  <div class="card-hd"><div class="card-title"><span class="card-dot" style="background:var(--red)"></span>Déclarer une catastrophe</div></div>
  <div class="form-grid" style="margin-bottom:10px">
    <div class="field"><label>Type</label>
      <select id="c-type">
        <option value="inondation">Inondation / Crue</option>
        <option value="seisme">Séisme</option>
        <option value="feu">Feu de forêt</option>
        <option value="epidemie">Épidémie</option>
        <option value="chaleur">Chaleur extrême</option>
        <option value="froid">Froid / Neige</option>
      </select>
    </div>
    <div class="field"><label>Province</label>
      <select id="c-prov">${provs.map(p=>`<option value="${p.id}">${p.nom}</option>`).join('')}</select>
    </div>
    <div class="field"><label>Niveau (1 – 3)</label>
      <select id="c-niv"><option>1</option><option selected>2</option><option>3</option></select>
    </div>
    <div class="field"><label>Description</label>
      <input id="c-desc" placeholder="Détails…"/>
    </div>
  </div>
  <div class="btn-row">
    <button class="btn btn-red" onclick="createCat()">Déclarer</button>
  </div>
  <div id="c-result"></div>
</div>

<div class="card">
  <div class="card-hd"><div class="card-title"><span class="card-dot" style="background:var(--navy)"></span>Paramètres par défaut (SPHERE / ANPEC)</div></div>
  <div class="table-wrap"><table>
    <thead><tr><th>Type</th><th>τ_exp</th><th>τ_vuln</th><th>Durée</th><th>q_eau (L/j)</th></tr></thead>
    <tbody>
      ${[['inondation',0.35,0.28,7,15],['seisme',0.60,0.30,15,15],['feu',0.25,0.20,3,15],['epidemie',0.80,0.35,21,15],['chaleur',0.45,0.32,5,28],['froid',0.30,0.40,14,15]]
        .map(([t,...v])=>`<tr><td>${chipType(t)}</td>${v.map(x=>`<td class="mono">${x}</td>`).join('')}</tr>`).join('')}
    </tbody>
  </table></div>
</div>
</div>

<div class="card">
  <div class="card-hd"><div class="card-title"><span class="card-dot" style="background:var(--navy)"></span>Historique</div></div>
  <div class="table-wrap"><table>
    <thead><tr><th>#</th><th>Type</th><th>Province</th><th>Niv.</th><th>Pv estimé</th><th>Date</th><th>Statut</th><th></th></tr></thead>
    <tbody>${cats.map(c=>`<tr>
      <td style="color:var(--faint);font-size:11px">${c.id}</td>
      <td>${chipType(c.type)}</td>
      <td class="td-main">${c.pn||'—'}</td>
      <td><strong>${c.niveau}</strong></td>
      <td class="mono">${fmt(c.pv_estime)}</td>
      <td style="font-size:11px;color:var(--faint)">${(c.created_at||'').slice(0,10)}</td>
      <td>${chipStatut(c.statut)}</td>
      <td>${c.statut==='active'?`<button class="btn btn-ghost btn-sm" onclick="clotureCat(${c.id})">Clôturer</button>`:'—'}</td>
    </tr>`).join('')}</tbody>
  </table></div>
</div>`;

  window.createCat=async()=>{
    try{
      const r=await API.post('/catastrophes',{type:$('c-type').value,province_id:$('c-prov').value,niveau:$('c-niv').value,description:$('c-desc').value});
      $('c-result').innerHTML=`<div class="result-panel blue" style="margin-top:10px"><div class="rp-title">Catastrophe créée</div><div class="rp-grid"><span class="rp-key">Pv calculé</span><span class="rp-val">${fmt(r.pv)} pers.</span><span class="rp-key">ID</span><span class="rp-val">#${r.id}</span></div></div>`;
      toast('Catastrophe déclarée','success'); refreshBadges();
    }catch(e){toast(e.message,'error');}
  };
  window.clotureCat=async id=>{
    await API.put(`/catastrophes/${id}/cloturer`,{});
    toast('Clôturée','success'); refreshBadges(); PAGES.catastrophes(el);
  };
};

// ── STOCKS ───────────────────────────────────────────────────
PAGES.stocks = async el => {
  const [ents,provs]=await Promise.all([API.get('/stocks/entrepots'),API.get('/provinces')]);
  el.innerHTML=`
<div class="g2 mb14">
<div class="card">
  <div class="card-hd"><div class="card-title"><span class="card-dot" style="background:var(--blue)"></span>Calculateur de besoins</div></div>
  <div class="form-grid" style="margin-bottom:10px">
    <div class="field"><label>Province</label>
      <select id="s-prov">${provs.map(p=>`<option value="${p.id}">${p.nom}</option>`).join('')}</select>
    </div>
    <div class="field"><label>Type de catastrophe</label>
      <select id="s-type">
        <option value="inondation">Inondation</option><option value="seisme">Séisme</option>
        <option value="feu">Feu de forêt</option><option value="epidemie">Épidémie</option>
        <option value="chaleur">Chaleur extrême</option><option value="froid">Froid / Neige</option>
      </select>
    </div>
  </div>
  <div class="btn-row"><button class="btn btn-blue" onclick="calcS()">Calculer</button></div>
  <div id="s-result"></div>
</div>

<div class="card">
  <div class="card-hd"><div class="card-title"><span class="card-dot" style="background:var(--navy)"></span>Normes de référence</div></div>
  <div class="table-wrap"><table>
    <thead><tr><th>Ressource</th><th>Norme</th><th>Coeff. sécurité</th><th>Source</th></tr></thead>
    <tbody>
      <tr><td>Eau potable</td><td class="mono">15 L/j/pers.</td><td class="mono">× 1,20</td><td style="color:var(--faint)">SPHERE 2018</td></tr>
      <tr><td>Eau chaleur</td><td class="mono">28 L/j/pers.</td><td class="mono">× 1,20</td><td style="color:var(--faint)">OMS 2021</td></tr>
      <tr><td>Alimentation</td><td class="mono">2,1 kg/j/pers.</td><td class="mono">× 1,25</td><td style="color:var(--faint)">FAO/PAM 2019</td></tr>
      <tr><td>Tentes</td><td class="mono">6 pers./tente</td><td class="mono">—</td><td style="color:var(--faint)">UNHCR 2022</td></tr>
      <tr><td>Kits médicaux</td><td class="mono">1 kit/100 pers.</td><td class="mono">—</td><td style="color:var(--faint)">ICRC 2020</td></tr>
    </tbody>
  </table></div>
</div>
</div>

<div class="card">
  <div class="card-hd"><div class="card-title"><span class="card-dot" style="background:var(--amber)"></span>État des 5 entrepôts provinciaux</div></div>
  <div class="table-wrap"><table>
    <thead><tr><th>Entrepôt</th><th>Province</th><th>Eau</th><th>Alimentation</th><th>Kits médicaux</th><th>Tentes</th></tr></thead>
    <tbody>${ents.map(e=>`<tr>
      <td class="td-main">${e.nom}</td>
      <td>${e.pn}</td>
      <td><div style="white-space:nowrap"><span class="mono" style="color:${(+e.pe||0)<50?'var(--red)':(+e.pe||0)<70?'var(--amber)':'var(--green)'}">${e.pe||0}%</span> <span style="font-size:10.5px;color:var(--faint)">${fmt(e.eau_litres)}L</span></div>${pb(e.pe||0)}</td>
      <td><div style="white-space:nowrap"><span class="mono" style="color:${(+e.pa||0)<50?'var(--red)':(+e.pa||0)<70?'var(--amber)':'var(--green)'}">${e.pa||0}%</span> <span style="font-size:10.5px;color:var(--faint)">${e.alim_tonnes}t</span></div>${pb(e.pa||0)}</td>
      <td>${pb(e.pk||0)}<span class="mono" style="font-size:10.5px;color:var(--muted)">${e.pk||0}%</span></td>
      <td>${pb(e.pt||0)}<span class="mono" style="font-size:10.5px;color:var(--muted)">${e.pt||0}%</span></td>
    </tr>`).join('')}</tbody>
  </table></div>
</div>`;

  window.calcS=async()=>{
    try{
      const r=await API.get(`/stocks/calc?province_id=${$('s-prov').value}&type=${$('s-type').value}`);
      $('s-result').innerHTML=`<div class="result-panel green" style="margin-top:12px">
        <div class="rp-title">Résultats — ${r.province} · ${r.type} · ${r.d_crise} jours</div>
        <div class="rp-grid">
          <span class="rp-key">Population vulnérable</span><span class="rp-val">${fmt(r.Pv)} pers.</span>
          <span class="rp-key">Eau potable</span><span class="rp-val">${fmt(r.eau_L)} L</span>
          <span class="rp-key">Alimentation</span><span class="rp-val">${r.alim_t} t</span>
          <span class="rp-key">Tentes UNHCR</span><span class="rp-val">${fmt(r.tentes)}</span>
          <span class="rp-key">Kits médicaux</span><span class="rp-val">${fmt(r.kits)}</span>
          <span class="rp-key">Ambulances</span><span class="rp-val">${fmt(r.amb)}</span>
          <span class="rp-key">Surface entrepôt min.</span><span class="rp-val">${fmt(r.s_entrepot)} m²</span>
        </div>
      </div>`;
    }catch(e){toast(e.message,'error');}
  };
};

// ── ROUTES ───────────────────────────────────────────────────
PAGES.routes = async el => {
  el.innerHTML=`
<div class="tabs">
  <button class="tab-btn on" onclick="rTab(this,'dijkstra')">Dijkstra — Stocks</button>
  <button class="tab-btn" onclick="rTab(this,'vrp')">VRP — Blessés</button>
  <button class="tab-btn" onclick="rTab(this,'tsp')">TSP — Bétail</button>
</div>
<div id="rtab-body"></div>`;
  window.rTab=(btn,t)=>{document.querySelectorAll('.tab-btn').forEach(b=>b.classList.toggle('on',b===btn));showRTab(t);};
  showRTab('dijkstra');
};

async function showRTab(t){
  const c=$('rtab-body'); loading(c);
  if(t==='dijkstra'){
    c.innerHTML=`
<div class="card">
  <div class="card-hd"><div class="card-title"><span class="card-dot" style="background:var(--green)"></span>Chemin optimal — Dépôt → Zones sinistrées</div></div>
  <div class="code-block">Graphe G = (V, E, W)  ·  Poids w(u,v) = 0.5·d + 0.3·t + 0.2·r<br>File de priorité Q → relaxation des arêtes → chemin P* minimal</div>
  <div class="btn-row"><button class="btn btn-green" onclick="runD()">Calculer les chemins optimaux</button></div>
  <div id="d-result"></div>
</div>`;
    window.runD=async()=>{
      const r=await API.post('/routes/dijkstra',{zones:['Z_AitHamza','Z_Tizi','Z_Agoudi']});
      $('d-result').innerHTML=`<div class="result-panel green" style="margin-top:12px">
        <div class="rp-title">Résultats Dijkstra — ${r.results.length} zones</div>
        ${r.results.map(res=>`
          <div style="margin-bottom:10px;padding:10px;background:#fff;border-radius:6px;border:1px solid #9FDDB8">
            <div style="font-weight:600;font-size:12px;margin-bottom:6px">${res.zone} ${res.ok?`— Coût total : <span class="mono">${res.cout}</span>`:'— Non atteignable'}</div>
            ${res.ok?`<div class="route-chain">${res.chemin.map((n,i)=>`
              <div class="rc-row"><div class="rc-dot" style="background:${i===0?'var(--green)':i===res.chemin.length-1?'var(--red)':'var(--blue)'}"></div><span>${n}</span></div>
              ${i<res.chemin.length-1?'<div class="rc-line"></div>':''}`).join('')}</div>`:''}
          </div>`).join('')}
      </div>`;
    };
  }
  else if(t==='vrp'){
    const bl=await API.get('/blesses');
    const hops=await API.get('/hopitaux');
    c.innerHTML=`
<div class="g2">
<div class="card">
  <div class="card-hd"><div class="card-title"><span class="card-dot" style="background:var(--red)"></span>Affectation ambulances — H* optimal</div></div>
  <div class="code-block">H* = argmin_j  d(zone, H_j) × (1 + ρ_j)<br>ρ_j = taux occupation hôpital j · priorité πᵢ (critique = 1.0)</div>
  <div class="btn-row"><button class="btn btn-red" onclick="runV()">Recalculer VRP</button></div>
  <div id="v-result"></div>
</div>
<div class="card">
  <div class="card-hd"><div class="card-title"><span class="card-dot" style="background:var(--blue)"></span>Hôpitaux — occupation ρ_j</div></div>
  <div class="table-wrap"><table>
    <thead><tr><th>Hôpital</th><th>Occupation</th><th>Lits dispo</th></tr></thead>
    <tbody>${hops.map(h=>`<tr>
      <td class="td-main">${h.nom}<div class="td-sub">${h.pn}</div></td>
      <td><span class="mono" style="color:${(+h.occ||0)>75?'var(--red)':(+h.occ||0)>50?'var(--amber)':'var(--green)'}">${h.occ||0}%</span>${pb(h.occ||0)}</td>
      <td class="mono" style="color:${(+h.dispo||0)<10?'var(--red)':'var(--green)'}">${h.dispo}</td>
    </tr>`).join('')}</tbody>
  </table></div>
</div>
</div>
<div class="card">
  <div class="card-hd"><div class="card-title"><span class="card-dot" style="background:var(--red)"></span>Blessés actifs</div></div>
  <div class="table-wrap"><table>
    <thead><tr><th>Réf.</th><th>Douar</th><th>Province</th><th>État</th><th>Hôpital H*</th><th>ETA</th><th>Statut</th></tr></thead>
    <tbody>${bl.map(b=>`<tr>
      <td class="mono">${b.ref_patient}</td><td>${b.douar||'—'}</td>
      <td style="font-size:11px">${b.pn||'—'}</td>
      <td>${chipEtat(b.etat)}</td>
      <td>${b.hn||chip('Non assigné','ch-gray')}</td>
      <td class="mono">${b.eta_min?b.eta_min+' min':'—'}</td>
      <td>${chipStatut(b.statut)}</td>
    </tr>`).join('')}</tbody>
  </table></div>
</div>`;
    window.runV=async()=>{
      const r=await API.post('/routes/vrp',{});
      $('v-result').innerHTML=`<div class="result-panel red" style="margin-top:10px">
        <div class="rp-title">${r.total} blessés traités</div>
        <div class="rp-grid">${r.assignments.slice(0,4).map(a=>`<span class="rp-key">${a.patient}</span><span class="rp-val">${a.hopital} · ${a.eta??'?'} min</span>`).join('')}</div>
      </div>`;
      toast('VRP calculé','success');
    };
  }
  else if(t==='tsp'){
    const enc=await API.get('/enclos');
    c.innerHTML=`
<div class="g2">
<div class="card">
  <div class="card-hd"><div class="card-title"><span class="card-dot" style="background:var(--teal)"></span>Tournée bétail — E* optimal</div></div>
  <div class="code-block">E* = argmin_k  d(zone, E_k) + λ·|Cap_k − N_B,i|<br>N_B,i = Pv × 2,3 têtes/pers. (MAMDA) · Heuristique nearest-neighbor</div>
  <div class="btn-row"><button class="btn btn-teal" onclick="runT()">Calculer la tournée TSP</button></div>
  <div id="t-result"></div>
</div>
<div class="card">
  <div class="card-hd"><div class="card-title"><span class="card-dot" style="background:var(--teal)"></span>Enclos disponibles</div></div>
  <div class="table-wrap"><table>
    <thead><tr><th>Enclos</th><th>Type</th><th>Capacité</th><th>Disponible</th><th>%</th></tr></thead>
    <tbody>${enc.map(e=>`<tr>
      <td class="td-main">${e.nom}</td>
      <td style="font-size:11px;color:var(--muted)">${e.type_animal}</td>
      <td class="mono">${fmt(e.capacite)}</td>
      <td class="mono" style="color:${(+e.dispo||0)>0?'var(--green)':'var(--red)'}">${fmt(e.dispo)}</td>
      <td style="min-width:70px">${pb(e.pct||0)}</td>
    </tr>`).join('')}</tbody>
  </table></div>
</div>
</div>`;
    window.runT=async()=>{
      const r=await API.post('/routes/tsp',{});
      $('t-result').innerHTML=`<div class="result-panel" style="margin-top:10px;background:var(--teal-l);border:1px solid #80CBC4">
        <div class="rp-title">Tournée TSP — Distance totale : ${r.total_km} km</div>
        <div class="table-wrap"><table>
          <thead><tr><th>Étape</th><th>Douar</th><th>Têtes</th><th>Enclos E*</th><th>Distance</th></tr></thead>
          <tbody>${r.tour.map(t2=>`<tr>
            <td class="mono">${t2.etape}</td><td>${t2.douar}</td>
            <td class="mono">${fmt(t2.nb_tetes)}</td><td>${t2.enclos}</td>
            <td class="mono">${t2.distance_km} km</td>
          </tr>`).join('')}</tbody>
        </table></div>
      </div>`;
    };
  }
}

// ── MEDICAL ──────────────────────────────────────────────────
PAGES.medical = async el => {
  const [bl,hops,provs]=await Promise.all([API.get('/blesses'),API.get('/hopitaux'),API.get('/provinces')]);
  const crit=bl.filter(b=>b.etat==='critique').length,grave=bl.filter(b=>b.etat==='grave').length,stable=bl.filter(b=>b.etat==='stable').length;
  el.innerHTML=`
<div class="kpi-grid">
  <div class="kpi red"><div class="kpi-label">Critique</div><div class="kpi-value">${crit}</div><div class="kpi-sub">Golden hour ≤ 45 min</div></div>
  <div class="kpi amber"><div class="kpi-label">Grave</div><div class="kpi-value">${grave}</div><div class="kpi-sub">Délai ≤ 90 min</div></div>
  <div class="kpi green"><div class="kpi-label">Stable</div><div class="kpi-value">${stable}</div><div class="kpi-sub">En attente</div></div>
  <div class="kpi blue"><div class="kpi-label">Soignés</div><div class="kpi-value">${bl.filter(b=>b.statut==='soigne').length}</div><div class="kpi-sub">Hospitalisés</div></div>
</div>
<div class="g2 mb14">
<div class="card">
  <div class="card-hd"><div class="card-title"><span class="card-dot" style="background:var(--red)"></span>Enregistrer un blessé</div></div>
  <div class="form-grid" style="margin-bottom:10px">
    <div class="field"><label>Province</label>
      <select id="m-prov" onchange="loadDouarsMed(this.value)">${provs.map(p=>`<option value="${p.id}">${p.nom}</option>`).join('')}</select>
    </div>
    <div class="field"><label>Douar</label>
      <select id="m-douar" onchange="updateDouarInfo()"><option value="">Chargement...</option></select>
    </div>
    <div class="field"><label>État clinique</label>
      <select id="m-etat">
        <option value="critique">CRITIQUE — ≤ 45 min</option>
        <option value="grave">GRAVE — ≤ 90 min</option>
        <option value="stable">STABLE</option>
      </select>
    </div>
    <div class="field"><label>Type de blessure</label>
      <select id="m-type"><option>Noyade</option><option>Trauma</option><option>Fracture</option><option>Hypothermie</option><option>Brûlure</option></select>
    </div>
  </div>
  <div id="m-douar-info" style="font-size:11.5px;color:var(--muted);background:var(--bg);border-radius:6px;padding:6px 10px;margin-bottom:8px;min-height:28px"></div>
  <div class="btn-row"><button class="btn btn-red" onclick="addBl()">Enregistrer + H* automatique</button></div>
  <div id="m-result"></div>
</div>
<div class="card">
  <div class="card-hd"><div class="card-title"><span class="card-dot" style="background:var(--blue)"></span>Hôpitaux</div></div>
  <div class="table-wrap"><table>
    <thead><tr><th>Hôpital</th><th>Province</th><th>Occupation</th><th>Lits dispo.</th></tr></thead>
    <tbody>${hops.map(h=>`<tr>
      <td class="td-main">${h.nom}</td><td>${h.pn}</td>
      <td><span class="mono" style="color:${(+h.occ||0)>75?'var(--red)':(+h.occ||0)>50?'var(--amber)':'var(--green)'}">${h.occ||0}%</span>${pb(h.occ||0)}</td>
      <td class="mono" style="color:${(+h.dispo||0)<10?'var(--red)':'var(--green)'}">${h.dispo}</td>
    </tr>`).join('')}</tbody>
  </table></div>
</div>
</div>
<div class="card">
  <div class="card-hd"><div class="card-title"><span class="card-dot" style="background:var(--red)"></span>Suivi des blessés</div></div>
  <div class="triage-row">
    <div class="triage-box crit"><div class="triage-n">${crit}</div><div class="triage-lbl">Critique</div><div class="triage-sub">πᵢ = 1,0</div></div>
    <div class="triage-box grave"><div class="triage-n">${grave}</div><div class="triage-lbl">Grave</div><div class="triage-sub">πᵢ = 0,7</div></div>
    <div class="triage-box stable"><div class="triage-n">${stable}</div><div class="triage-lbl">Stable</div><div class="triage-sub">πᵢ = 0,3</div></div>
  </div>
  <div class="table-wrap"><table>
    <thead><tr><th>Réf.</th><th>Douar</th><th>Province</th><th>État</th><th>Hôpital H*</th><th>ETA</th><th>Statut</th><th></th></tr></thead>
    <tbody id="bl-table">${bl.map(b=>`<tr>
      <td class="mono">${b.ref_patient}</td><td>${b.douar||'—'}</td>
      <td style="font-size:11px">${b.pn||'—'}</td>
      <td>${chipEtat(b.etat)}</td>
      <td>${b.hn||chip('—','ch-gray')}</td>
      <td class="mono">${b.eta_min?b.eta_min+' min':'—'}</td>
      <td>${chipStatut(b.statut)}</td>
      <td>${b.statut!=='soigne'?`<button class="btn btn-ghost btn-sm" onclick="setBl(${b.id},'soigne')">Soigné</button>`:''}</td>
    </tr>`).join('')}</tbody>
  </table></div>
</div>`;

  window.loadDouarsMed = async (pid) => {
    try {
      const douars = await API.get('/douars?province_id='+pid);
      const sel = $('m-douar');
      if (!sel) return;
      sel.innerHTML = douars.map(d => `<option value="${d.nom}" data-pv="${d.pv}" data-lat="${d.lat}" data-lng="${d.lng}">${d.nom} (Pv≈${d.pv})</option>`).join('');
      updateDouarInfo();
    } catch(e) { console.error(e); }
  };
  window.updateDouarInfo = () => {
    const sel = $('m-douar'); const info = $('m-douar-info');
    if (!sel || !sel.value || !info) return;
    const opt = sel.options[sel.selectedIndex];
    const pv = parseInt(opt?.dataset?.pv || 0);
    if (pv) info.innerHTML = `<strong>${sel.value}</strong> — Pop. estimée : ${fmt(pv)} hab. · Blessés attendus ≈ ${Math.round(pv*0.15)}`;
  };
  window.addBl=async()=>{
    const douar = $('m-douar').value;
    if (!douar) { toast('Sélectionnez un douar','error'); return; }
    try{
      const r=await API.post('/blesses',{catastrophe_id:1,douar,province_id:$('m-prov').value,etat:$('m-etat').value,type_blessure:$('m-type').value});
      $('m-result').innerHTML=`<div class="result-panel red" style="margin-top:10px">
        <div class="rp-title">Blessé enregistré — H* calculé</div>
        <div class="rp-grid">
          <span class="rp-key">Référence</span><span class="rp-val">${r.ref_patient}</span>
          <span class="rp-key">Douar</span><span class="rp-val">${douar}</span>
          <span class="rp-key">Hôpital H*</span><span class="rp-val">${r.hopital||'—'}</span>
          <span class="rp-key">Distance routière</span><span class="rp-val">${r.distance_km?r.distance_km+' km':'—'}</span>
          <span class="rp-key">ETA estimé</span><span class="rp-val" style="color:var(--red);font-weight:600">${r.eta_min?r.eta_min+' min':'—'}</span>
        </div>
      </div>`;
      toast('Blessé enregistré','success'); refreshBadges();
    }catch(e){toast(e.message,'error');}
  };
  window.setBl=async(id,s)=>{ await API.put(`/blesses/${id}/statut`,{statut:s}); toast('Mis à jour','success'); PAGES.medical(el); };
  // Auto-load douars for first province
  loadDouarsMed(provs[0]?.id || 2);
};

// ── BÉTAIL ───────────────────────────────────────────────────
PAGES.betail = async el => {
  const [enc,ops,provs,cats]=await Promise.all([API.get('/enclos'),API.get('/betail'),API.get('/provinces'),API.get('/catastrophes')]);
  const livrees=ops.filter(o=>o.statut==='livre').reduce((s,o)=>s+o.nb_tetes,0);
  const actives=cats.filter(c=>c.statut==='active');
  el.innerHTML=`
<div class="kpi-grid">
  <div class="kpi amber"><div class="kpi-label">Têtes estimées (région)</div><div class="kpi-value">403 561</div><div class="kpi-sub">1 213 417 × ρ_B 2,3</div></div>
  <div class="kpi green"><div class="kpi-label">Têtes évacuées</div><div class="kpi-value">${fmt(livrees)}</div><div class="kpi-sub">Opérations livrées</div></div>
  <div class="kpi teal"><div class="kpi-label">Enclos avec places</div><div class="kpi-value">${enc.filter(e=>e.dispo>0).length} / ${enc.length}</div><div class="kpi-sub">Capacité disponible</div></div>
  <div class="kpi blue"><div class="kpi-label">ρ_B (MAMDA)</div><div class="kpi-value">2,3</div><div class="kpi-sub">têtes/pers. rural marocain</div></div>
</div>

<div class="g2 mb14">

<div class="card">
  <div class="card-hd"><div class="card-title"><span class="card-dot" style="background:var(--amber)"></span>Déclarer du bétail à évacuer</div></div>
  <div style="background:var(--bg);border-radius:8px;padding:10px 12px;margin-bottom:12px;font-size:11.5px;color:var(--muted)">
    Saisissez les informations du douar sinistré. L'enclos E* optimal est calculé automatiquement selon la distance et la capacité disponible.
  </div>
  <div class="form-grid" style="margin-bottom:10px">
    <div class="field"><label>Catastrophe associée</label>
      <select id="b-cat">${actives.length>0?actives.map(c=>`<option value="${c.id}">${c.type} — ${c.pn||''} Niv.${c.niveau}</option>`).join(''):'<option value="1">Catastrophe #1 (active)</option>'}</select>
    </div>
    <div class="field"><label>Province</label>
      <select id="b-prov" onchange="loadDouarsBetail(this.value)">${provs.map(p=>`<option value="${p.id}">${p.nom}</option>`).join('')}</select>
    </div>
    <div class="field"><label>Douar</label>
      <select id="b-douar" onchange="clearBResult();calcNbTetes()"><option value="">Choisir la province d'abord</option></select>
    </div>
    <div class="field"><label>Population du douar (Pv)</label>
      <input id="b-pv" type="number" placeholder="ex : 320" oninput="calcNbTetes()"/>
    </div>
    <div class="field"><label>Nombre de têtes estimé</label>
      <input id="b-tetes" type="number" placeholder="Calculé auto (Pv × 2,3)" oninput="clearBResult()"/>
    </div>
    <div class="field"><label>Type d'animal</label>
      <select id="b-type">
        <option value="mixte">Mixte (bovins + ovins)</option>
        <option value="bovins">Bovins</option>
        <option value="ovins">Ovins / caprins</option>
      </select>
    </div>
  </div>
  <div class="btn-row">
    <button class="btn btn-teal" onclick="declarerBetail()">Déclarer + E* automatique</button>
  </div>
  <div id="b-result"></div>
</div>

<div class="card">
  <div class="card-hd"><div class="card-title"><span class="card-dot" style="background:var(--teal)"></span>Enclos — capacités temps réel</div></div>
  ${enc.map(e=>`
    <div style="padding:11px;border:1px solid var(--border);border-radius:8px;margin-bottom:8px">
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:3px">
        <span style="font-weight:600;font-size:13px">${e.nom}</span>
        <span style="font-size:11px;color:var(--muted)">${e.type_animal} · ${e.pn}</span>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:4px">
        <span class="mono">${fmt(e.occupe)} / ${fmt(e.capacite)} têtes</span>
        <span class="mono" style="color:${(+e.dispo||0)>0?'var(--green)':'var(--red)'}">Dispo : ${fmt(e.dispo)}</span>
      </div>
      ${pb(e.pct||0)}
    </div>`).join('')}
  <div class="btn-row"><button class="btn btn-ghost btn-sm" onclick="goTo('routes')">Calculer tournée TSP →</button></div>
</div>
</div>

<div class="card">
  <div class="card-hd"><div class="card-title"><span class="card-dot" style="background:var(--amber)"></span>Opérations en cours</div></div>
  ${ops.length===0?'<div class="empty">Aucune opération — déclarez du bétail ci-dessus</div>':`
  <div class="table-wrap"><table>
    <thead><tr><th>Douar</th><th>Type</th><th>Têtes</th><th>Enclos E*</th><th>Dist.</th><th>Statut</th><th></th></tr></thead>
    <tbody>${ops.map(o=>`<tr>
      <td class="td-main">${o.douar}</td>
      <td style="font-size:11px;color:var(--muted)">${o.type_animal||'—'}</td>
      <td class="mono">${fmt(o.nb_tetes)}</td>
      <td>${o.en||chip('Non assigné','ch-gray')}</td>
      <td class="mono">${o.distance_km?o.distance_km+' km':'—'}</td>
      <td>${chipStatut(o.statut)}</td>
      <td>${o.statut==='planifie'?`<button class="btn btn-ghost btn-sm" onclick="majOp(${o.id},'en_cours')">Démarrer</button>`:o.statut==='en_cours'?`<button class="btn btn-green btn-sm" onclick="majOp(${o.id},'livre')">Livré</button>`:''}</td>
    </tr>`).join('')}</tbody>
  </table></div>`}
</div>`;

  window.loadDouarsBetail = async (pid) => {
    try {
      const douars = await API.get('/douars?province_id='+pid);
      const sel = $('b-douar');
      if (!sel) return;
      sel.innerHTML = douars.map(d => `<option value="${d.nom}" data-pv="${d.pv}">${d.nom} (Pv≈${d.pv})</option>`).join('');
      calcNbTetes();
    } catch(e) {}
  };
  window.calcNbTetes=()=>{
    const pv=parseInt($('b-pv').value)||0;
    if(pv>0) $('b-tetes').value=Math.round(pv*2.3);
  };
  window.clearBResult=()=>{ const r=$('b-result'); if(r) r.innerHTML=''; };

  window.declarerBetail=async()=>{
    const douar=$('b-douar').value.trim();
    const pv=parseInt($('b-pv').value)||0;
    const nb=parseInt($('b-tetes').value)||0;
    if(!douar){ toast('Veuillez saisir le nom du douar','error'); return; }
    if(!nb && !pv){ toast('Saisissez la population ou le nombre de têtes','error'); return; }
    try{
      const r=await API.post('/betail/declarer',{
        catastrophe_id:$('b-cat').value,
        douar, province_id:$('b-prov').value,
        pv_douar:pv, nb_tetes:nb||0,
        type_animal:$('b-type').value
      });
      $('b-result').innerHTML=`<div class="result-panel" style="margin-top:12px;background:var(--teal-l);border:1px solid #80CBC4">
        <div class="rp-title">Bétail déclaré — E* calculé</div>
        <div class="rp-grid">
          <span class="rp-key">Douar</span><span class="rp-val">${r.douar}</span>
          <span class="rp-key">Têtes à évacuer</span><span class="rp-val">${fmt(r.nb_tetes)}</span>
          <span class="rp-key">Enclos E* assigné</span><span class="rp-val">${r.enclos||'Aucun disponible'}</span>
          <span class="rp-key">Distance estimée</span><span class="rp-val">${r.distance_km?r.distance_km+' km':'—'}</span>
        </div>
      </div>`;
      toast('Bétail déclaré — opération créée','success');
      await refreshBadges();
      setTimeout(()=>PAGES.betail(el), 1200);
    }catch(e){ toast(e.message,'error'); }
  };
  window.majOp=async(id,s)=>{await API.put(`/betail/${id}/statut`,{statut:s});toast('Mis à jour','success');PAGES.betail(el);};
  // Auto-load douars
  loadDouarsBetail($('b-prov')?.value || 2);
};

// ── ALERTES ──────────────────────────────────────────────────
PAGES.alertes = async el => {
  const al=await API.get('/alertes');
  const unread=al.filter(a=>!a.lu).length;
  el.innerHTML=`
<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
  <div style="font-size:12px;color:var(--muted)">${unread} non lue${unread>1?'s':''}</div>
  ${unread>0?`<button class="btn btn-ghost btn-sm" onclick="markAll()">Tout marquer comme lu</button>`:''}
</div>
${al.map(a=>`
<div class="alert-strip ${a.niveau==='critique'?'crit':a.niveau==='warning'?'warn':'info'}" style="opacity:${a.lu?.55:1};margin-bottom:8px">
  <span class="as-dot"></span>
  <div class="as-text">
    <strong>${(a.type||'').toUpperCase().replace(/_/g,' ')}</strong>${a.pn?` — ${a.pn}`:''}
    <br>${a.message}
  </div>
  <span class="as-time">${(a.created_at||'').slice(0,16).replace('T',' ')}</span>
  ${!a.lu?`<button class="btn btn-ghost btn-sm" onclick="markLu(${a.id})" style="margin-left:8px">Lu</button>`:''}
</div>`).join('')}
${al.length===0?'<div class="empty">Aucune alerte</div>':''}`;
  window.markLu=async id=>{await API.put(`/alertes/${id}/lu`,{});PAGES.alertes(el);refreshBadges();};
  window.markAll=async()=>{await API.put('/alertes/mark-all',{});PAGES.alertes(el);refreshBadges();};
};

// ── STATS ─────────────────────────────────────────────────────
PAGES.stats = async el => {
  const s=await API.get('/stats');
  const TYPE_LABEL={inondation:'Inondation',seisme:'Séisme',feu:'Feu de forêt',epidemie:'Épidémie',chaleur:'Chaleur extrême',froid:'Froid / Neige'};
  el.innerHTML=`
<div class="card mb14">
  <div class="card-hd"><div class="card-title"><span class="card-dot" style="background:var(--navy)"></span>Population rurale HCP 2030 — Béni Mellal-Khénifra</div></div>
  <div class="table-wrap"><table>
    <thead><tr><th>Province</th><th>Pop. rurale HCP 2030</th><th>τ_exp</th><th>τ_vuln</th></tr></thead>
    <tbody>
      ${s.provinces.map(p=>`<tr>
        <td class="td-main">${p.nom}</td>
        <td class="mono">${fmt(p.population_rurale)}</td>
        <td class="mono">${p.tau_exp}</td>
        <td class="mono">${p.tau_vuln}</td>
      </tr>`).join('')}
      <tr style="background:var(--bg);font-weight:600">
        <td>TOTAL RÉGION</td>
        <td class="mono">${fmt(s.total_pop)}</td>
        <td colspan="2" style="color:var(--faint);font-size:11px">Source : HCP Excel 2030</td>
      </tr>
    </tbody>
  </table></div>
</div>
<div class="card">
  <div class="card-hd"><div class="card-title"><span class="card-dot" style="background:var(--amber)"></span>Comparaison des 6 scénarios — Région complète</div></div>
  <div class="table-wrap"><table>
    <thead><tr><th>Type de catastrophe</th><th>Pv total région</th><th>Eau requise</th><th>Alimentation</th><th>Tentes UNHCR</th><th>Priorité</th></tr></thead>
    <tbody>
      ${s.scenarios.map(sc=>`<tr>
        <td>${chipType(sc.type)}</td>
        <td class="mono">${fmt(sc.pv)}</td>
        <td class="mono">${sc.eau_ML} ML</td>
        <td class="mono">${fmt(sc.alim_t)} t</td>
        <td class="mono">${fmt(sc.tentes)}</td>
        <td>${sc.pv>200000?chip('Très haute','ch-red'):chip('Haute','ch-amber')}</td>
      </tr>`).join('')}
    </tbody>
  </table></div>
  <div style="margin-top:10px;font-size:11px;color:var(--faint)">SPHERE 2018 · FAO/PAM 2019 · UNHCR 2022 · ICRC 2020 · HCP 2030 · coeff. eau ×1,20 · alim. ×1,25</div>
</div>`;
};

// ── Init ──────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded',()=>{
  goTo('dashboard');
  refreshBadges();
  setInterval(refreshBadges,30000);
});
