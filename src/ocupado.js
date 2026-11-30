// Tarefas longas em andamento (Claude, Gemini, conversão de áudio): a atualização automática do app espera
// elas terminarem para recarregar a página.
let n = 0;
export const emAndamento = () => n > 0;
export async function enquanto(fn) {
  n++;
  try { return await fn(); } finally { n--; }
}
