// src/teatrosBanco.js
// Junta os teatros do arquivo (src/data/teatros.js) com os cadastrados ou
// editados no admin, que ficam no documento indices/teatros do Firestore:
//
//   { lista: { "id-do-teatro": { nomeOficial, aliases, endereco, bairro, cidade, salas, palcoVariavel } } }
//
// Se o mesmo id existir nos dois lugares, vale o do banco. O resultado é
// gravado no próprio array "teatros", então quem já usa
// encontrarTeatroPorNome() ou "teatros" não precisa mudar nada.

import { useSyncExternalStore } from "react"
import { doc, getDoc, runTransaction } from "firebase/firestore"
import { db } from "./firebase"
import { teatros } from "./data/teatros"

const BASE = teatros.slice()
const refTeatros = () => doc(db, "indices", "teatros")

// Mesma comparação do encontrarTeatroPorNome()
export const chaveNome = (s) => (s || "").trim().toLowerCase()

// Comparação sem acento, para pegar "Candido" e "Cândido"
export const semAcento = (s) =>
  (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase()

// ── Estado (avisa as páginas quando a lista muda) ────────────────────────────
let estado = { versao: 0, carregado: false }
const ouvintes = new Set()

function avisar() {
  estado = { versao: estado.versao + 1, carregado: true }
  ouvintes.forEach((f) => f())
}

function assinar(f) {
  ouvintes.add(f)
  return () => ouvintes.delete(f)
}

// { versao, carregado }: "carregado" vira true quando a leitura do banco
// termina, mesmo que tenha falhado (nesse caso valem os teatros do arquivo).
export function useTeatros() {
  return useSyncExternalStore(assinar, () => estado)
}

// ── Junção arquivo + banco ───────────────────────────────────────────────────
function montarTeatro(id, d) {
  const salas = Array.isArray(d.salas) ? d.salas.filter(Boolean) : []
  return {
    id,
    nomeOficial: d.nomeOficial || "",
    aliases: Array.isArray(d.aliases) ? d.aliases.filter(Boolean) : [],
    endereco: d.endereco || "",
    bairro: d.bairro || "",
    cidade: d.cidade || "",
    ...(salas.length > 0 ? { salas } : {}),
    ...(d.palcoVariavel === true ? { palcoVariavel: true } : {}),
  }
}

function juntar(lista) {
  const doBanco = lista || {}
  const idsBase = new Set(BASE.map((t) => t.id))
  return [
    ...BASE.map((t) => (doBanco[t.id] ? montarTeatro(t.id, doBanco[t.id]) : t)),
    ...Object.keys(doBanco).filter((id) => !idsBase.has(id)).sort().map((id) => montarTeatro(id, doBanco[id])),
  ]
}

function aplicar(lista) {
  teatros.splice(0, teatros.length, ...juntar(lista))
}

// ── Leitura (1 vez por visita). Nunca dá erro para quem chama. ───────────────
let leitura = null

export function carregarTeatros(forcar = false) {
  if (leitura && !forcar) return leitura
  leitura = getDoc(refTeatros())
    .then((snap) => { aplicar(snap.exists() ? snap.data().lista : {}) })
    .catch((e) => {
      console.error("Não foi possível ler os teatros do banco; usando a lista já carregada.", e)
      leitura = null
    })
    .then(avisar)
  return leitura
}

// ── Gravação (só admin, pelas regras do Firestore) ───────────────────────────
function gerarId(nome, cidade, usados) {
  const slug = (s) => semAcento(s).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
  const base = slug(nome) || "teatro"
  if (!usados.has(base)) return base
  const comCidade = `${base}-${slug(cidade)}`
  if (!usados.has(comCidade)) return comCidade
  let n = 2
  while (usados.has(`${comCidade}-${n}`)) n++
  return `${comCidade}-${n}`
}

// Nome que já pertence a outro teatro: devolve { nome, teatro } ou null.
export function acharConflito(dados, idAtual, todos = teatros) {
  for (const nome of [dados.nomeOficial, ...dados.aliases]) {
    const dono = todos.find(
      (t) => t.id !== idAtual && [t.nomeOficial, ...t.aliases].some((n) => semAcento(n) === semAcento(nome))
    )
    if (dono) return { nome, teatro: dono }
  }
  return null
}

// id vazio = teatro novo. Confere de novo com o banco na hora de gravar, para
// dois admins salvando ao mesmo tempo não criarem o mesmo teatro.
export async function salvarTeatro(id, dados, uid) {
  const resultado = await runTransaction(db, async (tx) => {
    const snap = await tx.get(refTeatros())
    const lista = snap.exists() ? snap.data().lista || {} : {}
    const todos = juntar(lista)

    const conflito = acharConflito(dados, id, todos)
    if (conflito) throw new Error(`"${conflito.nome}" já pertence a ${conflito.teatro.nomeOficial} (${conflito.teatro.cidade}).`)

    const idFinal = id || gerarId(dados.nomeOficial, dados.cidade, new Set(todos.map((t) => t.id)))
    const registro = { ...dados, editadoPor: uid || "", editadoEm: new Date() }
    tx.set(refTeatros(), { lista: { [idFinal]: registro }, atualizadoEm: new Date() }, { merge: true })
    return { id: idFinal, lista: { ...lista, [idFinal]: registro } }
  })
  aplicar(resultado.lista)
  avisar()
  return resultado.id
}
