import { describe, it, expect } from 'vitest';
import { tabela } from '../src/docx/ooxml.js';

const jcs = (xml) => [...xml.matchAll(/<w:tr>.*?<\/w:tr>/gs)].slice(1).map((r) => [...r[0].matchAll(/<w:tc>.*?<w:jc w:val="(\w+)"/gs)].map((m) => m[1]));

describe('alinhamento dos quadros', () => {
  it('quadro de duas colunas: as duas à esquerda, mesmo com datas curtas e texto longo', () => {
    const longo = 'Empresa paradigma, Rua Exemplo, 330, Jardim Teste, Cidade/UF; trajeto em ruas urbanas e periurbanas pavimentadas';
    const xml = tabela([['Campo', 'Informação'], ['Data', '11/08/2026'], ['Local', longo], ['Natureza', 'Perícia por similaridade']], { larguras: [0.3, 0.7] });
    expect(jcs(xml).flat().every((j) => j === 'left')).toBe(true);
  });
  it('nunca justifica texto dentro do quadro; colunas curtas seguem centralizadas', () => {
    const longo = 'Texto corrido bem longo que antes saía justificado no quadro e parecia centralizado na última linha, '.repeat(2);
    const xml = tabela([['Período', 'Descrição', 'Valor'], ['05/03/1997', longo, '92,6'], ['06/03/1997', longo, '90,5']]);
    const al = jcs(xml);
    expect(al.flat()).not.toContain('both');
    expect(al[0]).toEqual(['center', 'left', 'center']);
  });
});
