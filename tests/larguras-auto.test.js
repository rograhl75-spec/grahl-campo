import { describe, it, expect } from 'vitest';
import { largurasAuto } from '../src/docx/ooxml.js';

// Dados sintéticos: quadro de 8 colunas com datas no meio de textos longos.
describe('larguras automáticas dos quadros', () => {
  it('nenhuma coluna fica estreita demais num quadro largo', () => {
    const cab = ['Código', 'Veículo ou posto', 'Família', 'Valores do paradigma', 'Jornada do laudo', 'Fonte', 'Instrumentos', 'Uso neste parecer'];
    const l = [cab,
      ['M162', 'Ford Cargo 815, baú carga seca', 'F3', 'Lavg 81,6 dB(A)', '12 h', 'Medição extrajudicial – 09/07/2024', 'Criffer Sonus 2 Plus SN 180601, cert. 07/05/2021, calibrador Instrutherm CAL-4000', 'Ruído – motorista de caminhão (01/09/1998 a 30/09/2009)'],
      ['Laminadora', 'Operador de máquina laminadora / auxiliar geral (recorte de pneus) – Laminadora de Pneus Ltda., Rod. PR-444, km 2', '—', 'Lavg (NEN) 88,2 dB(A), q = 5; dose projetada de 156,28 % para 8 h', 'Amostragem de 10 min 10 s, das 15h21 às 15h30 de 09/08/2018', 'Proc. 5000000-00.2016.4.04.7000 – 1ª Vara Federal – laudo de 08/11/2018', 'Dosímetro SN 180601, cert. de 05/06/2018; calibrador SN 150102209', 'Ruído – vínculo 1']];
    const ws = largurasAuto(l, 8);
    expect(ws.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 2);
    expect(Math.min(...ws)).toBeGreaterThan(0.09);
  });
});
