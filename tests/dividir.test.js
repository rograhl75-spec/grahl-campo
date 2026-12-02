import { describe, it, expect } from 'vitest';
import { planoDivisao, partirAfastamentos, postoServe } from '../src/dividirVinculo.js';

describe('dividir vínculo', () => {
  const d = { empresa: 'TCGL', inicio: '1997-03-05', fim: '2015-05-06', cargo: 'Motorista e cobrador', fonte: 'PPP ev. 1', afastamentos: '12/04/2015 a 04/05/2015 – B91\n01/09/2001 a 20/09/2001 – B31' };
  it('ajusta as datas e copia o resto', () => {
    const { antiga, nova } = planoDivisao(d, { data: '2001-09-10', cargo: 'Motorista de micro-ônibus', cbo: '7824-10' });
    expect(antiga.fim).toBe('2001-09-09');
    expect(nova.inicio).toBe('2001-09-10');
    expect(nova.fim).toBe('2015-05-06');
    expect(nova.fonte).toBe('PPP ev. 1');
    expect(nova.cbo).toBe('7824-10');
    expect(antiga.afastamentos).toBe('01/09/2001 a 09/09/2001 – B31');
    expect(nova.afastamentos).toBe('12/04/2015 a 04/05/2015 – B91\n10/09/2001 a 20/09/2001 – B31');
  });
  it('recusa data fora do vínculo', () => {
    expect(() => planoDivisao(d, { data: '1990-01-01', cargo: 'x' })).toThrow(/depois do início/);
    expect(() => planoDivisao(d, { data: '2016-01-01', cargo: 'x' })).toThrow(/até o fim/);
  });
  it('posto de uma função só fica com a fase dela', () => {
    expect(postoServe('Cobrador de ônibus – veículo paradigma', 'Cobrador de ônibus')).toBe(true);
    expect(postoServe('Cobrador de ônibus – veículo paradigma', 'Motorista de ônibus')).toBe(false);
    expect(postoServe('Motorista e cobrador de ônibus', 'Motorista de ônibus')).toBe(true);
  });
  it('afastamento que atravessa a data é partido', () => {
    expect(partirAfastamentos('01/01/2001 a 31/01/2001 – B31', '2001-01-15')).toEqual({ antes: '01/01/2001 a 14/01/2001 – B31', depois: '15/01/2001 a 31/01/2001 – B31' });
  });
});
