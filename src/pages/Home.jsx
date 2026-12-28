import { useEffect, useState, useRef, useCallback, useMemo } from "react"
import { collection, getDocs, getDoc, doc, setDoc, deleteDoc, addDoc, serverTimestamp, updateDoc, increment } from "firebase/firestore"
import { db, auth } from "../firebase"
import { useNavigate, useSearchParams } from "react-router-dom"
import { onAuthStateChanged } from "firebase/auth"
import CardMusical from "../components/CardMusical"
import { lerIndiceHome, lerIndiceLeve, lerLeveGuardado } from "../indiceHome"
import { dataDeHojeSP, dataCurta, temporadaDoCarrossel, cartazParaIndice } from "../cartaz"

const normalizar = (texto) => {
  const base = texto?.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim() ?? ""
  const semArtigo = base.replace(/^(o|a|os|as|um|uma|the|an)\s+/, "")
  return semArtigo.replace(/[.,;:!?"'()]/g, "").replace(/\s+/g, " ").trim()
}

const PESO_BAYESIANO = 5

function calcularMediaGeral(lista) {
  const comVotos = lista.filter(m => m.totalVotos > 0)
  if (comVotos.length === 0) return 0
  const totalSoma = comVotos.reduce((acc, m) => acc + m.somaEstrelas, 0)
  const totalVotos = comVotos.reduce((acc, m) => acc + m.totalVotos, 0)
  return totalVotos > 0 ? totalSoma / totalVotos : 0
}

function calcularNotaBayesiana(musical, mediaGeral) {
  const v = musical.totalVotos || 0
  const R = v > 0 ? musical.somaEstrelas / v : 0
  return (v / (v + PESO_BAYESIANO)) * R + (PESO_BAYESIANO / (v + PESO_BAYESIANO)) * mediaGeral
}

function ordenarPorBayesiana(lista) {
  const mediaGeral = calcularMediaGeral(lista)
  return [...lista].sort((a, b) => calcularNotaBayesiana(b, mediaGeral) - calcularNotaBayesiana(a, mediaGeral))
}

// Monta o carrossel EM CARTAZ: primeiro o que está em cartaz (pela data da
// temporada ou, para quem ainda não tem datas, pela estrela manual), na ordem
// bayesiana; depois as estreias próximas, da mais perto para a mais longe.
function montarDestaques(lista) {
  const hoje = dataDeHojeSP()
  const comCartaz = lista.map(m => ({ ...m, cartazAtual: temporadaDoCarrossel(m.cartaz, hoje) }))
  const emCartaz = comCartaz.filter(m =>
    m.cartazAtual?.situacao === "em-cartaz" || (m.destaque === true && !m.cartazAtual)
  )
  const estreias = comCartaz
    .filter(m => m.cartazAtual?.situacao === "estreia-proxima")
    .sort((a, b) => (a.cartazAtual.temporada.inicio < b.cartazAtual.temporada.inicio ? -1 : 1))
  return [...ordenarPorBayesiana(emCartaz), ...estreias]
}

// Legenda embaixo da capa no carrossel: cidade e até quando (ou data de estreia),
// e o selo "Últimas sessões" logo abaixo. O marginTop "auto" empurra a legenda
// para o pé do card, e "reservarSelo" guarda o espaço do selo nos cards que não
// têm, para a linha da cidade ficar na mesma altura em todos.
function LegendaCartaz({ info, reservarSelo }) {
  if (!info) return null
  const { temporada: t, situacao, ultimas } = info
  const estreia = situacao === "estreia-proxima"
  const texto = estreia ? `Estreia ${dataCurta(t.inicio)}` : t.fim ? `Até ${dataCurta(t.fim)}` : "Em cartaz"
  return (
    <div style={{ width: "140px", marginTop: "auto", paddingTop: "6px" }}>
      <p style={{ margin: 0, fontSize: "13px", color: "#555", lineHeight: 1.35 }}>
        {t.cidade && <span style={{ color: "#1a1a1a", fontWeight: 600 }}>{t.cidade} · </span>}
        <span style={estreia ? { color: "#b8960a", fontWeight: 700 } : undefined}>{texto}</span>
      </p>
      {ultimas ? (
        <span style={{ display: "inline-block", background: "#0a2c59", color: "#F5C518", fontSize: "13px", fontWeight: 700, lineHeight: "20px", borderRadius: "4px", padding: "2px 8px", marginTop: "6px" }}>Últimas sessões</span>
      ) : reservarSelo ? (
        <div style={{ height: "24px", marginTop: "6px" }} />
      ) : null}
    </div>
  )
}

function CardSkeletonPequeno() {
  return (
    <div style={{ width: "140px", flexShrink: 0, scrollSnapAlign: "start" }}>
      <div style={{ width: "140px", height: "200px", marginBottom: "10px", borderRadius: "6px", background: "linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%)", backgroundSize: "200% 100%", animation: "shimmer 1.2s infinite" }} />
      <div style={{ height: "16px", width: "80%", borderRadius: "4px", background: "linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%)", backgroundSize: "200% 100%", animation: "shimmer 1.2s infinite" }} />
    </div>
  )
}

function Home() {
  // Cópia do índice leve guardada no aparelho: quem já visitou vê as capas na hora
  const [guardado] = useState(lerLeveGuardado)
  const [musicais, setMusicais] = useState(() => guardado ? guardado.itens : [])
  const [destaques, setDestaques] = useState(() => guardado ? montarDestaques(guardado.itens) : [])
  const [cidadeCartaz, setCidadeCartaz] = useState("")
  const [searchParams, setSearchParams] = useSearchParams()
  const [buscaInput, setBuscaInput] = useState(searchParams.get("q") || "")
  const [busca, setBusca] = useState(searchParams.get("q") || "")
  const [ordenacao, setOrdenacao] = useState(searchParams.get("ordem") || "az")
  const [filtroAno, setFiltroAno] = useState(searchParams.get("ano") || "")
  const [ocultarVistos, setOcultarVistos] = useState(false)
  const [soPessoas, setSoPessoas] = useState(false)
  const [usuario, setUsuario] = useState(null)
  const [queroVerSet, setQueroVerSet] = useState(new Set())
  const [jaViSet, setJaViSet] = useState(new Set())
  const [visiveis, setVisiveis] = useState(24)
  const [carregando, setCarregando] = useState(!guardado)
  // Índice completo (elenco, equipe e músicos): só é baixado quando alguém vai buscar
  const pedidoCompletoRef = useRef(null)
  const completoProntoRef = useRef(false)
  const [estadoCompleto, setEstadoCompleto] = useState("parado") // parado | baixando | pronto | falhou
  const navigate = useNavigate()
  const [toast, setToast] = useState(null)

  const [listas, setListas] = useState([])
  const [musicaisNasListas, setMusicaisNasListas] = useState({})
  const [dropdownListasAberto, setDropdownListasAberto] = useState(null)

  const carrosselRef = useRef(null)
const [podePrev, setPodePrev] = useState(false)
const [podeNext, setPodeNext] = useState(true)

const carrosselDestaquesRef = useRef(null)
const [podeDestPrev, setPodeDestPrev] = useState(false)
const [podeDestNext, setPodeDestNext] = useState(true)

  const [contatoMensagem, setContatoMensagem] = useState("")
  const [contatoEnviando, setContatoEnviando] = useState(false)
  const [contatoEnviado, setContatoEnviado] = useState(false)

  function mostrarToast(msg) {
    setToast(msg)
    setTimeout(() => setToast(null), 2500)
  }

  function atualizarBotoes() {
    const el = carrosselRef.current
    if (!el) return
    setPodePrev(el.scrollLeft > 4)
    setPodeNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
  }
function atualizarBotoesDestaques() {
  const el = carrosselDestaquesRef.current
  if (!el) return
  setPodeDestPrev(el.scrollLeft > 4)
  setPodeDestNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
}

function scrollDestaques(direcao) {
  const el = carrosselDestaquesRef.current
  if (!el) return
  el.scrollBy({ left: direcao * 156 * 3, behavior: "smooth" })
  setTimeout(atualizarBotoesDestaques, 350)
}
  function scrollCarrossel(direcao) {
    const el = carrosselRef.current
    if (!el) return
    el.scrollBy({ left: direcao * 156 * 3, behavior: "smooth" })
    setTimeout(atualizarBotoes, 350)
  }

  useEffect(() => {
    const timer = setTimeout(() => { setBusca(buscaInput); setVisiveis(24) }, 300)
    return () => clearTimeout(timer)
  }, [buscaInput])

  useEffect(() => {
    const params = {}
    if (busca) params.q = busca
    if (ordenacao !== "az") params.ordem = ordenacao
    if (filtroAno) params.ano = filtroAno
    setSearchParams(params, { replace: true })
  }, [busca, ordenacao, filtroAno])

  useEffect(() => {
    onAuthStateChanged(auth, (user) => {
      setUsuario(user)
      if (user) {
        buscarQueroVer(user.uid)
        buscarJaVi(user.uid)
        buscarListas(user.uid)
      } else {
        setQueroVerSet(new Set())
        setJaViSet(new Set())
        setOcultarVistos(false)
        setListas([])
        setMusicaisNasListas({})
      }
    })
  }, [])

  async function buscarQueroVer(uid) {
    const snap = await getDocs(collection(db, "usuarios", uid, "queroVer"))
    setQueroVerSet(new Set(snap.docs.map(d => d.id)))
  }

  async function buscarJaVi(uid) {
    const snap = await getDocs(collection(db, "usuarios", uid, "jaVi"))
    setJaViSet(new Set(snap.docs.map(d => d.id)))
  }

  async function buscarListas(uid) {
    const snap = await getDocs(collection(db, "usuarios", uid, "listas"))
    const listasDados = snap.docs.map(d => ({ id: d.id, nome: d.data().nome }))
    setListas(listasDados)
    const mapa = {}
    for (const lista of listasDados) {
      const itensSnap = await getDocs(collection(db, "usuarios", uid, "listas", lista.id, "itens"))
      itensSnap.docs.forEach(d => {
        if (!mapa[d.id]) mapa[d.id] = new Set()
        mapa[d.id].add(lista.id)
      })
    }
    setMusicaisNasListas(mapa)
  }

  function aplicarLista(lista) {
    setMusicais(lista)
    setDestaques(montarDestaques(lista))
    setCarregando(false)
  }

  // Baixa o índice completo uma vez só. Devolve true se deu certo.
  const carregarCompleto = useCallback(() => {
    if (pedidoCompletoRef.current) return pedidoCompletoRef.current
    setEstadoCompleto("baixando")
    pedidoCompletoRef.current = (async () => {
      try {
        const indice = await lerIndiceHome()
        if (!indice) throw new Error("indices/home não encontrado")
        completoProntoRef.current = true
        aplicarLista(indice.itens.map(m => ({ ...m, dataCriacao: m.dataCriacao || null })))
        setEstadoCompleto("pronto")
        return true
      } catch (e) {
        console.error("Falha ao ler o índice completo:", e)
        pedidoCompletoRef.current = null // permite tentar de novo
        setEstadoCompleto("falhou")
        return false
      }
    })()
    return pedidoCompletoRef.current
  }, [])

  useEffect(() => {
    async function buscarMusicais() {
      try {
        const leve = await lerIndiceLeve()
        if (leve) {
          const mudou = !guardado || guardado.geradoEm !== leve.geradoEm
          if (mudou && !completoProntoRef.current) aplicarLista(leve.itens)
          return
        }
      } catch (e) {
        console.error("Falha ao ler o índice leve:", e)
        if (guardado) return // segue com a cópia do aparelho
      }
      // Sem índice leve: usa o completo e, em último caso, a coleção inteira
      if (await carregarCompleto()) return
      if (guardado) return
      const snapshot = await getDocs(collection(db, "musicais"))
      const lista = snapshot.docs.map(d => ({ id: d.id, ...d.data() }))
        .map(m => ({ ...m, cartaz: cartazParaIndice(m.temporadasCartaz) }))
      completoProntoRef.current = true
      aplicarLista(lista)
      setEstadoCompleto("pronto")
    }
    buscarMusicais()
  }, [])

  // Começou a buscar (ou abriu um link com busca): traz elenco, equipe e músicos
  useEffect(() => {
    if (buscaInput.trim() || soPessoas) carregarCompleto()
  }, [buscaInput, soPessoas])

  useEffect(() => { atualizarBotoes(); atualizarBotoesDestaques() }, [musicais])

  // Ao trocar a cidade do filtro, volta o carrossel para o começo
  useEffect(() => {
    const el = carrosselDestaquesRef.current
    if (el) el.scrollTo({ left: 0 })
    setTimeout(atualizarBotoesDestaques, 50)
  }, [cidadeCartaz])

  // Fecha o dropdown se clicar fora — mas ignora cliques no botão "+ Listas"
  useEffect(() => {
    if (!dropdownListasAberto) return
    function handler(e) {
      if (e.target.closest("[data-listas-dropdown]")) return
      if (e.target.closest(`[data-btn-listas="${dropdownListasAberto}"]`)) return
      setDropdownListasAberto(null)
    }
    document.addEventListener("mousedown", handler)
    return () => document.removeEventListener("mousedown", handler)
  }, [dropdownListasAberto])

  const handleToggleQueroVer = useCallback(async (e, musical) => {
    e.preventDefault(); e.stopPropagation()
    if (!usuario) return mostrarToast("Faça login para usar esta função.")
    const refQueroVer = doc(db, "usuarios", usuario.uid, "queroVer", musical.id)
    const refJaVi = doc(db, "usuarios", usuario.uid, "jaVi", musical.id)
    const mRef = doc(db, "musicais", musical.id)
    if (queroVerSet.has(musical.id)) {
      await deleteDoc(refQueroVer)
      setQueroVerSet(prev => { const next = new Set(prev); next.delete(musical.id); return next })
    } else {
      const saindoDoJaVi = jaViSet.has(musical.id)
      await setDoc(refQueroVer, { musicalId: musical.id, titulo: musical.titulo, capa: musical.capa || null, direcao: musical.direcao || "" })
      await deleteDoc(refJaVi)
      if (saindoDoJaVi) {
        try { await updateDoc(mRef, { popularidade: increment(-1) }) } catch (err) { console.error("popularidade", err) }
      }
      setQueroVerSet(prev => new Set(prev).add(musical.id))
      setJaViSet(prev => { const next = new Set(prev); next.delete(musical.id); return next })
    }
  }, [usuario, queroVerSet, jaViSet])

  const handleToggleJaVi = useCallback(async (e, musical) => {
    e.preventDefault(); e.stopPropagation()
    if (!usuario) return mostrarToast("Faça login para usar esta função.")
    const refJaVi = doc(db, "usuarios", usuario.uid, "jaVi", musical.id)
    const refQueroVer = doc(db, "usuarios", usuario.uid, "queroVer", musical.id)
    const mRef = doc(db, "musicais", musical.id)
    if (jaViSet.has(musical.id)) {
      await deleteDoc(refJaVi)
      try { await updateDoc(mRef, { popularidade: increment(-1) }) } catch (err) { console.error("popularidade", err) }
      setJaViSet(prev => { const next = new Set(prev); next.delete(musical.id); return next })
    } else {
      await setDoc(refJaVi, { musicalId: musical.id, titulo: musical.titulo, capa: musical.capa || null, direcao: musical.direcao || "" })
      await deleteDoc(refQueroVer)
      try { await updateDoc(mRef, { popularidade: increment(1) }) } catch (err) { console.error("popularidade", err) }
      setJaViSet(prev => new Set(prev).add(musical.id))
      setQueroVerSet(prev => { const next = new Set(prev); next.delete(musical.id); return next })
    }
  }, [usuario, jaViSet, queroVerSet])

  const handleAbrirDropdown = useCallback((e, musicalId) => {
    e.preventDefault(); e.stopPropagation()
    if (!usuario) return mostrarToast("Faça login para usar listas.")
    setDropdownListasAberto(prev => prev === musicalId ? null : musicalId)
  }, [usuario])

  const handleToggleNaLista = useCallback(async (e, musical, listaId) => {
    e.preventDefault(); e.stopPropagation()
    const ref = doc(db, "usuarios", usuario.uid, "listas", listaId, "itens", musical.id)
    const jaEsta = musicaisNasListas[musical.id]?.has(listaId)
    if (jaEsta) {
      await deleteDoc(ref)
      setMusicaisNasListas(prev => {
        const novo = { ...prev }
        const set = new Set(novo[musical.id])
        set.delete(listaId)
        novo[musical.id] = set
        return novo
      })
    } else {
      await setDoc(ref, { musicalId: musical.id, titulo: musical.titulo, capa: musical.capa || null, direcao: musical.direcao || "", adicionadoEm: serverTimestamp() })
      setMusicaisNasListas(prev => {
        const novo = { ...prev }
        const set = new Set(novo[musical.id] || [])
        set.add(listaId)
        novo[musical.id] = set
        return novo
      })
    }
  }, [usuario, musicaisNasListas])

  const handleCriarLista = useCallback(async (e, musical, nome, onDone) => {
    e.preventDefault(); e.stopPropagation()
    const nomeLimpo = nome.trim()
    if (!nomeLimpo) return
    const listaRef = await addDoc(collection(db, "usuarios", usuario.uid, "listas"), { nome: nomeLimpo, criadaEm: serverTimestamp(), publica: true })
    const listaId = listaRef.id
    await setDoc(doc(db, "usuarios", usuario.uid, "listas", listaId, "itens", musical.id), {
      musicalId: musical.id, titulo: musical.titulo, capa: musical.capa || null, direcao: musical.direcao || "", adicionadoEm: serverTimestamp()
    })
    setListas(prev => [...prev, { id: listaId, nome: nomeLimpo }])
    setMusicaisNasListas(prev => {
      const novo = { ...prev }
      const set = new Set(novo[musical.id] || [])
      set.add(listaId)
      novo[musical.id] = set
      return novo
    })
    onDone()
    mostrarToast(`Adicionado a "${nomeLimpo}"`)
  }, [usuario])

  async function enviarContato(e) {
    e.preventDefault()
    if (!usuario || !contatoMensagem.trim()) return
    setContatoEnviando(true)
    try {
      await addDoc(collection(db, "mensagens"), { nome: usuario.displayName || "", email: usuario.email || "", mensagem: contatoMensagem.trim(), userId: usuario.uid, data: serverTimestamp(), lida: false })
      setContatoEnviado(true); setContatoMensagem("")
    } catch (err) { mostrarToast("Erro ao enviar mensagem. Tente novamente.") }
    setContatoEnviando(false)
  }

  const mapaPessoas = useMemo(() => {
    const mapa = new Map()
    const add = (nome) => {
      const limpo = (nome || "").trim()
      if (!limpo) return
      const norm = normalizar(limpo)
      if (norm && !mapa.has(norm)) mapa.set(norm, limpo)
    }
    const camposCsv = ["elenco", "elencoAdicional", "direcao", "direcaoMusical", "producao", "versionista", "textoOriginal", "musicaOriginal"]
    musicais.forEach(m => {
      camposCsv.forEach(c => (m[c] || "").split(",").forEach(add))
      ;(m.equipeCriativa || []).forEach(item => (item.nomes || []).forEach(add))
      ;(m.musicos || []).forEach(item => (item.nomes || []).forEach(add))
    })
    return mapa
  }, [musicais])

  const termoPessoa = normalizar(busca)
  const pessoasSugeridas = termoPessoa.length >= 2
    ? [...mapaPessoas.entries()]
        .filter(([norm]) => norm.includes(termoPessoa))
        .map(([norm, nome]) => {
          let rel = 3
          if (norm === termoPessoa) rel = 0
          else if (norm.startsWith(termoPessoa)) rel = 1
          else if (norm.split(" ").some(p => p.startsWith(termoPessoa))) rel = 2
          return { nome, rel }
        })
        .sort((a, b) => a.rel - b.rel || a.nome.localeCompare(b.nome, "pt"))
        .slice(0, 6)
    : []

  const anos = [...new Set(musicais.map(m => m.ano).filter(Boolean))].sort((a, b) => b - a)
  const destaquesIds = new Set(destaques.map(m => m.id))
  const cidadesCartaz = [...new Set(destaques.map(m => m.cartazAtual?.temporada?.cidade).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt"))
  const filtroCidadeAtivo = cidadesCartaz.length >= 2 && cidadesCartaz.includes(cidadeCartaz)
  const destaquesVisiveis = filtroCidadeAtivo ? destaques.filter(m => m.cartazAtual?.temporada?.cidade === cidadeCartaz) : destaques
  const algumUltimas = destaquesVisiveis.some(m => m.cartazAtual?.ultimas)
  const recentesIds = [...musicais].filter(m => !destaquesIds.has(m.id)).sort((a, b) => (b.dataCriacao?.seconds || 0) - (a.dataCriacao?.seconds || 0))
  const buscaAtiva = busca.trim() !== "" || filtroAno !== ""
  const idsExcluidos = buscaAtiva ? new Set() : new Set([...destaquesIds])

  const musicaisFiltrados = musicais
    .filter(m => !idsExcluidos.has(m.id))
    .filter(musical => {
      const termos = normalizar(busca).split(" ").filter(Boolean)
      const tituloNorm = normalizar(musical.titulo)
      const camposPessoas = [musical.elenco, musical.elencoAdicional, musical.direcao, musical.direcaoMusical, musical.producao, musical.versionista, musical.textoOriginal, musical.musicaOriginal]
      const nomesEquipe = (musical.equipeCriativa || []).flatMap(item => item.nomes || [])
      const nomesMusicos = (musical.musicos || []).flatMap(item => item.nomes || [])
      const pessoasNorm = normalizar([...camposPessoas, ...nomesEquipe, ...nomesMusicos].filter(Boolean).join(" "))
      const combinado = soPessoas ? pessoasNorm : tituloNorm + " " + pessoasNorm
      return termos.every(t => combinado.includes(t)) && (filtroAno === "" || musical.ano === filtroAno)
    })
    .filter(musical => !ocultarVistos || !jaViSet.has(musical.id))
    .map(musical => {
      const termoCompleto = normalizar(busca)
      const tituloNorm = normalizar(musical.titulo)
      let relevancia = 4
      if (termoCompleto) {
        if (tituloNorm === termoCompleto) relevancia = 0
        else if (tituloNorm.startsWith(termoCompleto)) relevancia = 1
        else if (tituloNorm.includes(termoCompleto)) relevancia = 2
        else if (termoCompleto.split(" ").filter(Boolean).every(t => tituloNorm.includes(t))) relevancia = 3
      }
      return { ...musical, media: musical.totalVotos > 0 ? musical.somaEstrelas / musical.totalVotos : 0, relevancia }
    })
    .sort((a, b) => {
      if (busca && a.relevancia !== b.relevancia) return a.relevancia - b.relevancia
      if (ordenacao === "melhor") return b.media - a.media
      if (ordenacao === "pior") return a.media - b.media
      if (ordenacao === "mais-votados") return b.totalVotos - a.totalVotos
      if (ordenacao === "menos-votados") return a.totalVotos - b.totalVotos
      if (ordenacao === "az") return normalizar(a.titulo).localeCompare(normalizar(b.titulo), "pt")
      if (ordenacao === "za") return normalizar(b.titulo).localeCompare(normalizar(a.titulo), "pt")
      if (ordenacao === "recentes") return (b.dataCriacao?.seconds || 0) - (a.dataCriacao?.seconds || 0)
      if (ordenacao === "antigos") return (a.dataCriacao?.seconds || 0) - (b.dataCriacao?.seconds || 0)
      return 0
    })

  const musicaisVisiveis = musicaisFiltrados.slice(0, visiveis)
  const temMais = visiveis < musicaisFiltrados.length
  const buscandoPessoas = !carregando && busca.trim() !== "" && estadoCompleto === "baixando"

  const cardProps = { usuario, jaViSet, queroVerSet, listas, musicaisNasListas, onToggleJaVi: handleToggleJaVi, onToggleQueroVer: handleToggleQueroVer, onAbrirDropdown: handleAbrirDropdown, onToggleNaLista: handleToggleNaLista, onCriarLista: handleCriarLista }

  return (
    <main>
      {toast && (
        <div style={{ position: "fixed", bottom: "24px", left: "50%", transform: "translateX(-50%)", background: "#1a1a1a", color: "#F5C518", padding: "12px 24px", borderRadius: "8px", fontSize: "14px", fontWeight: "500", zIndex: 999, boxShadow: "0 4px 12px rgba(0,0,0,0.2)" }}>
          {toast}
        </div>
      )}
      <p className="section-label">Musical Cast Database</p>
      <div style={{ display: "flex", alignItems: "baseline", gap: "12px", margin: "8px 0 4px" }}>
        <span style={{ fontFamily: "var(--fonte-titulo)", fontSize: "64px", fontWeight: "700", color: "#F5C518", lineHeight: "1" }}>{carregando
          ? <span aria-label="Carregando" style={{ display: "inline-block", width: "96px", height: "50px", borderRadius: "8px", background: "linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%)", backgroundSize: "200% 100%", animation: "shimmer 1.2s infinite" }} />
          : musicais.length}</span>
        <h1 style={{ fontFamily: "var(--fonte-titulo)", fontSize: "28px", fontWeight: "700", margin: 0, lineHeight: "1.2", color: "var(--cor-titulo)" }}>musicais brasileiros<br />catalogados</h1>
      </div>
      <p style={{ fontSize: "15px", color: "#888", marginTop: "8px", marginBottom: "16px" }}>O maior arquivo digital do teatro musical brasileiro.</p>
      <div style={{ marginBottom: "32px", display: "flex", gap: "12px", flexWrap: "wrap" }}>
        <button className="btn-comentar" onClick={() => navigate("/sugestao")}>+ Sugerir um musical</button>
        <button className="btn-comentar" onClick={() => navigate("/contribuir")} style={{ background: "transparent", color: "#1a1a1a", border: "2px solid #1a1a1a" }}>$ Contribuir</button>
      </div>

      {(carregando || destaques.length > 0) && (
  <div style={{ marginBottom: "40px" }}>
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px" }}>
      <p style={{ fontSize: "14px", fontWeight: "600", color: "#888", textTransform: "uppercase", letterSpacing: "1.5px", margin: 0 }}>EM CARTAZ</p>
      <div style={{ display: "flex", gap: "6px" }}>
        <button onClick={() => scrollDestaques(-1)} disabled={!podeDestPrev} style={{ width: "32px", height: "32px", borderRadius: "50%", border: "1px solid #e8e8e4", background: podeDestPrev ? "#1a1a1a" : "#f5f5f5", color: podeDestPrev ? "#F5C518" : "#ccc", fontSize: "14px", fontWeight: "700", cursor: podeDestPrev ? "pointer" : "default", display: "flex", alignItems: "center", justifyContent: "center", lineHeight: 1 }} aria-label="Anterior">‹</button>
        <button onClick={() => scrollDestaques(1)} disabled={!podeDestNext} style={{ width: "32px", height: "32px", borderRadius: "50%", border: "1px solid #e8e8e4", background: podeDestNext ? "#1a1a1a" : "#f5f5f5", color: podeDestNext ? "#F5C518" : "#ccc", fontSize: "14px", fontWeight: "700", cursor: podeDestNext ? "pointer" : "default", display: "flex", alignItems: "center", justifyContent: "center", lineHeight: 1 }} aria-label="Próximo">›</button>
      </div>
    </div>
    {!carregando && cidadesCartaz.length >= 2 && (
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "14px" }}>
        {["", ...cidadesCartaz].map(c => {
          const ativo = c === "" ? !filtroCidadeAtivo : cidadeCartaz === c
          return (
            <button key={c || "todas"} onClick={() => setCidadeCartaz(c)}
              style={{ padding: "8px 14px", border: "1px solid", borderColor: ativo ? "#1a1a1a" : "#e8e8e4", borderRadius: "8px", background: ativo ? "#1a1a1a" : "#fff", color: ativo ? "#F5C518" : "#1a1a1a", fontFamily: "var(--fonte-corpo)", fontSize: "14px", fontWeight: ativo ? "600" : "400", cursor: "pointer", whiteSpace: "nowrap" }}>
              {c === "" ? "Todas as cidades" : c}
            </button>
          )
        })}
      </div>
    )}
    <div ref={carrosselDestaquesRef} onScroll={atualizarBotoesDestaques} style={{ display: "flex", gap: "16px", overflowX: "auto", overflowY: "visible", paddingBottom: "8px", scrollbarWidth: "none", msOverflowStyle: "none", scrollSnapType: "x mandatory" }}>
      {carregando
        ? Array.from({ length: 4 }).map((_, i) => <CardSkeletonPequeno key={i} />)
        : destaquesVisiveis.map(m => <div key={m.id} style={{ scrollSnapAlign: "start", flexShrink: 0, display: "flex", flexDirection: "column" }}><CardMusical musical={m} tamanho="pequeno" mostrarSeloMC dropdownAberto={dropdownListasAberto === m.id} {...cardProps} /><LegendaCartaz info={m.cartazAtual} reservarSelo={algumUltimas} /></div>)}
    </div>
  </div>
)}

      {(carregando || recentesIds.length > 0) && (
        <div style={{ marginBottom: "40px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px" }}>
            <p style={{ fontSize: "14px", fontWeight: "600", color: "#888", textTransform: "uppercase", letterSpacing: "1.5px", margin: 0 }}>Recém adicionados</p>
            <div style={{ display: "flex", gap: "6px" }}>
              <button onClick={() => scrollCarrossel(-1)} disabled={!podePrev} style={{ width: "32px", height: "32px", borderRadius: "50%", border: "1px solid #e8e8e4", background: podePrev ? "#1a1a1a" : "#f5f5f5", color: podePrev ? "#F5C518" : "#ccc", fontSize: "14px", fontWeight: "700", cursor: podePrev ? "pointer" : "default", display: "flex", alignItems: "center", justifyContent: "center", lineHeight: 1 }} aria-label="Anterior">‹</button>
              <button onClick={() => scrollCarrossel(1)} disabled={!podeNext} style={{ width: "32px", height: "32px", borderRadius: "50%", border: "1px solid #e8e8e4", background: podeNext ? "#1a1a1a" : "#f5f5f5", color: podeNext ? "#F5C518" : "#ccc", fontSize: "14px", fontWeight: "700", cursor: podeNext ? "pointer" : "default", display: "flex", alignItems: "center", justifyContent: "center", lineHeight: 1 }} aria-label="Próximo">›</button>
            </div>
          </div>
          <div ref={carrosselRef} onScroll={atualizarBotoes} style={{ display: "flex", gap: "16px", overflowX: "auto", overflowY: "visible", paddingBottom: "8px", scrollbarWidth: "none", msOverflowStyle: "none", scrollSnapType: "x mandatory" }}>
            {carregando
              ? Array.from({ length: 4 }).map((_, i) => <CardSkeletonPequeno key={i} />)
              : recentesIds.map(m => <div key={m.id} style={{ scrollSnapAlign: "start", flexShrink: 0 }}><CardMusical musical={m} tamanho="pequeno" dropdownAberto={dropdownListasAberto === m.id} {...cardProps} /></div>)}
          </div>
        </div>
      )}

      <hr className="divider" />

      <div style={{ display: "flex", gap: "12px", margin: "24px 0", flexWrap: "wrap" }}>
        <input type="text" placeholder="Buscar musical ou pessoa..." value={buscaInput} onChange={e => setBuscaInput(e.target.value)} onFocus={carregarCompleto}
          style={{ flex: 1, minWidth: "200px", padding: "12px 16px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", outline: "none" }} />
        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <label style={{ fontSize: "11px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px" }}>Organizar por</label>
          <select value={ordenacao} onChange={e => { setOrdenacao(e.target.value); setVisiveis(24) }} style={{ padding: "12px 16px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", background: "#fff", cursor: "pointer", outline: "none" }}>
            <option value="az">A → Z</option><option value="za">Z → A</option>
            <option value="recentes">Adicionados recentemente</option><option value="antigos">Adicionados anteriormente</option>
          </select>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <label style={{ fontSize: "11px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px" }}>Ano</label>
          <select value={filtroAno} onChange={e => { setFiltroAno(e.target.value); setVisiveis(24) }} style={{ padding: "12px 16px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", background: "#fff", cursor: "pointer", outline: "none" }}>
            <option value="">Todos os anos</option>
            {anos.map(ano => <option key={ano} value={ano}>{ano}</option>)}
          </select>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <label style={{ fontSize: "11px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px" }}>Buscar</label>
          <button onClick={() => { setSoPessoas(v => !v); setVisiveis(24) }} style={{ padding: "12px 16px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", cursor: "pointer", background: soPessoas ? "#b8960a" : "#fff", color: soPessoas ? "#fff" : "#1a1a1a", fontWeight: soPessoas ? "600" : "400", whiteSpace: "nowrap", transition: "background 0.15s, color 0.15s" }}>
            {soPessoas ? "✓ Só pessoas" : "Só pessoas"}
          </button>
        </div>
        {usuario && (
          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            <label style={{ fontSize: "11px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px" }}>Vistos</label>
            <button onClick={() => { setOcultarVistos(v => !v); setVisiveis(24) }} style={{ padding: "12px 16px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", cursor: "pointer", background: ocultarVistos ? "#b8960a" : "#fff", color: ocultarVistos ? "#fff" : "#1a1a1a", fontWeight: ocultarVistos ? "600" : "400", whiteSpace: "nowrap", transition: "background 0.15s, color 0.15s" }}>
              {ocultarVistos ? "✓ Não vi ainda" : "Não vi ainda"}
            </button>
          </div>
        )}
      </div>

      {buscandoPessoas && (
        <p style={{ fontSize: "15px", color: "#666", margin: "0 0 24px" }}>Buscando também no elenco e na equipe...</p>
      )}

      {pessoasSugeridas.length > 0 && (
        <div style={{ marginBottom: "24px" }}>
          <p style={{ fontSize: "14px", fontWeight: "600", color: "#888", textTransform: "uppercase", letterSpacing: "1.5px", marginBottom: "12px" }}>Pessoas</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            {pessoasSugeridas.map(p => (
              <button key={p.nome} onClick={() => navigate(`/pessoa/${encodeURIComponent(p.nome)}`)}
                style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "8px 14px", border: "1px solid #e8e8e4", borderRadius: "999px", background: "#fff", fontFamily: "var(--fonte-corpo)", fontSize: "14px", fontWeight: "500", color: "#1a1a1a", cursor: "pointer", transition: "background 0.15s" }}
                onMouseEnter={e => e.currentTarget.style.background = "#f5f5f5"}
                onMouseLeave={e => e.currentTarget.style.background = "#fff"}>
                {p.nome} <span style={{ color: "#b8960a" }}>→</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid-musicais" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: "16px" }}>
        {carregando ? (
          Array.from({ length: 24 }).map((_, i) => (
            <div key={i} style={{ maxWidth: "200px", margin: "0 auto", width: "100%", border: "1px solid #e8e8e4", borderRadius: "12px", overflow: "hidden", background: "#fff" }}>
              <div style={{ width: "100%", aspectRatio: "2/3", background: "linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%)", backgroundSize: "200% 100%", animation: "shimmer 1.2s infinite" }} />
              <div style={{ padding: "10px 12px 12px" }}>
                <div style={{ height: "18px", marginBottom: "3px", borderRadius: "4px", background: "linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%)", backgroundSize: "200% 100%", animation: "shimmer 1.2s infinite" }} />
                <div style={{ height: "16px", width: "60%", borderRadius: "4px", background: "linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%)", backgroundSize: "200% 100%", animation: "shimmer 1.2s infinite" }} />
              </div>
            </div>
          ))
        ) : musicaisVisiveis.length === 0 && buscandoPessoas ? null : musicaisVisiveis.length === 0 ? (
          <div style={{ gridColumn: "1 / -1", padding: "40px 0", textAlign: "center" }}>
            <p style={{ fontSize: "32px", marginBottom: "8px" }}>🎭</p>
            <p style={{ fontSize: "16px", fontWeight: "600", marginBottom: "4px" }}>
              {ocultarVistos && busca === "" && filtroAno === "" ? "Você já viu todos os musicais!" : `Nenhum resultado para "${busca}"`}
            </p>
            <p style={{ fontSize: "14px", color: "#888" }}>
              {ocultarVistos && busca === "" && filtroAno === "" ? "Que tal explorar mais musicais ou sugerir um novo?" : "Tente outro nome, diretor ou membro do elenco."}
            </p>
          </div>
        ) : (
          musicaisVisiveis.map(m => <CardMusical key={m.id} musical={m} dropdownAberto={dropdownListasAberto === m.id} {...cardProps} />)
        )}
      </div>

      {temMais && (
        <div style={{ display: "flex", justifyContent: "center", marginTop: "40px" }}>
          <button onClick={() => setVisiveis(v => v + 24)} style={{ padding: "12px 32px", border: "1px solid #e8e8e4", borderRadius: "8px", background: "#fff", fontFamily: "var(--fonte-corpo)", fontSize: "15px", cursor: "pointer", color: "#1a1a1a", fontWeight: "500" }}>
            Carregar mais ({musicaisFiltrados.length - visiveis} restantes)
          </button>
        </div>
      )}

      <div style={{ marginTop: "64px", padding: "48px 0", borderTop: "1px solid #e8e8e4" }}>
        <p style={{ fontSize: "14px", fontWeight: "600", color: "#888", textTransform: "uppercase", letterSpacing: "1.5px", marginBottom: "8px" }}>Fale com a gente</p>
        <h2 style={{ fontFamily: "var(--fonte-titulo)", fontSize: "28px", fontWeight: "700", margin: "0 0 8px" }}>Tem algo a dizer?</h2>
        <p style={{ fontSize: "15px", color: "#888", marginBottom: "32px" }}>Sugestões, correções, parcerias ou só um oi — a gente lê tudo.</p>
        {!usuario ? (
          <div style={{ background: "#f9f9f9", border: "1px solid #e8e8e4", borderRadius: "12px", padding: "32px", textAlign: "center", maxWidth: "560px" }}>
            <p style={{ fontSize: "32px", marginBottom: "12px" }}>🔒</p>
            <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "20px", fontWeight: "700", marginBottom: "8px" }}>Faça login para enviar uma mensagem</p>
            <p style={{ fontSize: "14px", color: "#888" }}>Isso ajuda a evitar spam e mensagens anônimas.</p>
          </div>
        ) : contatoEnviado ? (
          <div style={{ background: "#f9f9f9", border: "1px solid #e8e8e4", borderRadius: "12px", padding: "32px", textAlign: "center", maxWidth: "560px" }}>
            <p style={{ fontSize: "32px", marginBottom: "12px" }}>✉️</p>
            <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "20px", fontWeight: "700", marginBottom: "8px" }}>Mensagem enviada!</p>
            <p style={{ fontSize: "14px", color: "#888", marginBottom: "20px" }}>Obrigado por entrar em contato. Retornaremos em breve.</p>
            <button onClick={() => setContatoEnviado(false)} style={{ padding: "10px 24px", border: "1px solid #e8e8e4", borderRadius: "8px", background: "#fff", fontFamily: "var(--fonte-corpo)", fontSize: "14px", cursor: "pointer", color: "#1a1a1a" }}>Enviar outra mensagem</button>
          </div>
        ) : (
          <div style={{ maxWidth: "560px", display: "flex", flexDirection: "column", gap: "16px" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label style={{ fontSize: "12px", fontWeight: "600", color: "#555", textTransform: "uppercase", letterSpacing: "1px" }}>Mensagem <span style={{ color: "#cc0000" }}>*</span></label>
              <textarea placeholder="Escreva sua mensagem..." value={contatoMensagem} onChange={e => setContatoMensagem(e.target.value)} rows={5}
                style={{ padding: "12px 14px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", outline: "none", resize: "vertical", lineHeight: "1.5" }} />
            </div>
            <div>
              <button onClick={enviarContato} disabled={contatoEnviando || !contatoMensagem.trim()}
                style={{ padding: "12px 28px", background: contatoEnviando || !contatoMensagem.trim() ? "#ccc" : "#1a1a1a", color: "#fff", border: "none", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", fontWeight: "600", cursor: contatoEnviando || !contatoMensagem.trim() ? "not-allowed" : "pointer", transition: "background 0.15s" }}>
                {contatoEnviando ? "Enviando..." : "Enviar mensagem"}
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  )
}

export default Home
