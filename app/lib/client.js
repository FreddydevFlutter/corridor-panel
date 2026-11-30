'use strict';
// CORRIDOR : une demande à l'agent par son socket Unix (une ligne JSON, une
// réponse JSON).

const net = require('net');
const { ErreurCorridor } = require('./commun');

function demander(chemin, demande, delai = 60000) {
  return new Promise((resoudre, rejeter) => {
    const s = net.connect(chemin);
    let tampon = '';
    let fini = false;
    const finir = (f) => {
      if (fini) return;
      fini = true;
      s.destroy();
      f();
    };
    s.setEncoding('utf8');
    s.setTimeout(delai, () => finir(() => rejeter(new ErreurCorridor('L\'agent ne répond pas (délai dépassé).', 504))));
    s.on('connect', () => s.write(`${JSON.stringify(demande)}\n`));
    s.on('data', (d) => {
      tampon += d;
      const i = tampon.indexOf('\n');
      if (i < 0) return;
      finir(() => {
        try {
          const r = JSON.parse(tampon.slice(0, i));
          if (r.ok) resoudre(r.resultat);
          else rejeter(new ErreurCorridor(r.erreur, r.code || 500));
        } catch (e) {
          rejeter(new ErreurCorridor(`Réponse illisible de l'agent : ${e.message}`, 502));
        }
      });
    });
    s.on('error', (e) => finir(() => rejeter(new ErreurCorridor(
      e.code === 'ENOENT' || e.code === 'ECONNREFUSED'
        ? 'L\'agent de CORRIDOR est arrêté : systemctl restart corridor-agent'
        : `Agent injoignable : ${e.message}`, 503,
    ))));
    s.on('end', () => finir(() => rejeter(new ErreurCorridor('L\'agent a fermé la connexion.', 502))));
  });
}

module.exports = { demander };
