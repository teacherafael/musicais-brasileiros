// src/indiceHome.js
// Leitura única do índice da Home.
//
// Existem dois índices, gerados juntos pelo Admin.jsx:
//   ÍNDICE LEVE (indices/home-leve): só o que a Home mostra ao abrir (capa,
//     título, ano, direção, em cartaz). Usado só pela Home, por lerIndiceLeve().
//   ÍNDICE COMPLETO (indices/home e partes): inclui elenco, equipe e músicos.
//     Usado pelas outras páginas e pela busca da Home, por lerIndiceHome().
//
// ── Índice completo ──────────────────────────────────────────────────────────
// O índice pode estar dividido em partes, para nunca bater no limite de 1 MiB
// por documento do Firestore:
//   indices/home    -> primeira parte, com o campo "partes" (quantas existem)
//   indices/home-2  -> segunda parte
//   indices/home-3  -> terceira parte, e assim por diante
//
// Enquanto houver uma parte só, custa 1 leitura, como sempre custou.
// Todas as páginas devem ler os índices por aqui, nunca direto pelo getDoc.

import { doc, getDoc } from "firebase/firestore"
import { db } from "./firebase"

// Devolve { itens, total, atualizadoEm, partes } com todos os itens juntos,
// ou null se o índice não existir.
export async function lerIndiceHome() {
  const snap = await getDoc(doc(db, "indices", "home"))
  if (!snap.exists()) return null

  const dados = snap.data()
  if (!Array.isArray(dados.itens)) return null

  const partes = Number(dados.partes) || 1
  let itens = dados.itens

  if (partes > 1) {
    const extras = await Promise.all(
      Array.from({ length: partes - 1 }, (_, i) =>
        getDoc(doc(db, "indices", `home-${i + 2}`))
      )
    )
    extras.forEach((s, i) => {
      if (s.exists() && Array.isArray(s.data().itens)) {
        itens = itens.concat(s.data().itens)
      } else {
        console.error(`indices/home-${i + 2} não encontrado: o índice está incompleto.`)
      }
    })
  }

  return { ...dados, itens }
}

// ── Índice leve ──────────────────────────────────────────────────────────────

const CHAVE_LEVE = "mcdb-indice-leve-v1"
const ESPERA_MAXIMA = 15000

// Monta o documento indices/home-leve a partir dos itens do índice completo.
// Os itens vão como um texto JSON só, que é menor e mais rápido de ler.
// Para a Home mostrar um campo novo ao abrir, ele precisa entrar aqui.
export function montarIndiceLeve(itens, agora) {
  const leves = itens.map(m => ({
    id: m.id,
    titulo: m.titulo,
    capa: m.capa,
    ano: m.ano,
    direcao: m.direcao,
    ...(m.totalVotos ? { totalVotos: m.totalVotos, somaEstrelas: m.somaEstrelas } : {}),
    ...(m.popularidade ? { popularidade: m.popularidade } : {}),
    ...(m.totalLikes ? { totalLikes: m.totalLikes } : {}),
    ...(m.destaque ? { destaque: true } : {}),
    ...(m.recomendadoMC ? { recomendadoMC: true } : {}),
    ...(m.cartaz ? { cartaz: m.cartaz } : {}),
    ...(m.dataCriacao ? { dataCriacao: m.dataCriacao } : {})
  }))
  return { json: JSON.stringify({ geradoEm: agora.getTime(), itens: leves }), total: itens.length, atualizadoEm: agora }
}

// Confere o texto e devolve os campos omitidos (zeros e falsos) ao valor padrão
function abrirLeve(texto) {
  const dados = JSON.parse(texto)
  if (!Array.isArray(dados.itens) || dados.itens.length === 0) return null
  return {
    geradoEm: dados.geradoEm,
    itens: dados.itens.map(m => ({
      totalVotos: 0, somaEstrelas: 0, popularidade: 0, totalLikes: 0,
      destaque: false, recomendadoMC: false, dataCriacao: null, ...m
    }))
  }
}

// Última cópia do índice leve guardada neste aparelho, ou null.
export function lerLeveGuardado() {
  try {
    const texto = localStorage.getItem(CHAVE_LEVE)
    return texto ? abrirLeve(texto) : null
  } catch {
    return null
  }
}

// Busca o índice leve e guarda uma cópia no aparelho. Custa 1 leitura.
// Usa um pedido HTTP comum, e não o getDoc, porque o getDoc espera o sistema de
// login terminar de iniciar, o que pode demorar no celular. O índice é público.
// Devolve null se o documento ainda não existir; dá erro se a rede falhar.
export async function lerIndiceLeve() {
  const { projectId, apiKey } = db.app.options
  const controle = new AbortController()
  const relogio = setTimeout(() => controle.abort(), ESPERA_MAXIMA)
  try {
    const resposta = await fetch(
      `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/indices/home-leve?key=${apiKey}`,
      { signal: controle.signal }
    )
    if (resposta.status === 404) return null
    if (!resposta.ok) throw new Error(`indices/home-leve respondeu ${resposta.status}`)
    const texto = (await resposta.json()).fields?.json?.stringValue
    if (!texto) return null
    const leve = abrirLeve(texto)
    if (leve) {
      try { localStorage.setItem(CHAVE_LEVE, texto) } catch { /* sem espaço ou navegação privada */ }
    }
    return leve
  } finally {
    clearTimeout(relogio)
  }
}
