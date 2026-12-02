import { describe, it, expect } from 'vitest';
import { proximaData, laudoPendente } from '../src/ui/Casos.jsx';

const futuro = (dias) => { const d = new Date(); d.setDate(d.getDate() + dias); return d.toISOString().slice(0, 10); };

describe('prazo do laudo na agenda', () => {
  it('some depois de protocolado o laudo', () => {
    const d = { fase: 'Laudo / parecer em elaboração', prazoLaudo: futuro(14) };
    expect(laudoPendente(d)).toBe(true);
    expect(proximaData(d)?.[0]).toBe('Laudo');
    const entregue = { ...d, laudoData: futuro(0), fase: 'Aguardando manifestação / esclarecimentos' };
    expect(laudoPendente(entregue)).toBe(false);
    expect(proximaData(entregue)).toBe(null);
    expect(laudoPendente({ ...d, laudoData: futuro(0) })).toBe(false);
  });
});
