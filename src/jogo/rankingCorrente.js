// src/jogo/rankingCorrente.js
// Rankings da Corrente dos Musicais: o do mes e os recordes de todos os tempos.
// O navegador so le; quem grava e a /api/corrente.

import { collection, doc, getCountFromServer, getDoc, getDocs, limit, orderBy, query, where } from "firebase/firestore"
import { db } from "../firebase"

export const MINIMO_RANKING = 6 // mesmo valor de api/corrente.js
export const GERAL = "geral"     // recordes: valem desde janeiro de 2027 (ver api/corrente.js)
const NO_TOPO = 20, NO_TOPO_GERAL = 10

// Mes no horario de Brasilia, ex.: "2026-12"
export function mesAtual() {
  const partes = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).formatToParts(new Date())
  const valor = (tipo) => partes.find((p) => p.type === tipo).value
  return `${valor("year")}-${valor("month")}`
}
export const nomeDoMes = () => new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", month: "long" })

// quadro: um mes ("2027-01") ou GERAL
const participantes = (quadro) => collection(db, "correnteRanking", quadro, "participantes")

export async function lerMinhaMarca(uid, quadro = mesAtual()) {
  const snap = await getDoc(doc(participantes(quadro), uid))
  return snap.exists() ? snap.data().pontos || 0 : 0
}

// Os 20 primeiros do mes ou os 10 maiores recordes. Empate: fica na frente quem fez antes.
export async function lerRanking(quadro) {
  const snap = await getDocs(query(participantes(quadro), orderBy("pontos", "desc"), limit(quadro === GERAL ? NO_TOPO_GERAL : NO_TOPO)))
  return snap.docs
    .map((d) => ({ uid: d.id, ...d.data() }))
    .sort((a, b) => b.pontos - a.pontos || (a.em?.toMillis?.() || 0) - (b.em?.toMillis?.() || 0))
}

export async function lerPosicao(pontos, quadro) {
  const snap = await getCountFromServer(query(participantes(quadro), where("pontos", ">", pontos)))
  return snap.data().count + 1
}

export async function chamarRanking(usuario, corpo) {
  const token = await usuario.getIdToken()
  const resp = await fetch("/api/corrente", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(corpo),
  })
  const dados = await resp.json().catch(() => null)
  if (!resp.ok || !dados?.ok) {
    if (!dados && window.location.hostname === "localhost") throw new Error("O ranking só grava no site publicado, não no localhost.")
    throw new Error(dados?.erro || "Não foi possível falar com o ranking agora. Tente de novo.")
  }
  return dados
}

// "Agora nao": so volta a convidar, neste mes, acima desse numero de acertos
const CHAVE_RECUSA = "corrente-mcdb-recusa"
export function lerRecusa() {
  try { const r = JSON.parse(localStorage.getItem(CHAVE_RECUSA)); return r?.mes === mesAtual() ? r.n : 0 } catch { return 0 }
}
export function gravarRecusa(n) {
  try { localStorage.setItem(CHAVE_RECUSA, JSON.stringify({ mes: mesAtual(), n })) } catch { /* sem armazenamento, vale so nesta visita */ }
}

// Corrente guardada enquanto a pessoa faz login: em alguns celulares o Google
// recarrega a pagina, e sem isto a pontuacao se perderia.
const CHAVE_ESPERA = "corrente-mcdb-espera"
export function guardarEspera(elos) {
  try { sessionStorage.setItem(CHAVE_ESPERA, JSON.stringify({ elos, em: Date.now() })) } catch { /* segue sem guardar */ }
}
export function lerEspera() {
  try { const e = JSON.parse(sessionStorage.getItem(CHAVE_ESPERA)); return e && Date.now() - e.em < 15 * 60 * 1000 ? e.elos : null } catch { return null }
}
export function limparEspera() {
  try { sessionStorage.removeItem(CHAVE_ESPERA) } catch { /* nada a limpar */ }
}

// Navegador de dentro de aplicativo: o Google bloqueia o login ali
export const dentroDeApp = () => /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|TikTok|musical_ly|BytedanceWebview|Messenger|; wv/.test(navigator.userAgent || "")
