// src/pages/SeuMcdb.jsx
// "Seu MCDb": retrospectiva pessoal do usuário logado, no estilo Wrapped.
//
// Só abre para o próprio usuário (usa o uid de quem está logado, nunca da URL),
// porque mostra as notas em estrelas, que são privadas. O que sai para fora é
// o cartão de Stories, e só quando a pessoa decide compartilhar.
//
// Leituras: o índice da Home (já em cache na maioria das visitas), o "Já vi",
// as sessões, o documento do usuário e 1 leitura de voto por musical visto
// (o mesmo custo da aba "Avaliações" do perfil).

import { useEffect, useMemo, useState } from "react"
import { collection, getDocs, getDoc, doc } from "firebase/firestore"
import { onAuthStateChanged } from "firebase/auth"
import { useNavigate } from "react-router-dom"
import html2canvas from "html2canvas"
import { db, auth } from "../firebase"
import { lerIndiceHome } from "../indiceHome"
import { encontrarTeatroPorNome } from "../data/teatros"
import aliases from "../aliases.json"
import logoMcdb from "../assets/mcdb-logo-card.png"
import logoMusicalCast from "../assets/musical-cast-logo.png"

// ── Regras ───────────────────────────────────────────────────────────────────
// O "Já vi" não guarda data, e o site só existe desde 2026 (toda marcação e
// toda nota têm data de 2026). Por isso:
//   1. Entram direto só os musicais que ESTREARAM no ANO (campo "ano"; se
//      vazio, o ano do primeiro teatro, que é sempre a estreia).
//   2. Os que estrearam antes e tiveram temporada no ANO (cidade nova, como o
//      Wicked no Rio, ou volta em cartaz) aparecem numa lista para a própria
//      pessoa marcar se viu no ANO. Já vêm marcados se ela registrou sessão
//      com data no ANO.
const ANO = "2026"

// Exceções manuais: entram direto, sem precisar marcar.
// Use o id da URL da página do musical (/musical/ID).
const EXCECOES_DO_ANO = []
const MINIMO_VISTOS = 5       // libera a página
const MINIMO_AVALIADOS = 3    // mostra o bloco "Mais bem avaliados por você"
const MINIMO_APARICOES = 2    // artista ou teatro só entra com 2 ou mais musicais

// Mesmas constantes do Ranking.jsx (desempate pelo ranking geral do site)
const PESO = 5
const TETO_VOTOS = 60

const AZUL = "#0a2c59"
const OURO = "#F5C518"

// ── Funções auxiliares ───────────────────────────────────────────────────────
function normalizar(texto) {
  return (texto || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
}

// aliases.json: grafia alternativa (minúsculas) -> grafia oficial.
// Indexado sem acento para pegar variações de digitação.
const ALIASES = {}
Object.entries(aliases).forEach(([chave, oficial]) => {
  ALIASES[normalizar(chave)] = oficial
})

function nomeOficial(nome) {
  const limpo = (nome || "").replace(/\s+/g, " ").trim()
  return ALIASES[normalizar(limpo)] || limpo
}

function separarNomes(texto) {
  return (texto || "").split(/[,;\n]/).map(n => n.trim()).filter(Boolean)
}

function encurtar(texto, max) {
  const t = texto || ""
  return t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t
}

function formatarNota(n) {
  return String(n).replace(".", ",")
}

function capaPequena(url) {
  return (url || "").replace("-800.webp", "-400.webp")
}

// Chave de agrupamento de teatros: o id do teatros.js (junta nomes antigos,
// como Teatro Abril e Teatro Renault). Teatro não cadastrado: ignora
// "Teatro", "Teatro do/da/de" no começo.
function chaveTeatro(nome) {
  const t = encontrarTeatroPorNome(nome)
  if (t) return t.id
  return normalizar(nome).replace(/^teatro (do |da |de |dos |das )?/, "")
}

// Conta quantos musicais cada nome aparece (no máximo 1 vez por musical).
// listas: um array de nomes por musical visto.
function contarTop5(listas, chaveDe, preferir) {
  const mapa = {}
  listas.forEach(nomes => {
    const jaContados = new Set()
    nomes.forEach(bruto => {
      const nome = nomeOficial(bruto)
      const chave = chaveDe(nome)
      if (!chave || jaContados.has(chave)) return
      jaContados.add(chave)
      if (!mapa[chave]) mapa[chave] = { nome, qtd: 0 }
      else if (preferir) mapa[chave].nome = preferir(mapa[chave].nome, nome)
      mapa[chave].qtd += 1
    })
  })
  return Object.values(mapa)
    .filter(x => x.qtd >= MINIMO_APARICOES)
    .sort((a, b) => b.qtd - a.qtd || a.nome.localeCompare(b.nome, "pt-BR"))
    .slice(0, 5)
}

// Entre duas grafias do mesmo teatro, fica a que começa com "Teatro".
function preferirTeatro(atual, novo) {
  const atualTem = /^teatro /i.test(atual)
  const novoTem = /^teatro /i.test(novo)
  return !atualTem && novoTem ? novo : atual
}

// Teatro onde a pessoa viu:
//   1. o da sessão registrada (dado da própria pessoa);
//   2. senão, o teatro do ANO, mas SÓ se o musical passou por um teatro só no
//      ANO. Com dois ou mais (ex.: Rio e SP no mesmo ano), não dá para saber
//      qual a pessoa frequentou, e o musical fica fora do Top 5 de teatros.
function teatroDoMusical(m, sessoes) {
  const daSessao = (sessoes || []).map(s => (s.teatro || "").trim()).find(Boolean)
  if (daSessao) return daSessao
  const lista = Array.isArray(m.teatros) ? m.teatros.filter(t => Array.isArray(t.teatros) && t.teatros.length > 0) : []
  const doAno = lista.filter(t => String(t.ano || "").includes(ANO))
  const fonte = doAno.length > 0 ? doAno : lista.slice(0, 1)
  const nomes = fonte.flatMap(t => t.teatros).map(n => (n || "").trim()).filter(Boolean)
  if (nomes.length === 0) return (m.teatro || "").trim()
  const distintos = new Set(nomes.map(chaveTeatro))
  return distintos.size === 1 ? nomes[0] : ""
}

function anoDeEstreia(m) {
  const doCampo = String(m.ano || "").match(/\d{4}/)
  if (doCampo) return doCampo[0]
  const primeiro = Array.isArray(m.teatros) && m.teatros[0] ? String(m.teatros[0].ano || "").match(/\d{4}/) : null
  return primeiro ? primeiro[0] : ""
}

function cidadeDoTeatro(nome) {
  const t = encontrarTeatroPorNome(nome)
  return t ? t.cidade : ""
}

// Onde o musical esteve no ANO, para ajudar a pessoa a lembrar
// (ex.: "Em 2026: Rio de Janeiro - RJ"). Teatro sem cadastro aparece pelo nome.
function ondeEsteveNoAno(m) {
  const lista = Array.isArray(m.teatros) ? m.teatros.filter(t => String(t.ano || "").includes(ANO) && Array.isArray(t.teatros)) : []
  const lugares = []
  lista.forEach(t => t.teatros.forEach(nome => {
    const lugar = cidadeDoTeatro(nome) || (nome || "").trim()
    if (lugar && !lugares.includes(lugar)) lugares.push(lugar)
  }))
  return lugares.join(", ")
}

// Teve alguma temporada no ANO (usado para listar as voltas em cartaz)
function temporadaNoAno(m) {
  return Array.isArray(m.teatros) && m.teatros.some(t => String(t.ano || "").includes(ANO))
}

function entraNoAno(m) {
  return anoDeEstreia(m) === ANO || EXCECOES_DO_ANO.includes(m.id)
}

function montarResumo({ mapa, jaViIds, votos, sessoesPorMusical, top5Ids }) {
  const itens = Object.values(mapa)

  // Média geral do site, para o desempate pelo ranking bayesiano
  const somaVotos = itens.reduce((s, m) => s + (Number(m.totalVotos) || 0), 0)
  const somaEstrelasGeral = itens.reduce((s, m) => s + (Number(m.somaEstrelas) || 0), 0)
  const mediaGeral = somaVotos ? somaEstrelasGeral / somaVotos : 0
  const notaRanking = (m) => {
    const total = Number(m.totalVotos) || 0
    if (!total) return 0
    const R = (Number(m.somaEstrelas) || 0) / total
    const v = Math.min(total, TETO_VOTOS)
    return (v / (v + PESO)) * R + (PESO / (v + PESO)) * mediaGeral
  }
  const posicaoTop5 = (id) => {
    const i = top5Ids.indexOf(id)
    return i === -1 ? 99 : i
  }

  // 1. Mais bem avaliados por você
  const idsDoAno = new Set(jaViIds)
  const avaliados = votos
    .filter(v => idsDoAno.has(v.musicalId) && mapa[v.musicalId])
    .map(v => ({ ...mapa[v.musicalId], estrelas: Number(v.estrelas) || 0 }))
  const musicais = avaliados.length >= MINIMO_AVALIADOS
    ? avaliados
        .slice()
        .sort((a, b) =>
          b.estrelas - a.estrelas ||
          posicaoTop5(a.id) - posicaoTop5(b.id) ||
          notaRanking(b) - notaRanking(a)
        )
        .slice(0, 5)
    : []
  const cincoEstrelas = avaliados.filter(v => v.estrelas === 5).length

  // 2. Artistas que você mais viu em cena (elenco + elenco adicional)
  const vistos = jaViIds.map(id => mapa[id]).filter(Boolean)
  const artistas = contarTop5(
    vistos.map(m => [...separarNomes(m.elenco), ...separarNomes(m.elencoAdicional)]),
    normalizar
  )

  // 3. Teatros que você mais frequentou
  const teatros = contarTop5(
    vistos.map(m => {
      const t = teatroDoMusical(m, sessoesPorMusical[m.id])
      if (!t) return []
      const cadastrado = encontrarTeatroPorNome(t)
      return [cadastrado ? cadastrado.nomeOficial : t]
    }),
    chaveTeatro,
    preferirTeatro
  )

  return { total: jaViIds.length, musicais, cincoEstrelas, totalAvaliados: avaliados.length, artistas, teatros }
}

// ── Componente ───────────────────────────────────────────────────────────────
function SeuMcdb() {
  const navigate = useNavigate()
  const [usuario, setUsuario] = useState(null)
  const [authPronto, setAuthPronto] = useState(false)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(false)
  const [nome, setNome] = useState("")
  const [dados, setDados] = useState(null)        // dados carregados do banco
  const [extras, setExtras] = useState([])        // voltas em cartaz que a pessoa marcou como vistas no ANO
  const [gerandoCard, setGerandoCard] = useState(false)
  const [cardPronto, setCardPronto] = useState(null)
  const [toast, setToast] = useState(null)

  // Recalcula na hora quando a pessoa marca ou desmarca um musical do bloco
  // "Também esteve em cartaz". As marcações valem só enquanto a página está aberta.
  const resumo = useMemo(() => {
    if (!dados) return null
    return montarResumo({ ...dados, jaViIds: [...dados.baseIds, ...extras] })
  }, [dados, extras])

  function alternarExtra(id) {
    setExtras(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  }

  function mostrarToast(msg) {
    setToast(msg)
    setTimeout(() => setToast(null), 2500)
  }

  useEffect(() => {
    const parar = onAuthStateChanged(auth, (user) => {
      setUsuario(user)
      setAuthPronto(true)
    })
    return parar
  }, [])

  useEffect(() => {
    if (!authPronto) return
    if (!usuario) { setCarregando(false); return }

    async function carregar() {
      setCarregando(true)
      setErro(false)
      try {
        const uid = usuario.uid
        const [indice, jaViSnap, sessoesSnap, usuarioDoc] = await Promise.all([
          lerIndiceHome(),
          getDocs(collection(db, "usuarios", uid, "jaVi")),
          getDocs(collection(db, "usuarios", uid, "sessoesAssistidas")),
          getDoc(doc(db, "usuarios", uid)),
        ])

        const dadosUsuario = usuarioDoc.exists() ? usuarioDoc.data() : {}
        setNome(dadosUsuario.nomeCustom || usuario.displayName || dadosUsuario.nome || "")

        const mapa = {}
        ;(indice ? indice.itens : []).forEach(it => { if (it && it.id) mapa[it.id] = it })

        const sessoesPorMusical = {}
        sessoesSnap.docs.forEach(d => {
          const s = d.data()
          if (!s.musicalId) return
          if (!sessoesPorMusical[s.musicalId]) sessoesPorMusical[s.musicalId] = []
          sessoesPorMusical[s.musicalId].push(s)
        })

        const todosJaVi = jaViSnap.docs.map(d => d.data().musicalId || d.id).filter(id => mapa[id])

        // Entram direto: estreias do ANO e exceções
        const baseIds = todosJaVi.filter(id => entraNoAno(mapa[id]))

        // Estrearam antes e tiveram temporada no ANO: a própria pessoa diz se viu
        // neste ano. Já vêm marcados se ela registrou sessão com data no ANO.
        const candidatos = todosJaVi
          .filter(id => !entraNoAno(mapa[id]) && temporadaNoAno(mapa[id]))
          .map(id => ({ id, titulo: mapa[id].titulo || id, onde: ondeEsteveNoAno(mapa[id]) }))
          .sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"))
        const comSessaoNoAno = candidatos
          .filter(c => (sessoesPorMusical[c.id] || []).some(s => String(s.data || "").startsWith(ANO)))
          .map(c => c.id)
        setExtras(comSessaoNoAno)

        // Notas: só quem está logado lê o próprio voto (regra do Firestore)
        const idsComNota = [...baseIds, ...candidatos.map(c => c.id)]
        const votos = []
        const snaps = await Promise.all(
          idsComNota.map(mid => getDoc(doc(db, "musicais", mid, "votos", uid)).catch(() => null))
        )
        snaps.forEach((snap, i) => {
          if (snap && snap.exists()) votos.push({ musicalId: idsComNota[i], estrelas: snap.data().estrelas })
        })

        setDados({
          mapa,
          baseIds,
          candidatos,
          votos,
          sessoesPorMusical,
          top5Ids: Array.isArray(dadosUsuario.top5Ids) ? dadosUsuario.top5Ids : [],
        })
      } catch (e) {
        console.error("Erro ao montar o Seu MCDb:", e)
        setErro(true)
      } finally {
        setCarregando(false)
      }
    }
    carregar()
  }, [authPronto, usuario])

  // ── Cartão: gerar (1º toque) → preview → compartilhar (2º toque) ──
  // Mesmo fluxo do card do perfil: o Chrome no iOS perde o "gesto do usuário"
  // depois de awaits longos, então o navigator.share() roda num toque separado.
  async function gerarCard() {
    const el = document.getElementById("card-seu-mcdb")
    if (!el || gerandoCard) return
    setGerandoCard(true)
    el.style.display = "flex"

    const imgs = Array.from(el.querySelectorAll("img"))
    const originais = imgs.map(img => img.src)

    try {
      await Promise.all(
        imgs.map(async (img, i) => {
          const src = originais[i]
          if (!src || src.startsWith("data:")) return
          try {
            const resp = await fetch(src, { mode: "cors" })
            const blob = await resp.blob()
            const dataUrl = await new Promise((res, rej) => {
              const fr = new FileReader()
              fr.onload = () => res(fr.result)
              fr.onerror = rej
              fr.readAsDataURL(blob)
            })
            await new Promise(res => {
              img.onload = res
              img.onerror = res
              img.src = dataUrl
            })
          } catch {
            // se falhar, mantém o src original
          }
        })
      )

      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))

      const canvas = await html2canvas(el, {
        useCORS: true,
        backgroundColor: null,
        scale: 2,
        logging: false,
      })

      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"))
      if (!blob) throw new Error("canvas vazio")

      const nomeArquivo = `seu-mcdb-${ANO}.png`
      const arquivo = new File([blob], nomeArquivo, { type: "image/png" })
      setCardPronto({ arquivo, url: URL.createObjectURL(blob), nomeArquivo })
    } catch (err) {
      console.error("Erro ao gerar o cartão:", err)
      mostrarToast("Não foi possível gerar o cartão agora. Tente novamente.")
    } finally {
      imgs.forEach((img, i) => { img.src = originais[i] })
      el.style.display = "none"
      setGerandoCard(false)
    }
  }

  function fecharPreviewCard() {
    if (cardPronto) URL.revokeObjectURL(cardPronto.url)
    setCardPronto(null)
  }

  async function compartilharCardPronto() {
    if (!cardPronto) return
    // Nenhum await antes daqui: o gesto do toque precisa chegar "fresco".
    try {
      await navigator.share({ files: [cardPronto.arquivo] })
    } catch {
      // usuário cancelou
    }
  }

  function baixarCardPronto() {
    if (!cardPronto) return
    const link = document.createElement("a")
    link.download = cardPronto.nomeArquivo
    link.href = cardPronto.url
    link.click()
  }

  // ── Estados de espera e de bloqueio ──
  if (!authPronto || carregando) return <main><p>Carregando...</p></main>

  if (!usuario) {
    return (
      <main>
        <h1 className="page-title">Seu MCDb</h1>
        <p style={{ fontSize: "15px", color: "#555", lineHeight: "1.5" }}>
          Entre com sua conta do Google para ver os seus musicais.
        </p>
      </main>
    )
  }

  if (erro || !resumo) {
    return (
      <main>
        <h1 className="page-title">Seu MCDb</h1>
        <p style={{ fontSize: "15px", color: "#555" }}>Não foi possível carregar agora. Tente de novo em alguns minutos.</p>
      </main>
    )
  }

  // Bloco "Também esteve em cartaz": aparece na página e também na tela de
  // bloqueio, porque marcar esses musicais pode liberar a página.
  const blocoCandidatos = dados.candidatos.length > 0 && (
    <section style={{ background: "#fff", border: "1px solid #e8e8e4", borderRadius: "14px", padding: "18px", marginBottom: "16px", maxWidth: "560px" }}>
      <h2 style={{ fontFamily: "var(--fonte-titulo)", fontSize: "20px", color: AZUL, margin: "0 0 4px" }}>Também esteve em cartaz em {ANO}</h2>
      <p style={{ fontSize: "13px", color: "#666", lineHeight: "1.5", margin: "0 0 10px" }}>
        Você marcou estes musicais como "Já vi". Eles estrearam antes de {ANO}, mas voltaram ou chegaram a outra cidade em {ANO}. Marque só os que você viu em {ANO}.
      </p>
      {dados.candidatos.map(c => (
        <label key={c.id} style={{ display: "flex", alignItems: "center", gap: "12px", padding: "10px 0", borderBottom: "1px solid #f0f0ec", cursor: "pointer" }}>
          <input type="checkbox" checked={extras.includes(c.id)} onChange={() => alternarExtra(c.id)}
            style={{ width: "18px", height: "18px", accentColor: AZUL, flexShrink: 0, cursor: "pointer" }} />
          <span style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
            <span style={{ fontWeight: "600", fontSize: "15px" }}>{c.titulo}</span>
            {c.onde && <span style={{ fontSize: "12px", color: "#888" }}>Em {ANO}: {c.onde}</span>}
          </span>
        </label>
      ))}
    </section>
  )

  if (resumo.total < MINIMO_VISTOS) {
    const faltam = MINIMO_VISTOS - resumo.total
    return (
      <main>
        <button className="voltar" onClick={() => navigate(`/perfil/${usuario.uid}`)}>← Voltar ao perfil</button>
        <h1 className="page-title">Seu MCDb {ANO}</h1>
        <p style={{ fontSize: "15px", color: "#555", lineHeight: "1.6", maxWidth: "480px" }}>
          O Seu MCDb {ANO} fica disponível a partir de {MINIMO_VISTOS} musicais vistos em {ANO}.
          Até agora você tem {resumo.total}. {faltam === 1 ? "Falta 1." : `Faltam ${faltam}.`}
        </p>
        {blocoCandidatos}
        <a href="/" style={{ color: "#b8960a", fontWeight: "600", textDecoration: "none" }}>Explorar musicais →</a>
      </main>
    )
  }

  const { total, musicais, cincoEstrelas, artistas, teatros } = resumo
  const temLadoALado = artistas.length > 0 || teatros.length > 0

  const estiloSecao = { background: "#fff", border: "1px solid #e8e8e4", borderRadius: "14px", padding: "18px", marginBottom: "16px" }
  const estiloTituloSecao = { fontFamily: "var(--fonte-titulo)", fontSize: "20px", color: AZUL, margin: "0 0 12px" }
  const estiloLinha = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", padding: "8px 0", borderBottom: "1px solid #f0f0ec" }

  return (
    <main>
      {toast && (
        <div style={{ position: "fixed", bottom: "24px", left: "50%", transform: "translateX(-50%)", background: "#1a1a1a", color: OURO, padding: "12px 24px", borderRadius: "8px", fontSize: "14px", fontWeight: "500", zIndex: 999 }}>
          {toast}
        </div>
      )}

      <button className="voltar" onClick={() => navigate(`/perfil/${usuario.uid}`)}>← Voltar ao perfil</button>

      <div style={{ maxWidth: "560px" }}>
        <h1 className="page-title" style={{ marginBottom: "6px" }}>Seu MCDb {ANO}</h1>
        <p style={{ fontSize: "14px", color: "#666", lineHeight: "1.5", margin: "0 0 8px" }}>
          Só você vê esta página. Suas notas continuam privadas, a não ser que você compartilhe o cartão.
        </p>
        <p style={{ fontSize: "13px", color: "#888", lineHeight: "1.5", margin: "0 0 20px" }}>
          Entram os musicais que estrearam em {ANO} e que você marcou como "Já vi". Os que estrearam antes e voltaram ou chegaram a outra cidade em {ANO} entram se você marcar no fim da página.
        </p>

        <div style={{ background: AZUL, color: "#fff", borderRadius: "14px", padding: "20px", display: "flex", alignItems: "baseline", gap: "14px", marginBottom: "16px" }}>
          <span style={{ fontFamily: "var(--fonte-titulo)", fontWeight: "800", fontSize: "72px", lineHeight: "0.85", color: OURO }}>{total}</span>
          <span style={{ fontFamily: "var(--fonte-titulo)", fontWeight: "700", fontSize: "22px", lineHeight: "1.1" }}>musicais<br />vistos em {ANO}</span>
        </div>

        {musicais.length > 0 && (
          <section style={estiloSecao}>
            <h2 style={{ ...estiloTituloSecao, marginBottom: "4px" }}>Mais bem avaliados por você</h2>
            {cincoEstrelas > 0 && (
              <p style={{ fontSize: "13px", color: "#666", margin: "0 0 10px" }}>
                Em {ANO}, você deu 5 estrelas para {cincoEstrelas} {cincoEstrelas === 1 ? "musical" : "musicais"}.
              </p>
            )}
            {musicais.map((m, i) => (
              <a key={m.id} href={`/musical/${m.id}`} style={{ ...estiloLinha, justifyContent: "flex-start", textDecoration: "none", color: "inherit" }}>
                <span style={{ fontFamily: "var(--fonte-titulo)", fontWeight: "800", fontSize: "18px", width: "16px", color: "#9a9a9a" }}>{i + 1}</span>
                {m.capa
                  ? <img src={capaPequena(m.capa)} alt="" style={{ width: "36px", height: "48px", objectFit: "cover", borderRadius: "4px", flexShrink: 0 }} />
                  : <div style={{ width: "36px", height: "48px", background: "#d9dde4", borderRadius: "4px", flexShrink: 0 }} />}
                <span style={{ flex: 1, minWidth: 0, fontWeight: "600", fontSize: "15px", lineHeight: "1.25" }}>{m.titulo}</span>
                <span style={{ fontSize: "14px", fontWeight: "700", color: "#b8960a", whiteSpace: "nowrap" }}>★ {formatarNota(m.estrelas)}</span>
              </a>
            ))}
          </section>
        )}

        {artistas.length > 0 && (
          <section style={estiloSecao}>
            <h2 style={estiloTituloSecao}>Artistas que você mais viu em cena</h2>
            {artistas.map(a => (
              <a key={a.nome} href={`/pessoa/${encodeURIComponent(a.nome)}`} style={{ ...estiloLinha, textDecoration: "none", color: "inherit" }}>
                <span style={{ fontWeight: "600", fontSize: "15px" }}>{a.nome}</span>
                <span style={{ fontSize: "13px", color: "#666", whiteSpace: "nowrap" }}>{a.qtd} musicais</span>
              </a>
            ))}
          </section>
        )}

        {teatros.length > 0 && (
          <section style={estiloSecao}>
            <h2 style={estiloTituloSecao}>Teatros que você mais frequentou</h2>
            {teatros.map(t => (
              <div key={t.nome} style={estiloLinha}>
                <span style={{ fontWeight: "600", fontSize: "15px" }}>{t.nome}</span>
                <span style={{ fontSize: "13px", color: "#666", whiteSpace: "nowrap" }}>{t.qtd} musicais</span>
              </div>
            ))}
          </section>
        )}

        {blocoCandidatos}

        <button onClick={gerarCard} disabled={gerandoCard}
          style={{ width: "100%", height: "50px", border: "none", borderRadius: "12px", background: AZUL, color: "#fff", fontFamily: "var(--fonte-corpo)", fontWeight: "600", fontSize: "16px", cursor: gerandoCard ? "wait" : "pointer", opacity: gerandoCard ? 0.6 : 1, marginTop: "4px" }}>
          {gerandoCard ? "Gerando..." : "Gerar cartão para os Stories"}
        </button>
      </div>

      {/* Preview do cartão: o compartilhamento acontece aqui, num toque limpo */}
      {cardPronto && (
        <div onClick={fecharPreviewCard}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.88)", zIndex: 9999, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "20px", gap: "16px" }}>
          <img src={cardPronto.url} alt="Cartão do Seu MCDb" onClick={e => e.stopPropagation()}
            style={{ maxWidth: "100%", maxHeight: "62vh", borderRadius: "8px", boxShadow: "0 4px 24px rgba(0,0,0,0.5)" }} />
          <div onClick={e => e.stopPropagation()} style={{ display: "flex", gap: "10px", flexWrap: "wrap", justifyContent: "center" }}>
            {typeof navigator !== "undefined" && navigator.canShare && navigator.canShare({ files: [cardPronto.arquivo] }) && (
              <button onClick={compartilharCardPronto}
                style={{ padding: "12px 22px", background: OURO, color: "#1a1a1a", border: "none", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", fontWeight: "600", cursor: "pointer" }}>
                Compartilhar
              </button>
            )}
            <button onClick={baixarCardPronto}
              style={{ padding: "12px 22px", background: "transparent", color: "#fff", border: "1px solid #fff", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", fontWeight: "600", cursor: "pointer" }}>
              Baixar
            </button>
            <button onClick={fecharPreviewCard}
              style={{ padding: "12px 22px", background: "transparent", color: "#aaa", border: "1px solid #555", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", cursor: "pointer" }}>
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* Cartão oculto para exportação: 540x960 com scale 2 = 1080x1920 (Stories) */}
      <div id="card-seu-mcdb" style={{
        display: "none",
        position: "fixed", top: "-9999px", left: "-9999px",
        width: "540px", height: "960px", boxSizing: "border-box",
        padding: "48px 44px", background: AZUL, color: "#fff",
        fontFamily: "var(--fonte-corpo)", flexDirection: "column", gap: "22px", overflow: "hidden",
      }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <img src={logoMcdb} alt="MCDb" style={{ height: "55px", width: "auto", alignSelf: "flex-start" }} />
          <p style={{ margin: 0, fontSize: "17px", color: "#c9d4e6" }}>
            Os musicais de <span style={{ fontWeight: "600", color: "#fff" }}>{encurtar(nome || "você", 24)}</span> em {ANO}
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "baseline", gap: "14px", borderTop: "1px solid rgba(255,255,255,0.18)", borderBottom: "1px solid rgba(255,255,255,0.18)", padding: "14px 0" }}>
          <span style={{ fontFamily: "var(--fonte-titulo)", fontWeight: "800", fontSize: "95px", lineHeight: "0.85", color: OURO }}>{total}</span>
          <span style={{ fontFamily: "var(--fonte-titulo)", fontWeight: "700", fontSize: "28px", lineHeight: "1.05" }}>musicais<br />vistos em {ANO}</span>
        </div>

        {musicais.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: "7px" }}>
            <p style={{ margin: 0, fontSize: "13px", fontWeight: "600", letterSpacing: "1.5px", textTransform: "uppercase", color: OURO }}>Mais bem avaliados por você</p>
            {musicais.map((m, i) => (
              <div key={m.id} style={{ display: "flex", alignItems: "center", gap: "12px", height: "27px" }}>
                <span style={{ fontFamily: "var(--fonte-titulo)", fontWeight: "800", fontSize: "22px", width: "20px", color: "rgba(255,255,255,0.45)" }}>{i + 1}</span>
                <span style={{ flex: 1, fontFamily: "var(--fonte-titulo)", fontWeight: "700", fontSize: "20px", whiteSpace: "nowrap" }}>{encurtar(m.titulo, 30)}</span>
                <span style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "16px", fontWeight: "600" }}>
                  <svg width="15" height="15" viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" fill={OURO} /></svg>
                  {formatarNota(m.estrelas)}
                </span>
              </div>
            ))}
          </div>
        )}

        {temLadoALado && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "28px" }}>
            {artistas.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                <p style={{ margin: 0, fontSize: "13px", fontWeight: "600", letterSpacing: "1.5px", textTransform: "uppercase", color: OURO, lineHeight: "1.3" }}>Artistas que você<br />mais viu em cena</p>
                {artistas.map(a => (
                  <div key={a.nome}>
                    <p style={{ margin: 0, fontFamily: "var(--fonte-titulo)", fontWeight: "700", fontSize: "17px", lineHeight: "1.1" }}>{encurtar(a.nome, 40)}</p>
                    <p style={{ margin: 0, fontSize: "11px", color: "#c9d4e6" }}>{a.qtd} musicais</p>
                  </div>
                ))}
              </div>
            )}
            {teatros.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                <p style={{ margin: 0, fontSize: "13px", fontWeight: "600", letterSpacing: "1.5px", textTransform: "uppercase", color: OURO, lineHeight: "1.3" }}>Teatros que você<br />mais frequentou</p>
                {teatros.map(t => (
                  <div key={t.nome}>
                    <p style={{ margin: 0, fontFamily: "var(--fonte-titulo)", fontWeight: "700", fontSize: "17px", lineHeight: "1.1" }}>{encurtar(t.nome, 40)}</p>
                    <p style={{ margin: 0, fontSize: "11px", color: "#c9d4e6" }}>{t.qtd} musicais</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", alignItems: "center", gap: "7px" }}>
          <img src={logoMusicalCast} alt="Musical Cast" style={{ height: "26px", width: "auto" }} />
          <p style={{ margin: 0, fontSize: "12px", fontWeight: "600", color: "#c9d4e6" }}>mcdb.musicalcast.com.br</p>
        </div>
      </div>
    </main>
  )
}

export default SeuMcdb
