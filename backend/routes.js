const express = require('express');
const r = express.Router();
const db = require('../db');
const {calcStocks,hstar,solveTSP,solveRoutes} = require('../algo');

const PROV_COORDS={1:[32.337,-6.350],2:[31.970,-6.570],3:[32.500,-6.683],4:[32.883,-6.917],5:[32.933,-5.683]};
const TYPE_DEFAULTS={
  inondation:{tau_exp:0.35,tau_vuln:0.28,d:7, tau_dep:0.30,tau_bles:0.15,tau_grav:0.05,q:15},
  seisme:    {tau_exp:0.60,tau_vuln:0.30,d:15,tau_dep:0.60,tau_bles:0.20,tau_grav:0.10,q:15},
  feu:       {tau_exp:0.25,tau_vuln:0.20,d:3, tau_dep:0.20,tau_bles:0.10,tau_grav:0.03,q:15},
  epidemie:  {tau_exp:0.80,tau_vuln:0.35,d:21,tau_dep:0.10,tau_bles:0.30,tau_grav:0.05,q:15},
  chaleur:   {tau_exp:0.45,tau_vuln:0.32,d:5, tau_dep:0.05,tau_bles:0.08,tau_grav:0.02,q:28},
  froid:     {tau_exp:0.30,tau_vuln:0.40,d:14,tau_dep:0.15,tau_bles:0.05,tau_grav:0.01,q:15},
};

// ── Dashboard ──────────────────────────────────────────────────
r.get('/dashboard', (req, res) => {
  const cats = db.prepare("SELECT c.*,p.nom as province_nom FROM catastrophes c LEFT JOIN provinces p ON c.province_id=p.id WHERE c.statut='active'").all();
  const blesses = db.prepare("SELECT etat,COUNT(*) n FROM blesses WHERE statut!='soigne' GROUP BY etat").all();
  const alertes = db.prepare("SELECT * FROM alertes WHERE lu=0 ORDER BY created_at DESC LIMIT 8").all();
  const entrepots = db.prepare("SELECT e.*,p.nom pn, ROUND(e.eau_litres*100.0/e.eau_max,1) pe, ROUND(e.alim_tonnes*100.0/e.alim_max,1) pa FROM entrepots e JOIN provinces p ON e.province_id=p.id").all();
  const enclos = db.prepare("SELECT enc.*,p.nom pn,ROUND(enc.occupe*100.0/enc.capacite,1) pct FROM enclos enc JOIN provinces p ON enc.province_id=p.id").all();
  const bl_stats = {critique:0,grave:0,stable:0};
  blesses.forEach(b => bl_stats[b.etat]=b.n);
  res.json({cats,total_pv:cats.reduce((s,c)=>s+(c.pv_estime||0),0),bl_stats,alertes_count:alertes.length,alertes,entrepots,enclos});
});

// ── Provinces ──────────────────────────────────────────────────
r.get('/provinces', (req,res) => res.json(db.prepare('SELECT * FROM provinces ORDER BY nom').all()));

// ── Catastrophes ───────────────────────────────────────────────
r.get('/catastrophes', (req, res) => {
  res.json(db.prepare("SELECT c.*,p.nom pn,p.population_rurale FROM catastrophes c LEFT JOIN provinces p ON c.province_id=p.id ORDER BY c.created_at DESC").all());
});

r.post('/catastrophes', (req, res) => {
  const {type,province_id,niveau,description} = req.body;
  const prov = db.prepare('SELECT * FROM provinces WHERE id=?').get(province_id);
  if (!prov) return res.status(400).json({error:'Province introuvable'});
  const p = TYPE_DEFAULTS[type] || TYPE_DEFAULTS.inondation;
  const pv = Math.round(prov.population_rurale * (prov.tau_exp||p.tau_exp) * (prov.tau_vuln||p.tau_vuln));
  const id = db.prepare(`INSERT INTO catastrophes (type,province_id,niveau,description,pv_estime,d_crise,tau_dep,tau_bles,tau_grav,q_eau)
    VALUES (?,?,?,?,?,?,?,?,?,?)`).run(type,province_id,niveau||1,description||'',pv,p.d,p.tau_dep,p.tau_bles,p.tau_grav,p.q).lastInsertRowid;
  db.prepare("INSERT INTO alertes (catastrophe_id,type,message,niveau) VALUES (?,?,?,?)")
    .run(id,'declenchement',`Catastrophe ${type} Niv.${niveau||1} — ${prov.nom} — Pv: ${pv.toLocaleString()} pers.`,'critique');
  res.json({id,pv});
});

r.put('/catastrophes/:id/cloturer', (req, res) => {
  db.prepare("UPDATE catastrophes SET statut='terminee',closed_at=CURRENT_TIMESTAMP WHERE id=?").run(req.params.id);
  res.json({ok:true});
});

// ── Stocks ─────────────────────────────────────────────────────
r.get('/stocks/calc', (req, res) => {
  const {province_id,type,d_crise} = req.query;
  const prov = db.prepare('SELECT * FROM provinces WHERE id=?').get(province_id);
  if (!prov) return res.status(400).json({error:'Province introuvable'});
  const p = TYPE_DEFAULTS[type]||TYPE_DEFAULTS.inondation;
  const d = parseInt(d_crise)||p.d;
  const result = calcStocks(prov.population_rurale,prov.tau_exp||p.tau_exp,prov.tau_vuln||p.tau_vuln,d,p.q,p.tau_dep,p.tau_bles,p.tau_grav);
  res.json({province:prov.nom,type,d_crise:d,...result});
});

r.get('/stocks/entrepots', (req, res) => {
  res.json(db.prepare(`SELECT e.*,p.nom pn,
    ROUND(e.eau_litres*100.0/e.eau_max,1) pe, ROUND(e.alim_tonnes*100.0/e.alim_max,1) pa,
    ROUND(e.kits*100.0/e.kits_max,1) pk, ROUND(e.tentes*100.0/e.tentes_max,1) pt
    FROM entrepots e JOIN provinces p ON e.province_id=p.id ORDER BY p.nom`).all());
});

r.put('/stocks/entrepots/:id', (req, res) => {
  const {eau_litres,alim_tonnes,kits,tentes} = req.body;
  db.prepare('UPDATE entrepots SET eau_litres=?,alim_tonnes=?,kits=?,tentes=?,updated_at=CURRENT_TIMESTAMP WHERE id=?')
    .run(eau_litres,alim_tonnes,kits,tentes,req.params.id);
  res.json({ok:true});
});

// ── Routes optimisation ────────────────────────────────────────
r.post('/routes/dijkstra', (req, res) => {
  const {catastrophe_id,zones} = req.body;
  const results = solveRoutes('Depot_BM', zones);
  if (catastrophe_id) {
    for (const r2 of results) if (r2.ok) {
      db.prepare('INSERT INTO routes_log (catastrophe_id,type_algo,origine,destination,chemin,cout) VALUES (?,?,?,?,?,?)')
        .run(catastrophe_id,'dijkstra','Depot_BM',r2.zone,JSON.stringify(r2.chemin),r2.cout);
    }
  }
  res.json({results});
});

r.post('/routes/vrp', (req, res) => {
  const {catastrophe_id} = req.body;
  const q = catastrophe_id
    ? db.prepare("SELECT * FROM blesses WHERE catastrophe_id=? AND statut!='soigne'").all(catastrophe_id)
    : db.prepare("SELECT * FROM blesses WHERE statut!='soigne'").all();
  const hops = db.prepare('SELECT * FROM hopitaux').all();
  const assignments = q.sort((a,b)=>((b.etat==='critique'?3:b.etat==='grave'?2:1)-(a.etat==='critique'?3:a.etat==='grave'?2:1)))
    .map(p => {
      const [lat,lng] = PROV_COORDS[p.province_id]||[32.0,-6.5];
      const H = hstar(lat,lng,hops);
      if (H) db.prepare("UPDATE blesses SET hopital_id=?,eta_min=?,statut='en_route' WHERE id=?").run(H.id,H.eta_min,p.id);
      return {patient:p.ref_patient,etat:p.etat,hopital:H?H.nom:'—',eta:H?H.eta_min:null,ok:!!H};
    });
  res.json({total:q.length,assignments});
});

r.post('/routes/tsp', (req, res) => {
  const {catastrophe_id,douars} = req.body;
  const enclos = db.prepare('SELECT * FROM enclos').all();
  const d2 = douars || [
    {nom:'Douar Aït Hamza', pv:450,lat:31.95,lng:-6.58},
    {nom:'Douar Tizi N\'Aït',pv:680,lat:32.01,lng:-6.52},
    {nom:'Agoudi N\'Lhaj',  pv:320,lat:32.08,lng:-6.48},
  ];
  const result = solveTSP(d2,enclos);
  if (catastrophe_id) {
    for (const t of result.tour) if (t.enclos_id) {
      db.prepare('INSERT OR IGNORE INTO betail_ops (catastrophe_id,douar,province_id,nb_tetes,enclos_id,distance_km) VALUES (?,?,2,?,?,?)')
        .run(catastrophe_id,t.douar,t.nb_tetes,t.enclos_id,t.distance_km);
    }
  }
  res.json(result);
});

r.get('/routes/log', (req, res) => {
  res.json(db.prepare('SELECT * FROM routes_log ORDER BY created_at DESC LIMIT 50').all());
});

// ── Blessés ────────────────────────────────────────────────────
r.get('/blesses', (req, res) => {
  const {cat_id} = req.query;
  let q = "SELECT b.*,p.nom pn,h.nom hn FROM blesses b LEFT JOIN provinces p ON b.province_id=p.id LEFT JOIN hopitaux h ON b.hopital_id=h.id";
  if (cat_id) q += " WHERE b.catastrophe_id="+parseInt(cat_id);
  q += " ORDER BY CASE b.etat WHEN 'critique' THEN 1 WHEN 'grave' THEN 2 ELSE 3 END, b.created_at";
  res.json(db.prepare(q).all());
});

r.post('/blesses', (req, res) => {
  const {catastrophe_id,douar,province_id,etat,type_blessure} = req.body;
  const ref = 'PAT-'+Date.now().toString().slice(-6);
  const id = db.prepare('INSERT INTO blesses (catastrophe_id,ref_patient,douar,province_id,etat,type_blessure) VALUES (?,?,?,?,?,?)')
    .run(catastrophe_id,ref,douar,province_id,etat,type_blessure).lastInsertRowid;
  const hops = db.prepare('SELECT * FROM hopitaux').all();
  const [lat,lng] = PROV_COORDS[province_id]||[32.0,-6.5];
  const H = hstar(lat,lng,hops);
  if (H) db.prepare("UPDATE blesses SET hopital_id=?,eta_min=?,statut='en_route' WHERE id=?").run(H.id,H.eta_min,id);
  res.json({id,ref_patient:ref,hopital:H?H.nom:null,eta_min:H?H.eta_min:null});
});

r.put('/blesses/:id/statut', (req, res) => {
  db.prepare('UPDATE blesses SET statut=? WHERE id=?').run(req.body.statut,req.params.id);
  res.json({ok:true});
});

// ── Hôpitaux ───────────────────────────────────────────────────
r.get('/hopitaux', (req, res) => {
  res.json(db.prepare(`SELECT h.*,p.nom pn,(h.lits_total-h.lits_occupe) dispo,
    ROUND(h.lits_occupe*100.0/h.lits_total,1) occ
    FROM hopitaux h JOIN provinces p ON h.province_id=p.id`).all());
});
r.put('/hopitaux/:id', (req, res) => {
  db.prepare('UPDATE hopitaux SET lits_occupe=? WHERE id=?').run(req.body.lits_occupe,req.params.id);
  res.json({ok:true});
});

// ── Enclos ─────────────────────────────────────────────────────
r.get('/enclos', (req, res) => {
  res.json(db.prepare(`SELECT enc.*,p.nom pn,(enc.capacite-enc.occupe) dispo,
    ROUND(enc.occupe*100.0/enc.capacite,1) pct
    FROM enclos enc JOIN provinces p ON enc.province_id=p.id`).all());
});
r.put('/enclos/:id', (req, res) => {
  db.prepare('UPDATE enclos SET occupe=? WHERE id=?').run(req.body.occupe,req.params.id);
  res.json({ok:true});
});

// ── Bétail ops ─────────────────────────────────────────────────
r.get('/betail', (req, res) => {
  const {cat_id} = req.query;
  let q = "SELECT bo.*,p.nom pn,enc.nom en FROM betail_ops bo LEFT JOIN provinces p ON bo.province_id=p.id LEFT JOIN enclos enc ON bo.enclos_id=enc.id";
  if (cat_id) q += " WHERE bo.catastrophe_id="+parseInt(cat_id);
  q += " ORDER BY bo.created_at DESC";
  res.json(db.prepare(q).all());
});
r.put('/betail/:id/statut', (req, res) => {
  const op = db.prepare('SELECT * FROM betail_ops WHERE id=?').get(req.params.id);
  db.prepare('UPDATE betail_ops SET statut=? WHERE id=?').run(req.body.statut,req.params.id);
  if (req.body.statut==='livre' && op) db.prepare('UPDATE enclos SET occupe=occupe+? WHERE id=?').run(op.nb_tetes,op.enclos_id);
  res.json({ok:true});
});

// ── Alertes ────────────────────────────────────────────────────
r.get('/alertes', (req, res) => {
  res.json(db.prepare("SELECT a.*,p.nom pn FROM alertes a LEFT JOIN catastrophes c ON a.catastrophe_id=c.id LEFT JOIN provinces p ON c.province_id=p.id ORDER BY a.created_at DESC LIMIT 60").all());
});
r.put('/alertes/:id/lu', (req, res) => { db.prepare('UPDATE alertes SET lu=1 WHERE id=?').run(req.params.id); res.json({ok:true}); });
r.put('/alertes/mark-all', (req, res) => { db.prepare('UPDATE alertes SET lu=1').run(); res.json({ok:true}); });

// ── Stats ──────────────────────────────────────────────────────
r.get('/stats', (req, res) => {
  const provinces = db.prepare('SELECT * FROM provinces').all();
  const scenarios = Object.entries(TYPE_DEFAULTS).map(([type,p]) => {
    let pv=0,eau=0,alim=0,tentes=0;
    for (const pr of provinces) {
      const s = calcStocks(pr.population_rurale,p.tau_exp,p.tau_vuln,p.d,p.q,p.tau_dep,p.tau_bles,p.tau_grav);
      pv+=s.Pv; eau+=s.eau_L; alim+=s.alim_t; tentes+=s.tentes;
    }
    return {type,pv,eau_ML:Math.round(eau/1e6*10)/10,alim_t:Math.round(alim),tentes};
  });
  res.json({scenarios,total_pop:provinces.reduce((s,p)=>s+p.population_rurale,0),provinces});
});

module.exports = r;
