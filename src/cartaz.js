// ============================================================================
// cartaz.js
// Regras do "Em cartaz": quando um musical entra e sai do carrossel da Home,
// quando aparece "Estreia" e "Últimas sessões", e a cidade de cada temporada.
//
// Arquivo "puro" (sem Firebase e sem React), usado pela Home, pela página do
// musical e pelo gerador do índice no Admin. As datas são sempre texto no
// formato "AAAA-MM-DD" (o mesmo do <input type="date">), então dá para
// comparar direto como texto.
// ============================================================================

import { encontrarTeatroPorNome } from "./data/teatros"

// Quantos dias antes da estreia o musical já entra no carrossel, com "Estreia DD/MM"
export const DIAS_ANTES_DA_ESTREIA = 30

// Quantos dias antes do fim aparece "Últimas sessões"
export const DIAS_ULTIMAS_SESSOES = 7

// Data de hoje no fuso de São Paulo, em "AAAA-MM-DD"
export function dataDeHojeSP() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())
}

export function somarDias(iso, dias) {
  const [a, m, d] = iso.split("-").map(Number)
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10)
}

// "2026-02-22" -> "22/02"
export function dataCurta(iso) {
  if (!iso) return ""
  const [, m, d] = iso.split("-")
  return `${d}/${m}`
}

// "São Paulo - SP" -> "São Paulo"
export function cidadeCurta(cidade) {
  return (cidade || "").split(" - ")[0].trim()
}

// Cidade completa ("São Paulo - SP") a partir do nome do teatro, pelo teatros.js
export function cidadeDoTeatro(nomeTeatro) {
  const t = encontrarTeatroPorNome(nomeTeatro)
  return t ? t.cidade : ""
}

// Limpa as temporadas do editor antes de gravar. Só o teatro é obrigatório:
// sem início, a temporada conta como já estreada.
export function limparTemporadas(lista) {
  return (lista || [])
    .map(t => ({
      teatro: (t.teatro || "").trim(),
      inicio: (t.inicio || "").trim(),
      fim: (t.fim || "").trim(),
      horarios: (t.horarios || "").trim(),
      linkIngressos: (t.linkIngressos || "").trim(),
    }))
    .filter(t => t.teatro)
    .sort((a, b) => (a.inicio < b.inicio ? -1 : 1))
}

// Versão enxuta que vai para o índice da Home (só o necessário para o carrossel).
// Temporadas já encerradas não entram, para o índice não crescer à toa.
export function cartazParaIndice(temporadas) {
  const hoje = dataDeHojeSP()
  return limparTemporadas(temporadas).filter(t => !t.fim || t.fim >= hoje).map(t => ({
    inicio: t.inicio,
    fim: t.fim,
    cidade: cidadeCurta(cidadeDoTeatro(t.teatro)),
  }))
}

// Situação de uma temporada em relação a hoje:
// "encerrada", "em-cartaz", "estreia-proxima" (até DIAS_ANTES_DA_ESTREIA) ou "futura"
// Sem data de início = já estreou. Sem data de fim = sem data para acabar.
export function situacaoTemporada(t, hoje) {
  if (!t) return null
  if (t.fim && t.fim < hoje) return "encerrada"
  if (!t.inicio || t.inicio <= hoje) return "em-cartaz"
  if (t.inicio <= somarDias(hoje, DIAS_ANTES_DA_ESTREIA)) return "estreia-proxima"
  return "futura"
}

export function ehUltimasSessoes(t, hoje) {
  return situacaoTemporada(t, hoje) === "em-cartaz" && !!t.fim && t.fim <= somarDias(hoje, DIAS_ULTIMAS_SESSOES)
}

// Qual temporada coloca o musical no carrossel: a que está em cartaz;
// se nenhuma estiver, a próxima estreia dentro da janela. Sem nenhuma, null.
export function temporadaDoCarrossel(temporadas, hoje) {
  const lista = Array.isArray(temporadas) ? temporadas : []
  const emCartaz = lista.find(t => situacaoTemporada(t, hoje) === "em-cartaz")
  if (emCartaz) return { temporada: emCartaz, situacao: "em-cartaz", ultimas: ehUltimasSessoes(emCartaz, hoje) }
  const estreia = lista
    .filter(t => situacaoTemporada(t, hoje) === "estreia-proxima")
    .sort((a, b) => (a.inicio < b.inicio ? -1 : 1))[0]
  if (estreia) return { temporada: estreia, situacao: "estreia-proxima", ultimas: false }
  return null
}

// Temporadas que aparecem no bloco "Onde ver" (todas que não acabaram)
export function temporadasVisiveis(temporadas, hoje) {
  return (Array.isArray(temporadas) ? temporadas : [])
    .filter(t => situacaoTemporada(t, hoje) !== "encerrada")
    .sort((a, b) => (a.inicio < b.inicio ? -1 : 1))
}
