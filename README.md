# CatastroGest — Plateforme de Gestion des Catastrophes Naturelles
## Région Béni Mellal-Khénifra · Milieu Rural

---

## Démarrage rapide

### Prérequis
- Python 3.8+
- pip

### Installation (une seule fois)
```bash
pip install flask
```

### Lancer la plateforme
```bash
python3 backend/app.py
```

Ouvrir dans le navigateur : **http://localhost:5000**

---

## Architecture

```
catastrogest/
├── backend/
│   ├── app.py        ← Serveur Flask + API REST complète
│   ├── data.db       ← Base SQLite (créée automatiquement au 1er lancement)
│   └── README.md
├── frontend/
│   ├── index.html    ← App shell SPA
│   ├── css/
│   │   └── style.css
│   └── js/
│       └── app.js    ← Router + toutes les pages
└── README.md
```

---

## Pages disponibles

| Page | Description |
|------|-------------|
| **Tableau de bord** | KPIs temps réel, alertes actives, stocks, triage, enclos |
| **Catastrophes** | Déclarer, suivre, clôturer — Pv calculé automatiquement |
| **Stocks & Entrepôts** | Calculateur SPHERE/OMS, état des 5 entrepôts provinciaux |
| **Optimisation routes** | Dijkstra (stocks), VRP (blessés H*), TSP (bétail E*) |
| **Évacuation médicale** | Triage πᵢ, enregistrement blessés, hôpital H* automatique |
| **Sécurité bétail** | ρ_B = 2,3 têtes/pers., enclos E*, suivi des opérations |
| **Alertes** | Toutes les alertes système, marquage lu |
| **Statistiques** | 6 scénarios comparés, population HCP 2030 |

---

## API REST

| Méthode | Endpoint | Description |
|---------|----------|-------------|
| GET | `/api/dashboard` | Stats globales temps réel |
| GET | `/api/provinces` | 5 provinces HCP 2030 |
| GET/POST | `/api/catastrophes` | Liste + créer |
| PUT | `/api/catastrophes/:id/cloturer` | Clôturer |
| GET | `/api/stocks/calc?province_id=&type=` | Calculer besoins |
| GET | `/api/stocks/entrepots` | État des entrepôts |
| POST | `/api/routes/dijkstra` | Chemin optimal stocks |
| POST | `/api/routes/vrp` | Affectation blessés → H* |
| POST | `/api/routes/tsp` | Tournée bétail → E* |
| GET/POST | `/api/blesses` | Blessés + enregistrement |
| GET | `/api/hopitaux` | Hôpitaux + taux occupation |
| GET | `/api/enclos` | Enclos + capacités |
| GET | `/api/betail` | Opérations bétail |
| GET | `/api/alertes` | Alertes système |
| GET | `/api/stats` | 6 scénarios catastrophes |

---

## Données

- **Population rurale** : HCP 2030 (exactes)
- **Normes** : SPHERE 2018, OMS, FAO/PAM, UNHCR, ICRC
- **Algorithmes** : Dijkstra (Éq. 10.3), VRP H* (Éq. 10.8), TSP E* (Éq. 10.11)
- **Stocks** : Éq. 9.3 – 9.21 (coefficients ×1,20 eau · ×1,25 alim.)

---

## Équipe
- ديّاني سعاد · الفتحي سلوى
- Encadrant : العلوي محمد
- ENSA Béni Mellal · MTSPC'26
