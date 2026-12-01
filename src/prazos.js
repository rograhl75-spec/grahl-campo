// ======================================================================
// Prazos processuais: contagem em dias úteis (CPC, arts. 219 e 224), com os feriados nacionais (fixos e
// móveis, pela Páscoa) e o recesso forense de 20/12 a 20/01 (art. 220), em que os prazos ficam suspensos.
// Cada caso guarda uma lista de prazos (c.prazos): o que é, referência (mov./evento), data de início (leitura
// da intimação), dias, dias úteis ou corridos, vencimento (calculado ou digitado) e "feito".
// ======================================================================
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dia = (s) => new Date(`${String(s).slice(0, 10)}T12:00:00`);
const soma = (s, n) => { const d = dia(s); d.setDate(d.getDate() + n); return iso(d); };

// Páscoa (algoritmo de Meeus/Jones/Butcher)
function pascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), d0 = ((h + l - 7 * m + 114) % 31) + 1;
  return `${ano}-${String(mes).padStart(2, '0')}-${String(d0).padStart(2, '0')}`;
}
const cache = new Map();
export function feriadosNacionais(ano) {
  if (cache.has(ano)) return cache.get(ano);
  const p = pascoa(ano);
  const fixos = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'].map((x) => `${ano}-${x}`);
  // Carnaval (segunda e terça), Quarta-feira de Cinzas não; Sexta-feira Santa; Corpus Christi
  const moveis = [soma(p, -48), soma(p, -47), soma(p, -2), soma(p, 60)];
  const s = new Set([...fixos, ...moveis]);
  cache.set(ano, s);
  return s;
}
export const emRecesso = (s) => { const md = String(s).slice(5, 10); return md >= '12-20' || md <= '01-20'; };
export function ehDiaUtil(s, { extras = [] } = {}) {
  const d = dia(s); const w = d.getDay();
  if (w === 0 || w === 6) return false;
  if (feriadosNacionais(d.getFullYear()).has(String(s).slice(0, 10))) return false;
  if (extras.includes(String(s).slice(0, 10))) return false;
  return true;
}

// vencimento: o dia do começo não conta (a leitura/intimação); em dias úteis, contam só os úteis fora do recesso;
// em dias corridos, conta-se direto, e o vencimento em dia não útil (ou no recesso) passa para o próximo dia útil
export function venceEm({ inicio, dias, uteis = true, extras = [] } = {}) {
  const n = Number(String(dias ?? '').replace(',', '.'));
  if (!/^\d{4}-\d{2}-\d{2}/.test(String(inicio || '')) || !(n > 0)) return '';
  const util = (s) => ehDiaUtil(s, { extras }) && !emRecesso(s);
  let d = String(inicio).slice(0, 10);
  if (uteis) {
    let k = 0;
    while (k < n) { d = soma(d, 1); if (util(d)) k += 1; }
    return d;
  }
  d = soma(d, n);
  while (!util(d)) d = soma(d, 1);
  return d;
}

const hojeLocal = () => iso(new Date());
// dias úteis entre hoje e o vencimento (negativo = vencido)
export function diasUteisAte(venc, hoje = hojeLocal()) {
  if (!venc) return null;
  if (venc === hoje) return 0;
  const passo = venc > hoje ? 1 : -1;
  let d = hoje, k = 0;
  while (d !== venc) { d = soma(d, passo); if (ehDiaUtil(d) && !emRecesso(d)) k += passo; }
  return k;
}

// prazos do caso: a lista (c.prazos) com o vencimento calculado
export function prazosDoCaso(c = {}) {
  const lista = (Array.isArray(c.prazos) ? c.prazos : []).filter((p) => p && !p.excluido);
  return lista.map((p) => ({ ...p, vence: String(p.venceManual || '').trim() || venceEm({ inicio: p.inicio, dias: p.dias, uteis: p.uteis !== false }) }));
}
export const prazosAbertos = (c = {}) => prazosDoCaso(c).filter((p) => !p.feito && p.vence);
