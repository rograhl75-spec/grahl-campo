import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { gerarXlsx, col } from '../src/xlsx.js';
import { minutosAmostra } from '../src/memoriaCalculo.js';

describe('planilha .xlsx', () => {
  it('colunas e tempo de amostragem', () => {
    expect([col(0), col(25), col(26), col(27)]).toEqual(['A', 'Z', 'AA', 'AB']);
    expect(minutosAmostra('06:10:00')).toBe(370);
    expect(minutosAmostra('6h10')).toBe(370);
  });
  it('grava fórmula com o valor calculado, texto e mesclas', async () => {
    const blob = await gerarXlsx([{ nome: 'Ruído', linhas: [['Lavg', 84.6], [{ f: 'B1+16.61*LOG10(528/480)', v: 85.29, e: 'n1' }, { t: 'a < b & c' }]], mesclas: ['A3:B3'] }]);
    const z = await JSZip.loadAsync(await blob.arrayBuffer());
    const sh = await z.file('xl/worksheets/sheet1.xml').async('string');
    expect(sh).toContain('<f>B1+16.61*LOG10(528/480)</f><v>85.29</v>');
    expect(sh).toContain('a &lt; b &amp; c');
    expect(sh).toContain('<mergeCell ref="A3:B3"/>');
    expect(await z.file('xl/workbook.xml').async('string')).toContain('name="Ruído"');
  });
});
