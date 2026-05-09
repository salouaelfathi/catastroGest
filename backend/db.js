const Database = require('better-sqlite3');
const path = require('path');
const db = new Database(path.join(__dirname, 'data.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS provinces (
  id INTEGER PRIMARY KEY,
  nom TEXT NOT NULL,
  population_rurale INTEGER NOT NULL,
  tau_exp REAL DEFAULT 0.35,
  tau_vuln REAL DEFAULT 0.28
);
CREATE TABLE IF NOT EXISTS entrepots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  province_id INTEGER REFERENCES provinces(id),
  nom TEXT NOT NULL,
  eau_litres INTEGER DEFAULT 0, eau_max INTEGER DEFAULT 10000000,
  alim_tonnes REAL DEFAULT 0,  alim_max REAL DEFAULT 2000,
  kits INTEGER DEFAULT 0,      kits_max INTEGER DEFAULT 500,
  tentes INTEGER DEFAULT 0,    tentes_max INTEGER DEFAULT 3000,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS catastrophes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  province_id INTEGER REFERENCES provinces(id),
  niveau INTEGER DEFAULT 1,
  statut TEXT DEFAULT 'active',
  description TEXT,
  pv_estime INTEGER DEFAULT 0,
  d_crise INTEGER DEFAULT 7,
  tau_dep REAL, tau_bles REAL, tau_grav REAL, q_eau INTEGER DEFAULT 15,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  closed_at DATETIME
);
CREATE TABLE IF NOT EXISTS blesses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  catastrophe_id INTEGER REFERENCES catastrophes(id),
  ref_patient TEXT UNIQUE NOT NULL,
  douar TEXT,
  province_id INTEGER REFERENCES provinces(id),
  etat TEXT NOT NULL DEFAULT 'stable',
  type_blessure TEXT,
  hopital_id INTEGER REFERENCES hopitaux(id),
  eta_min INTEGER,
  statut TEXT DEFAULT 'en_attente',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS hopitaux (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nom TEXT NOT NULL,
  province_id INTEGER REFERENCES provinces(id),
  lits_total INTEGER NOT NULL,
  lits_occupe INTEGER DEFAULT 0,
  lat REAL, lng REAL
);
CREATE TABLE IF NOT EXISTS enclos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nom TEXT NOT NULL,
  province_id INTEGER REFERENCES provinces(id),
  capacite INTEGER NOT NULL,
  occupe INTEGER DEFAULT 0,
  type_animal TEXT DEFAULT 'mixte'
);
CREATE TABLE IF NOT EXISTS betail_ops (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  catastrophe_id INTEGER REFERENCES catastrophes(id),
  douar TEXT NOT NULL,
  province_id INTEGER REFERENCES provinces(id),
  nb_tetes INTEGER NOT NULL,
  type_animal TEXT DEFAULT 'mixte',
  enclos_id INTEGER REFERENCES enclos(id),
  distance_km REAL,
  statut TEXT DEFAULT 'planifie',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS routes_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  catastrophe_id INTEGER,
  type_algo TEXT,
  origine TEXT, destination TEXT,
  chemin TEXT, cout REAL, temps_min INTEGER,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS alertes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  catastrophe_id INTEGER,
  type TEXT, message TEXT NOT NULL,
  niveau TEXT DEFAULT 'info',
  lu INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
`);

if (db.prepare('SELECT COUNT(*) as n FROM provinces').get().n === 0) {
  const ip = db.prepare('INSERT INTO provinces VALUES (?,?,?,?,?)');
  ip.run(1,'Béni Mellal',235928,0.35,0.28);
  ip.run(2,'Azilal',449696,0.35,0.28);
  ip.run(3,'Fquih Ben Salah',288746,0.25,0.20);
  ip.run(4,'Khouribga',134169,0.30,0.25);
  ip.run(5,'Khénifra',104878,0.30,0.40);

  const ih = db.prepare('INSERT INTO hopitaux (nom,province_id,lits_total,lits_occupe,lat,lng) VALUES (?,?,?,?,?,?)');
  ih.run('CHR Béni Mellal',1,320,198,32.3373,-6.3498);
  ih.run('Hôp. Provincial Azilal',2,120,54,31.9699,-6.5695);
  ih.run('Hôp. Provincial Khouribga',4,180,158,32.8833,-6.9166);
  ih.run('CHP Khénifra',5,140,49,32.9333,-5.6833);
  ih.run('Hôp. Fquih Ben Salah',3,90,38,32.5000,-6.6833);

  const ie = db.prepare('INSERT INTO entrepots (province_id,nom,eau_litres,eau_max,alim_tonnes,alim_max,kits,kits_max,tentes,tentes_max) VALUES (?,?,?,?,?,?,?,?,?,?)');
  ie.run(1,'Entrepôt Béni Mellal',5600000,9200000,420,700,180,220,1200,2000);
  ie.run(2,'Entrepôt Azilal',3200000,13200000,445,810,67,81,1420,2204);
  ie.run(3,'Entrepôt Fquih B.S.',7800000,8600000,480,540,200,230,1800,1900);
  ie.run(4,'Entrepôt Khouribga',9200000,9500000,390,400,180,185,1600,1650);
  ie.run(5,'Entrepôt Khénifra',7100000,7800000,320,360,140,155,1300,1400);

  const ien = db.prepare('INSERT INTO enclos (nom,province_id,capacite,occupe,type_animal) VALUES (?,?,?,?,?)');
  ien.run('Enclos E₁ — Béni Mellal',1,120000,86400,'bovins');
  ien.run('Enclos E₂ — Azilal',2,200000,88000,'mixte');
  ien.run('Enclos E₃ — Khouribga',4,60000,57000,'ovins');
  ien.run('Enclos E₄ — Khénifra',5,80000,28000,'caprins');

  db.prepare(`INSERT INTO catastrophes (type,province_id,niveau,statut,description,pv_estime,d_crise,tau_dep,tau_bles,tau_grav,q_eau)
    VALUES ('inondation',2,2,'active','Crue Oued El-Abid — 3 douars isolés',44070,7,0.30,0.15,0.05,15)`).run();

  const ib = db.prepare('INSERT INTO blesses (catastrophe_id,ref_patient,douar,province_id,etat,type_blessure,hopital_id,eta_min,statut) VALUES (?,?,?,?,?,?,?,?,?)');
  ib.run(1,'PAT-001','Douar Aït Hamza',2,'critique','Noyade',1,38,'en_route');
  ib.run(1,'PAT-002','Douar Tizi N\'Aït',2,'critique','Trauma',1,41,'en_route');
  ib.run(1,'PAT-003','Agoudi N\'Lhaj',2,'grave','Fracture',2,62,'arrive');
  ib.run(1,'PAT-004','Douar Aït Hamza',2,'stable','Hypothermie',null,null,'en_attente');

  const ia = db.prepare('INSERT INTO alertes (catastrophe_id,type,message,niveau) VALUES (?,?,?,?)');
  ia.run(1,'stock','Stock eau Azilal sous 50% du requis SPHERE','critique');
  ia.run(1,'route','Route P8 coupée — recalcul en cours','warning');
  ia.run(1,'betail','320 têtes évacuées vers Enclos E₂','info');

  const ibop = db.prepare('INSERT INTO betail_ops (catastrophe_id,douar,province_id,nb_tetes,type_animal,enclos_id,distance_km,statut) VALUES (?,?,?,?,?,?,?,?)');
  ibop.run(1,'Douar Aït Hamza',2,4280,'mixte',2,8,'livre');
  ibop.run(1,'Douar Tizi N\'Aït',2,6140,'bovins',2,14,'en_cours');
  ibop.run(1,'Agoudi N\'Lhaj',2,3920,'caprins',1,34,'planifie');
}

module.exports = db;
