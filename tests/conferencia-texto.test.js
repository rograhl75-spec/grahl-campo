import { describe, it, expect } from 'vitest';
import { conferirTexto, avisoConferencia } from '../src/conferenciaTexto.js';

describe('conferência automática do texto do Claude', () => {
  it('marca citações proibidas e lembretes, sem mexer nas pendências', () => {
    const md = 'O EPI é dispensado até 03/12/1998 (art. 285, II). Ver TNU, Tema 174. Histograma desde 11/10/2001.\nLocal: confirmar o local da vistoria\nPendência: [[conferir: data do art. 285]]. Código GFIP 04 no período. Incerteza conforme o certificado vigente.';
    const r = conferirTexto(md);
    const motivos = r.achados.map((a) => a.motivo).join(' | ');
    expect(motivos).toMatch(/281, § 4º-A/);
    expect(motivos).toMatch(/Tema 174/);
    expect(motivos).toMatch(/art\. 292/);
    expect(motivos).toMatch(/Tabela 02/);
    expect(motivos).toMatch(/só o instrumento/);
    expect(r.md).toContain('[[conferir: data do art. 285]]'); // pendência intacta
    expect(r.md).toMatch(/art\. 285 \[\[conferir: art\. 285/);
    expect(avisoConferencia(r.achados)).toMatch(/Conferência automática/);
  });
  it('não acusa texto limpo nem o art. 285 do CPC', () => {
    expect(conferirTexto('Dispensa do art. 281, § 4º-A, da IN 128/2022. Art. 285 do CPC.').achados).toEqual([]);
    expect(conferirTexto('Os resultados a confirmar ficam no item 8.').achados).toEqual([]);
  });
});
