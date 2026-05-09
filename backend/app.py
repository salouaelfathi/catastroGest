"""
CatastroGest — Backend Flask v3
python3 backend/app.py → http://localhost:5000
"""
from flask import Flask, jsonify, request, send_from_directory
import sqlite3, json, math, os, time, heapq

app = Flask(__name__, static_folder='../frontend', static_url_path='')
DB_PATH = os.path.join(os.path.dirname(__file__), 'data.db')

# ══════════════════════════════════════════════════════════════
# BASE GÉOGRAPHIQUE : DOUARS PAR PROVINCE
# Coordonnées GPS + population moyenne
# ══════════════════════════════════════════════════════════════
DOUARS = {
    1: [  # BÉNI MELLAL
        {"nom": "Douar Aït Ourir",       "lat": 32.298, "lng": -6.421, "pv": 380},
        {"nom": "Douar Foum el Anseur",  "lat": 32.213, "lng": -6.519, "pv": 520},
        {"nom": "Douar Taghzirt",        "lat": 32.281, "lng": -6.380, "pv": 290},
        {"nom": "Douar Bni Khloug",      "lat": 32.195, "lng": -6.455, "pv": 640},
        {"nom": "Douar Aït Brahim",      "lat": 32.260, "lng": -6.510, "pv": 470},
        {"nom": "Douar Sidi Jaber",      "lat": 32.330, "lng": -6.280, "pv": 310},
        {"nom": "Douar Imouzzer",        "lat": 32.200, "lng": -6.580, "pv": 420},
        {"nom": "Douar Tadla",           "lat": 32.370, "lng": -6.410, "pv": 560},
    ],
    2: [  # AZILAL — Haut Atlas
        {"nom": "Douar Aït Hamza",       "lat": 31.920, "lng": -6.610, "pv": 450},
        {"nom": "Douar Tizi N'Aït",      "lat": 31.890, "lng": -6.550, "pv": 680},
        {"nom": "Agoudi N'Lhaj",         "lat": 31.950, "lng": -6.520, "pv": 320},
        {"nom": "Douar Tabant",          "lat": 31.980, "lng": -6.450, "pv": 410},
        {"nom": "Douar Zawyat Ahansal",  "lat": 31.700, "lng": -6.150, "pv": 290},
        {"nom": "Douar Aït Bouguemez",   "lat": 31.830, "lng": -6.480, "pv": 520},
        {"nom": "Douar Ouaouizarth",     "lat": 32.040, "lng": -6.380, "pv": 360},
        {"nom": "Douar Imi N'Ouzrou",    "lat": 32.140, "lng": -6.460, "pv": 280},
        {"nom": "Douar Abachkou",        "lat": 31.750, "lng": -6.300, "pv": 190},
        {"nom": "Douar Aït Benhaddou",   "lat": 31.875, "lng": -6.700, "pv": 430},
    ],
    3: [  # FQUIH BEN SALAH
        {"nom": "Douar Bni Amir",        "lat": 32.560, "lng": -6.720, "pv": 480},
        {"nom": "Douar Ouled Yaïch",     "lat": 32.480, "lng": -6.780, "pv": 620},
        {"nom": "Douar Sidi Yahia",      "lat": 32.540, "lng": -6.620, "pv": 350},
        {"nom": "Douar Kasbat Tadla",    "lat": 32.600, "lng": -6.680, "pv": 290},
        {"nom": "Douar Bni Moussa",      "lat": 32.520, "lng": -6.750, "pv": 530},
        {"nom": "Douar Aït Rbaa",        "lat": 32.450, "lng": -6.650, "pv": 390},
    ],
    4: [  # KHOURIBGA
        {"nom": "Douar Ouled M'Barek",   "lat": 32.920, "lng": -6.820, "pv": 340},
        {"nom": "Douar Bni Zemmour",     "lat": 32.810, "lng": -6.980, "pv": 580},
        {"nom": "Douar Hattane",         "lat": 32.950, "lng": -6.730, "pv": 260},
        {"nom": "Douar Aït Ammar",       "lat": 32.860, "lng": -7.050, "pv": 410},
        {"nom": "Douar Ouled Abdoun",    "lat": 32.780, "lng": -6.900, "pv": 490},
    ],
    5: [  # KHÉNIFRA
        {"nom": "Douar Aït Ishak",       "lat": 32.820, "lng": -5.720, "pv": 370},
        {"nom": "Douar Tounfit",         "lat": 32.530, "lng": -5.450, "pv": 290},
        {"nom": "Douar Aghbala",         "lat": 32.600, "lng": -5.630, "pv": 420},
        {"nom": "Douar Kebab",           "lat": 32.900, "lng": -5.580, "pv": 340},
        {"nom": "Douar Itzer",           "lat": 32.750, "lng": -5.100, "pv": 260},
    ],
}

# Coordonnées GPS des enclos (id → (lat, lng))
ENCLOS_COORDS = {
    1: (32.310, -6.360),
    2: (31.990, -6.560),
    3: (32.870, -6.940),
    4: (32.910, -5.660),
}

# ══════════════════════════════════════════════════════════════
# DB
# ══════════════════════════════════════════════════════════════
def get_db():
    db = sqlite3.connect(DB_PATH)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA journal_mode=WAL")
    db.execute("PRAGMA foreign_keys=ON")
    return db

def query(sql, params=()):
    db = get_db()
    rows = db.execute(sql, params).fetchall()
    db.close()
    return [dict(r) for r in rows]

def execute(sql, params=()):
    db = get_db()
    cur = db.execute(sql, params)
    db.commit()
    lid = cur.lastrowid
    db.close()
    return lid

def init_db():
    db = get_db()
    db.executescript("""
    CREATE TABLE IF NOT EXISTS provinces (id INTEGER PRIMARY KEY, nom TEXT NOT NULL, population_rurale INTEGER NOT NULL, tau_exp REAL DEFAULT 0.35, tau_vuln REAL DEFAULT 0.28);
    CREATE TABLE IF NOT EXISTS entrepots (id INTEGER PRIMARY KEY AUTOINCREMENT, province_id INTEGER, nom TEXT NOT NULL, eau_litres INTEGER DEFAULT 0, eau_max INTEGER DEFAULT 10000000, alim_tonnes REAL DEFAULT 0, alim_max REAL DEFAULT 2000, kits INTEGER DEFAULT 0, kits_max INTEGER DEFAULT 500, tentes INTEGER DEFAULT 0, tentes_max INTEGER DEFAULT 3000, updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS catastrophes (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, province_id INTEGER, niveau INTEGER DEFAULT 1, statut TEXT DEFAULT 'active', description TEXT, pv_estime INTEGER DEFAULT 0, d_crise INTEGER DEFAULT 7, tau_dep REAL, tau_bles REAL, tau_grav REAL, q_eau INTEGER DEFAULT 15, created_at TEXT DEFAULT CURRENT_TIMESTAMP, closed_at TEXT);
    CREATE TABLE IF NOT EXISTS blesses (id INTEGER PRIMARY KEY AUTOINCREMENT, catastrophe_id INTEGER, ref_patient TEXT UNIQUE NOT NULL, douar TEXT, province_id INTEGER, etat TEXT NOT NULL DEFAULT 'stable', type_blessure TEXT, hopital_id INTEGER, eta_min INTEGER, statut TEXT DEFAULT 'en_attente', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS hopitaux (id INTEGER PRIMARY KEY AUTOINCREMENT, nom TEXT NOT NULL, province_id INTEGER, lits_total INTEGER NOT NULL, lits_occupe INTEGER DEFAULT 0, lat REAL, lng REAL);
    CREATE TABLE IF NOT EXISTS enclos (id INTEGER PRIMARY KEY AUTOINCREMENT, nom TEXT NOT NULL, province_id INTEGER, capacite INTEGER NOT NULL, occupe INTEGER DEFAULT 0, type_animal TEXT DEFAULT 'mixte');
    CREATE TABLE IF NOT EXISTS betail_ops (id INTEGER PRIMARY KEY AUTOINCREMENT, catastrophe_id INTEGER, douar TEXT NOT NULL, province_id INTEGER, nb_tetes INTEGER NOT NULL, type_animal TEXT DEFAULT 'mixte', enclos_id INTEGER, distance_km REAL, statut TEXT DEFAULT 'planifie', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS routes_log (id INTEGER PRIMARY KEY AUTOINCREMENT, catastrophe_id INTEGER, type_algo TEXT, origine TEXT, destination TEXT, chemin TEXT, cout REAL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS alertes (id INTEGER PRIMARY KEY AUTOINCREMENT, catastrophe_id INTEGER, type TEXT, message TEXT NOT NULL, niveau TEXT DEFAULT 'info', lu INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    """)
    db.commit()
    if db.execute("SELECT COUNT(*) FROM provinces").fetchone()[0] == 0:
        db.executemany("INSERT INTO provinces VALUES (?,?,?,?,?)", [(1,'Béni Mellal',235928,0.35,0.28),(2,'Azilal',449696,0.35,0.28),(3,'Fquih Ben Salah',288746,0.25,0.20),(4,'Khouribga',134169,0.30,0.25),(5,'Khénifra',104878,0.30,0.40)])
        db.executemany("INSERT INTO hopitaux (nom,province_id,lits_total,lits_occupe,lat,lng) VALUES (?,?,?,?,?,?)", [('CHR Béni Mellal',1,320,198,32.3373,-6.3498),('Hôp. Provincial Azilal',2,120,54,31.9699,-6.5695),('Hôp. Fquih Ben Salah',3,90,38,32.5000,-6.6833),('Hôp. Provincial Khouribga',4,180,158,32.8833,-6.9166),('CHP Khénifra',5,140,49,32.9333,-5.6833)])
        db.executemany("INSERT INTO entrepots (province_id,nom,eau_litres,eau_max,alim_tonnes,alim_max,kits,kits_max,tentes,tentes_max) VALUES (?,?,?,?,?,?,?,?,?,?)", [(1,'Entrepôt Béni Mellal',5600000,9200000,420,700,180,220,1200,2000),(2,'Entrepôt Azilal',3200000,13200000,445,810,67,81,1420,2204),(3,'Entrepôt Fquih B.S.',7800000,8600000,480,540,200,230,1800,1900),(4,'Entrepôt Khouribga',9200000,9500000,390,400,180,185,1600,1650),(5,'Entrepôt Khénifra',7100000,7800000,320,360,140,155,1300,1400)])
        db.executemany("INSERT INTO enclos (nom,province_id,capacite,occupe,type_animal) VALUES (?,?,?,?,?)", [('Enclos E₁ — Béni Mellal',1,120000,86400,'bovins'),('Enclos E₂ — Azilal',2,200000,88000,'mixte'),('Enclos E₃ — Khouribga',4,60000,57000,'ovins'),('Enclos E₄ — Khénifra',5,80000,28000,'caprins')])
        db.execute("INSERT INTO catastrophes (type,province_id,niveau,statut,description,pv_estime,d_crise,tau_dep,tau_bles,tau_grav,q_eau) VALUES ('inondation',2,2,'active','Crue Oued El-Abid — 3 douars isolés',44070,7,0.30,0.15,0.05,15)")
        for b in [('PAT-001',"Douar Aït Hamza",2,'critique','Noyade',1,22,'en_route'),('PAT-002',"Douar Tizi N'Aït",2,'critique','Trauma',1,27,'en_route'),('PAT-003',"Agoudi N'Lhaj",2,'grave','Fracture',2,31,'arrive'),('PAT-004',"Douar Aït Hamza",2,'stable','Hypothermie',None,None,'en_attente')]:
            db.execute("INSERT INTO blesses (catastrophe_id,ref_patient,douar,province_id,etat,type_blessure,hopital_id,eta_min,statut) VALUES (1,?,?,?,?,?,?,?,?)", b)
        for a in [(1,'stock','Stock eau Azilal sous 50% du requis SPHERE','critique'),(1,'route','Route P8 coupée — recalcul en cours','warning'),(1,'betail','320 têtes évacuées vers Enclos E₂','info')]:
            db.execute("INSERT INTO alertes (catastrophe_id,type,message,niveau) VALUES (?,?,?,?)", a)
        for op in [("Douar Aït Hamza",2,1035,'mixte',2,5.2,'livre'),("Douar Tizi N'Aït",2,1564,'bovins',2,11.8,'en_cours'),("Agoudi N'Lhaj",2,736,'caprins',1,28.4,'planifie')]:
            db.execute("INSERT INTO betail_ops (catastrophe_id,douar,province_id,nb_tetes,type_animal,enclos_id,distance_km,statut) VALUES (1,?,?,?,?,?,?,?)", op)
        db.commit()
    db.close()

# ══════════════════════════════════════════════════════════════
# GÉOGRAPHIE + ALGORITHMES
# ══════════════════════════════════════════════════════════════
TYPE_DEFAULTS = {'inondation':dict(tau_exp=0.35,tau_vuln=0.28,d=7,tau_dep=0.30,tau_bles=0.15,tau_grav=0.05,q=15),'seisme':dict(tau_exp=0.60,tau_vuln=0.30,d=15,tau_dep=0.60,tau_bles=0.20,tau_grav=0.10,q=15),'feu':dict(tau_exp=0.25,tau_vuln=0.20,d=3,tau_dep=0.20,tau_bles=0.10,tau_grav=0.03,q=15),'epidemie':dict(tau_exp=0.80,tau_vuln=0.35,d=21,tau_dep=0.10,tau_bles=0.30,tau_grav=0.05,q=15),'chaleur':dict(tau_exp=0.45,tau_vuln=0.32,d=5,tau_dep=0.05,tau_bles=0.08,tau_grav=0.02,q=28),'froid':dict(tau_exp=0.30,tau_vuln=0.40,d=14,tau_dep=0.15,tau_bles=0.05,tau_grav=0.01,q=15)}

def dist_km(la1, ln1, la2, ln2):
    R = 6371
    d1, d2 = math.radians(la2-la1), math.radians(ln2-ln1)
    a = math.sin(d1/2)**2 + math.cos(math.radians(la1))*math.cos(math.radians(la2))*math.sin(d2/2)**2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1-a))

def get_douar_coords(nom, province_id):
    """Coordonnées GPS précises d'un douar (ou centroïde province)."""
    for d in DOUARS.get(int(province_id), []):
        if d['nom'].lower().strip() == nom.lower().strip():
            return d['lat'], d['lng']
    prov_c = {1:(32.337,-6.350),2:(31.970,-6.570),3:(32.500,-6.683),4:(32.883,-6.917),5:(32.933,-5.683)}
    return prov_c.get(int(province_id), (32.0,-6.5))

def calc_stocks(pop,tau_exp,tau_vuln,d,q=15,tau_dep=0.30,tau_bles=0.15,tau_grav=0.05):
    Pv=round(pop*tau_exp*tau_vuln)
    return dict(Pv=Pv,eau_L=round(Pv*q*d*1.20),alim_t=round(Pv*2.1*d/1000*1.25,1),tentes=math.ceil(Pv*tau_dep/6),kits=math.ceil(Pv*tau_bles/100),amb=math.ceil(Pv*tau_grav/500),s_entrepot=round((round(Pv*2.1*d/1000*1.25,1)*2+round(Pv*q*d*1.20)/1000+Pv*0.002)/5*1.35))

def h_star(d_lat, d_lng, hopitaux):
    """H* = argmin d(zone,H_j)*(1+rho_j). Vitesse montagne 28 km/h + 8 min mobilisation."""
    best, best_score = None, float('inf')
    for h in hopitaux:
        dispo = h['lits_total'] - h['lits_occupe']
        if dispo <= 0: continue
        rho = h['lits_occupe'] / h['lits_total']
        d = dist_km(d_lat, d_lng, h['lat'], h['lng'])
        score = d * (1 + rho)
        if score < best_score:
            best_score = score
            best = {**h, 'eta_min': max(10, round(d/0.467+8)), 'distance_km': round(d,1), 'score': round(score,2), 'rho': round(rho,2)}
    return best

def e_star(d_lat, d_lng, enclos_list, nb_tetes, lam=0.0001):
    """E* = argmin d(zone,E_k)+lambda*|Cap_k-N_B,i|."""
    best, best_score = None, float('inf')
    for e in enclos_list:
        coords = ENCLOS_COORDS.get(e['id'], (32.0,-6.5))
        dispo = e['capacite'] - e['occupe']
        if dispo < nb_tetes: continue
        d = dist_km(d_lat, d_lng, coords[0], coords[1])
        score = d + lam*abs(dispo - nb_tetes)
        if score < best_score:
            best_score = score
            best = {**e, 'distance_km': round(d,1), 'score': round(score,2)}
    return best

def solve_tsp_from_ops(ops, enclos_list):
    """TSP nearest-neighbor sur les ops bétail déclarées, avec coordonnées réelles des douars."""
    depot = (32.337, -6.350)
    remaining = []
    for op in ops:
        lat, lng = get_douar_coords(op['douar'], op['province_id'])
        remaining.append({**op, '_lat': lat, '_lng': lng})
    current, tour, total = depot, [], 0.0
    while remaining:
        dists = [(dist_km(current[0],current[1],r['_lat'],r['_lng']),i) for i,r in enumerate(remaining)]
        nd, ni = min(dists)
        op = remaining.pop(ni)
        e = next((e for e in enclos_list if e['id']==op.get('enclos_id')), None)
        total += nd
        tour.append({'etape':len(tour)+1,'douar':op['douar'],'nb_tetes':op['nb_tetes'],'type_animal':op['type_animal'],'enclos':e['nom'] if e else '—','enclos_id':op.get('enclos_id'),'distance_depot_km':round(nd,1),'distance_enclos_km':op.get('distance_km'),'statut':op.get('statut','planifie'),'op_id':op['id']})
        current = (op['_lat'], op['_lng'])
    return {'tour': tour, 'total_km': round(total,1)}

ROAD_GRAPH = {'Depot_BM':[('BM_Centre',4),('Fquih',32)],'BM_Centre':[('Depot_BM',4),('Azilal',58),('Khouribga',68)],'Azilal':[('BM_Centre',58),('Z_AitHamza',22),('Z_Tizi',34),('Khenifra',95)],'Z_AitHamza':[('Azilal',22),('Z_Agoudi',14)],'Z_Tizi':[('Azilal',34),('Z_Agoudi',20)],'Z_Agoudi':[('Z_AitHamza',14),('Z_Tizi',20)],'Fquih':[('Depot_BM',32),('BM_Centre',30)],'Khouribga':[('BM_Centre',68)],'Khenifra':[('Azilal',95)]}

def dijkstra_solve(graph, src):
    dist,prev={n:float('inf') for n in graph},{n:None for n in graph}
    dist[src]=0; pq=[(0,src)]; vis=set()
    while pq:
        d,u=heapq.heappop(pq)
        if u in vis: continue
        vis.add(u)
        for v,w in graph.get(u,[]):
            if d+w<dist.get(v,float('inf')):
                dist[v]=d+w; prev[v]=u; heapq.heappush(pq,(dist[v],v))
    return dist,prev

def build_path(prev,t):
    path,cur=[],t
    while cur: path.insert(0,cur); cur=prev[cur]
    return path

# ══════════════════════════════════════════════════════════════
# ENDPOINTS
# ══════════════════════════════════════════════════════════════
@app.route('/api/dashboard')
def dashboard():
    cats=query("SELECT c.*,p.nom province_nom FROM catastrophes c LEFT JOIN provinces p ON c.province_id=p.id WHERE c.statut='active'")
    bl=query("SELECT etat,COUNT(*) n FROM blesses WHERE statut!='soigne' GROUP BY etat")
    bl_stats={r['etat']:r['n'] for r in bl}
    alertes=query("SELECT a.*,p.nom pn FROM alertes a LEFT JOIN catastrophes c ON a.catastrophe_id=c.id LEFT JOIN provinces p ON c.province_id=p.id WHERE a.lu=0 ORDER BY a.created_at DESC LIMIT 8")
    entrepots=query("SELECT e.*,p.nom pn,ROUND(e.eau_litres*100.0/e.eau_max,1) pe,ROUND(e.alim_tonnes*100.0/e.alim_max,1) pa FROM entrepots e JOIN provinces p ON e.province_id=p.id")
    enclos=query("SELECT enc.*,p.nom pn,ROUND(enc.occupe*100.0/enc.capacite,1) pct,(enc.capacite-enc.occupe) dispo FROM enclos enc JOIN provinces p ON enc.province_id=p.id")
    return jsonify(cats=cats,total_pv=sum(c.get('pv_estime',0) for c in cats),bl_stats=bl_stats,alertes_count=len(alertes),alertes=alertes,entrepots=entrepots,enclos=enclos)

@app.route('/api/provinces')
def get_provinces():
    return jsonify(query("SELECT * FROM provinces ORDER BY nom"))

@app.route('/api/douars')
def get_douars():
    """Douars d'une province avec distances précalculées vers hôpitaux et enclos."""
    province_id = int(request.args.get('province_id', 2))
    hops = query("SELECT * FROM hopitaux")
    enclos_list = query("SELECT * FROM enclos")
    result = []
    for d in DOUARS.get(province_id, []):
        d_hops = []
        for h in hops:
            dk = dist_km(d['lat'], d['lng'], h['lat'], h['lng'])
            eta = max(10, round(dk/0.467+8))
            d_hops.append({'id': h['id'], 'nom': h['nom'], 'distance_km': round(dk,1), 'eta_min': eta})
        d_encs = []
        for e in enclos_list:
            coords = ENCLOS_COORDS.get(e['id'], (32.0,-6.5))
            dk2 = round(dist_km(d['lat'], d['lng'], coords[0], coords[1]), 1)
            d_encs.append({'id': e['id'], 'nom': e['nom'], 'distance_km': dk2})
        result.append({**d, 'hopitaux': d_hops, 'enclos': d_encs})
    return jsonify(result)

@app.route('/api/catastrophes', methods=['GET'])
def get_cats():
    return jsonify(query("SELECT c.*,p.nom pn,p.population_rurale FROM catastrophes c LEFT JOIN provinces p ON c.province_id=p.id ORDER BY c.created_at DESC"))

@app.route('/api/catastrophes', methods=['POST'])
def create_cat():
    d=request.json
    prov=query("SELECT * FROM provinces WHERE id=?",(d['province_id'],))
    if not prov: return jsonify(error='Province introuvable'),400
    p,pr=TYPE_DEFAULTS.get(d['type'],TYPE_DEFAULTS['inondation']),prov[0]
    pv=round(pr['population_rurale']*(pr['tau_exp'] or p['tau_exp'])*(pr['tau_vuln'] or p['tau_vuln']))
    id_=execute("INSERT INTO catastrophes (type,province_id,niveau,description,pv_estime,d_crise,tau_dep,tau_bles,tau_grav,q_eau) VALUES (?,?,?,?,?,?,?,?,?,?)",(d['type'],d['province_id'],d.get('niveau',1),d.get('description',''),pv,p['d'],p['tau_dep'],p['tau_bles'],p['tau_grav'],p['q']))
    execute("INSERT INTO alertes (catastrophe_id,type,message,niveau) VALUES (?,?,?,?)",(id_,'declenchement',f"Catastrophe {d['type']} Niv.{d.get('niveau',1)} — {pr['nom']} — Pv: {pv:,} pers.",'critique'))
    return jsonify(id=id_,pv=pv)

@app.route('/api/catastrophes/<int:id>/cloturer', methods=['PUT'])
def cloturer(id):
    execute("UPDATE catastrophes SET statut='terminee',closed_at=CURRENT_TIMESTAMP WHERE id=?",(id,))
    return jsonify(ok=True)

@app.route('/api/stocks/calc')
def stocks_calc():
    pid=request.args.get('province_id'); typ=request.args.get('type','inondation')
    prov=query("SELECT * FROM provinces WHERE id=?",(pid,))
    if not prov: return jsonify(error='Province introuvable'),400
    p,pr=TYPE_DEFAULTS.get(typ,TYPE_DEFAULTS['inondation']),prov[0]
    d=int(request.args.get('d_crise',p['d']))
    r=calc_stocks(pr['population_rurale'],pr['tau_exp'] or p['tau_exp'],pr['tau_vuln'] or p['tau_vuln'],d,p['q'],p['tau_dep'],p['tau_bles'],p['tau_grav'])
    return jsonify(province=pr['nom'],type=typ,d_crise=d,**r)

@app.route('/api/stocks/entrepots')
def get_entrepots():
    return jsonify(query("SELECT e.*,p.nom pn,ROUND(e.eau_litres*100.0/e.eau_max,1) pe,ROUND(e.alim_tonnes*100.0/e.alim_max,1) pa,ROUND(e.kits*100.0/e.kits_max,1) pk,ROUND(e.tentes*100.0/e.tentes_max,1) pt FROM entrepots e JOIN provinces p ON e.province_id=p.id ORDER BY p.nom"))

@app.route('/api/stocks/entrepots/<int:id>', methods=['PUT'])
def update_entrepot(id):
    d=request.json
    execute("UPDATE entrepots SET eau_litres=?,alim_tonnes=?,kits=?,tentes=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",(d.get('eau_litres'),d.get('alim_tonnes'),d.get('kits'),d.get('tentes'),id))
    return jsonify(ok=True)

@app.route('/api/routes/dijkstra', methods=['POST'])
def route_dijkstra():
    d=request.json or {}
    zones=d.get('zones',['Z_AitHamza','Z_Tizi','Z_Agoudi'])
    dist_d,prev=dijkstra_solve(ROAD_GRAPH,'Depot_BM')
    results=[]
    for z in zones:
        path=build_path(prev,z) if z in dist_d else []
        ok=dist_d.get(z,float('inf'))!=float('inf')
        results.append({'zone':z,'chemin':path,'cout':round(dist_d.get(z,0),1) if ok else None,'ok':ok})
    return jsonify(results=results)

@app.route('/api/routes/vrp', methods=['POST'])
def route_vrp():
    d=request.json or {}
    cat_id=d.get('catastrophe_id')
    bl=query("SELECT * FROM blesses WHERE catastrophe_id=? AND statut!='soigne'",(cat_id,)) if cat_id else query("SELECT * FROM blesses WHERE statut!='soigne'")
    hops=query("SELECT * FROM hopitaux")
    bl.sort(key=lambda b:{'critique':3,'grave':2,'stable':1}.get(b['etat'],0),reverse=True)
    assignments=[]
    for b in bl:
        lat,lng=get_douar_coords(b.get('douar',''),b['province_id'])
        H=h_star(lat,lng,hops)
        if H: execute("UPDATE blesses SET hopital_id=?,eta_min=?,statut='en_route' WHERE id=?",(H['id'],H['eta_min'],b['id']))
        assignments.append(dict(patient=b['ref_patient'],etat=b['etat'],hopital=H['nom'] if H else '—',eta=H['eta_min'] if H else None,distance_km=H['distance_km'] if H else None,ok=bool(H)))
    return jsonify(total=len(bl),assignments=assignments)

@app.route('/api/routes/tsp', methods=['POST'])
def route_tsp():
    """TSP sur les betail_ops planifiées de la DB."""
    d=request.json or {}
    cat_id=d.get('catastrophe_id')
    ops=query("SELECT * FROM betail_ops WHERE catastrophe_id=? AND statut IN ('planifie','en_cours')",(cat_id,)) if cat_id else query("SELECT * FROM betail_ops WHERE statut IN ('planifie','en_cours')")
    enclos_list=query("SELECT * FROM enclos")
    if not ops:
        return jsonify(tour=[],total_km=0,message="Aucune opération bétail planifiée.")
    return jsonify(solve_tsp_from_ops(ops,enclos_list))

@app.route('/api/blesses')
def get_blesses():
    cat_id=request.args.get('cat_id')
    q_str="SELECT b.*,p.nom pn,h.nom hn FROM blesses b LEFT JOIN provinces p ON b.province_id=p.id LEFT JOIN hopitaux h ON b.hopital_id=h.id"
    q_str+=" WHERE b.catastrophe_id=?" if cat_id else ""
    q_str+=" ORDER BY CASE b.etat WHEN 'critique' THEN 1 WHEN 'grave' THEN 2 ELSE 3 END, b.created_at"
    return jsonify(query(q_str,(cat_id,)) if cat_id else query(q_str))

@app.route('/api/blesses', methods=['POST'])
def add_blesse():
    d = request.json
    # Déclarer toutes les variables AVANT toute utilisation
    douar_nom    = (d.get('douar') or 'Douar inconnu').strip()
    province_id  = int(d.get('province_id') or 2)
    etat         = d.get('etat', 'stable')
    type_blessure= d.get('type_blessure', '')
    cat_id       = int(d.get('catastrophe_id') or 1)
    ref          = f"PAT-{int(time.time()*1000) % 1000000:06d}"

    # Calcul H* avec coordonnées précises du douar
    hops = query("SELECT * FROM hopitaux")
    lat, lng = get_douar_coords(douar_nom, province_id)
    H = h_star(lat, lng, hops)

    id_ = execute(
        "INSERT INTO blesses (catastrophe_id,ref_patient,douar,province_id,etat,type_blessure,hopital_id,eta_min,statut) VALUES (?,?,?,?,?,?,?,?,?)",
        (cat_id, ref, douar_nom, province_id, etat, type_blessure,
         H['id'] if H else None,
         H['eta_min'] if H else None,
         'en_route' if H else 'en_attente')
    )
    return jsonify(id=id_, ref_patient=ref, hopital=H['nom'] if H else None,
                   distance_km=H['distance_km'] if H else None, eta_min=H['eta_min'] if H else None)

@app.route('/api/blesses/<int:id>/statut', methods=['PUT'])
def update_blesse(id):
    execute("UPDATE blesses SET statut=? WHERE id=?",(request.json.get('statut'),id))
    return jsonify(ok=True)

@app.route('/api/hopitaux')
def get_hopitaux():
    return jsonify(query("SELECT h.*,p.nom pn,(h.lits_total-h.lits_occupe) dispo,ROUND(h.lits_occupe*100.0/h.lits_total,1) occ FROM hopitaux h JOIN provinces p ON h.province_id=p.id"))

@app.route('/api/hopitaux/<int:id>', methods=['PUT'])
def update_hopital(id):
    execute("UPDATE hopitaux SET lits_occupe=? WHERE id=?",(request.json.get('lits_occupe'),id))
    return jsonify(ok=True)

@app.route('/api/enclos')
def get_enclos():
    return jsonify(query("SELECT enc.*,p.nom pn,(enc.capacite-enc.occupe) dispo,ROUND(enc.occupe*100.0/enc.capacite,1) pct FROM enclos enc JOIN provinces p ON enc.province_id=p.id"))

@app.route('/api/enclos/<int:id>', methods=['PUT'])
def update_enclos(id):
    execute("UPDATE enclos SET occupe=? WHERE id=?",(request.json.get('occupe'),id))
    return jsonify(ok=True)

@app.route('/api/betail')
def get_betail():
    cat_id=request.args.get('cat_id')
    q_str="SELECT bo.*,p.nom pn,enc.nom en FROM betail_ops bo LEFT JOIN provinces p ON bo.province_id=p.id LEFT JOIN enclos enc ON bo.enclos_id=enc.id"
    q_str+=" WHERE bo.catastrophe_id=?" if cat_id else ""
    q_str+=" ORDER BY bo.created_at DESC"
    return jsonify(query(q_str,(cat_id,)) if cat_id else query(q_str))

@app.route('/api/betail/declarer', methods=['POST'])
def declarer_betail():
    d = request.json
    douar_nom   = (d.get('douar') or 'Douar inconnu').strip()
    province_id = int(d.get('province_id') or 2)
    pv_douar    = int(d.get('pv_douar') or 0)
    nb_tetes    = int(d.get('nb_tetes') or 0) or max(1, round(pv_douar * 2.3))
    type_animal = d.get('type_animal', 'mixte')
    cat_id      = int(d.get('catastrophe_id') or 1)

    if nb_tetes <= 0:
        return jsonify(error='Saisissez le nombre de têtes ou la population du douar'), 400

    lat, lng = get_douar_coords(douar_nom, province_id)
    enclos_list = query("SELECT * FROM enclos")
    E = e_star(lat, lng, enclos_list, nb_tetes)

    id_ = execute(
        "INSERT INTO betail_ops (catastrophe_id,douar,province_id,nb_tetes,type_animal,enclos_id,distance_km,statut) VALUES (?,?,?,?,?,?,?,?)",
        (cat_id, douar_nom, province_id, nb_tetes, type_animal,
         E['id'] if E else None, E['distance_km'] if E else None, 'planifie')
    )
    execute("INSERT INTO alertes (catastrophe_id,type,message,niveau) VALUES (?,?,?,?)",
        (cat_id,'betail',f"{nb_tetes:,} têtes — {douar_nom} → {E['nom'] if E else 'aucun enclos'} ({E['distance_km']} km)",'info'))
    return jsonify(id=id_, douar=douar_nom, nb_tetes=nb_tetes,
                   enclos=E['nom'] if E else None, enclos_id=E['id'] if E else None,
                   distance_km=E['distance_km'] if E else None)

@app.route('/api/betail/<int:id>/statut', methods=['PUT'])
def update_betail(id):
    statut=request.json.get('statut')
    op=query("SELECT * FROM betail_ops WHERE id=?",(id,))
    execute("UPDATE betail_ops SET statut=? WHERE id=?",(statut,id))
    if statut=='livre' and op:
        execute("UPDATE enclos SET occupe=occupe+? WHERE id=?",(op[0]['nb_tetes'],op[0]['enclos_id']))
    return jsonify(ok=True)

@app.route('/api/alertes')
def get_alertes():
    return jsonify(query("SELECT a.*,p.nom pn FROM alertes a LEFT JOIN catastrophes c ON a.catastrophe_id=c.id LEFT JOIN provinces p ON c.province_id=p.id ORDER BY a.created_at DESC LIMIT 60"))

@app.route('/api/alertes/<int:id>/lu', methods=['PUT'])
def mark_lu(id):
    execute("UPDATE alertes SET lu=1 WHERE id=?",(id,)); return jsonify(ok=True)

@app.route('/api/alertes/mark-all', methods=['PUT'])
def mark_all():
    execute("UPDATE alertes SET lu=1"); return jsonify(ok=True)

@app.route('/api/stats')
def stats():
    provs=query("SELECT * FROM provinces")
    scenarios=[]
    for typ,p in TYPE_DEFAULTS.items():
        t=dict(type=typ,pv=0,eau_ML=0,alim_t=0,tentes=0)
        for pr in provs:
            r=calc_stocks(pr['population_rurale'],p['tau_exp'],p['tau_vuln'],p['d'],p['q'],p['tau_dep'],p['tau_bles'],p['tau_grav'])
            t['pv']+=r['Pv']; t['eau_ML']+=r['eau_L']; t['alim_t']+=r['alim_t']; t['tentes']+=r['tentes']
        t['eau_ML']=round(t['eau_ML']/1e6,1); t['alim_t']=round(t['alim_t']); scenarios.append(t)
    return jsonify(scenarios=scenarios,total_pop=sum(p['population_rurale'] for p in provs),provinces=provs)

@app.route('/')
def index():
    return send_from_directory('../frontend','index.html')

@app.route('/<path:path>')
def static_files(path):
    fp=os.path.join(os.path.dirname(__file__),'../frontend',path)
    if os.path.isfile(fp): return send_from_directory(os.path.join(os.path.dirname(__file__),'../frontend'),path)
    return send_from_directory('../frontend','index.html')

if __name__=='__main__':
    init_db()
    print("\n  CatastroGest v3 -> http://localhost:5000\n")
    app.run(debug=False,port=5000,host='0.0.0.0')
