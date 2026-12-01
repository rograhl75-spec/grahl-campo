import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { PROIBIDOS } from '../src/conferenciaTexto.js';

// texto fixo do app (modelos, quadros, petições): nenhuma citação que o signatário não usa. Linhas de instrução
// que proíbem a citação ("não cite", "nunca cite") e a biblioteca de consulta (data/) ficam de fora.
const arquivos = [];
const andar = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) { if (f !== 'data') andar(p); } else if (/\.(js|jsx)$/.test(f) && f !== 'conferenciaTexto.js') arquivos.push(p); } };
andar(path.resolve(__dirname, '../src'));

describe('citações proibidas no texto fixo do app', () => {
  it('nenhum modelo cita art. 285, art. 287 § 4º, Tema 174, 11/10/2001, "certificado vigente" ou GFIP 00/04', () => {
    const achados = [];
    for (const p of arquivos) {
      fs.readFileSync(p, 'utf8').split('\n').forEach((l, i) => {
        for (const { re } of PROIBIDOS) {
          re.lastIndex = 0; let m;
          while ((m = re.exec(l))) {
            const ctx = l.slice(Math.max(0, m.index - 100), m.index + 60);
            if (/n[ãa]o cite|nunca cite|n[ãa]o citar|nunca escreva|n[ãa]o "|revogad|n[ãa]o estime nem use|honorariosTabela|nem use essa express|n[ãa]o crie se[çc][ãa]o/i.test(ctx)) continue;
            achados.push(`${path.basename(p)}:${i + 1}: ${m[0]}`);
          }
        }
      });
    }
    expect(achados).toEqual([]);
  });
});
