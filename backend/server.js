const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

app.use((req, res, next) => {
  const t = new Date().toISOString().slice(11,19);
  res.on('finish', () => console.log(`[${t}] ${req.method} ${req.path} ${res.statusCode}`));
  next();
});

app.use('/api', require('./routes'));
app.use(express.static(path.join(__dirname,'../frontend')));
app.get('*', (req,res) => {
  if (!req.path.startsWith('/api'))
    res.sendFile(path.join(__dirname,'../frontend/index.html'));
});
app.use((err,req,res,next) => res.status(500).json({error:err.message}));

app.listen(PORT, () => {
  console.log(`\n  ✓ CatastroGest → http://localhost:${PORT}\n`);
});
