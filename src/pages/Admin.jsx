import { useEffect, useState } from "react"
import { collection, collectionGroup, getDocs, getDoc, addDoc, setDoc, updateDoc, deleteDoc, doc, query, where, orderBy, serverTimestamp, writeBatch } from "firebase/firestore"
import { db, auth } from "../firebase"
import { useNavigate, Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth"
import { ADMINS, ehDonoDoJogo } from "../admins"
import EnviarComunicado from "../components/EnviarComunicado"
import PainelPendencias from "../components/PainelPendencias"
import AdminProdutor from "../components/AdminProdutor"
import { lerIndiceHome, montarIndiceLeve } from "../indiceHome"
import { cartazParaIndice, limparTemporadas, dataDeHojeSP } from "../cartaz"
import EditorTemporadas from "../components/EditorTemporadas"
import PainelTeatros from "../components/PainelTeatros"
import { CampoPersonagens } from "../components/Elenco"
import CampoDuracao from "../components/CampoDuracao"
import { carregarTeatros } from "../teatrosBanco"
import {
  ESSENCIAIS,
  ESSENCIAL_CAMPO,
  COMPLEMENTARES,
  equipeInicial,
  equipeDeDocumento,
  musicosDeDocumento,
  fontesDeDocumento,
  premiosDeDocumento,
  teatrosDeDocumento,
  montarEquipeDeStrings,
  montarPayload,
  TIPOS_OBRA,
  extrairIdYoutube,
  rotuloMusica,
  lerMusicas,
} from "../musicalSchema"

const normalizarNome = (texto) =>
  (texto || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")

// extrairIdYoutube agora vem de ../musicalSchema (fonte única)

function montarItemIndice(id, m) {
  return {
    id,
    titulo: m.titulo || "",
    capa: m.capa || "",
    ano: m.ano || "",
    direcao: m.direcao || "",
    direcaoMusical: m.direcaoMusical || "",
    producao: m.producao || "",
    elenco: m.elenco || "",
    elencoAdicional: m.elencoAdicional || "",
    versionista: m.versionista || "",
    textoOriginal: m.textoOriginal || "",
    musicaOriginal: m.musicaOriginal || "",
    equipeCriativa: Array.isArray(m.equipeCriativa) ? m.equipeCriativa : [],
    musicos: Array.isArray(m.musicos) ? m.musicos : [],
    teatro: m.teatro || "",
    teatros: Array.isArray(m.teatros) ? m.teatros : [],
    totalVotos: Number(m.totalVotos) || 0,
    somaEstrelas: Number(m.somaEstrelas) || 0,
    popularidade: Number(m.popularidade) || 0,
    totalLikes: Number(m.totalLikes) || 0,
    destaque: m.destaque === true,
    recomendadoMC: m.recomendadoMC === true,
    ...(m.museu === true ? { museu: true } : {}),
    ...(m.museu === true && (m.fraseMuseu || "").trim() ? { fraseMuseu: m.fraseMuseu.trim() } : {}),
    ...(cartazParaIndice(m.temporadasCartaz).length > 0 ? { cartaz: cartazParaIndice(m.temporadasCartaz) } : {}),
    dataCriacao: m.dataCriacao?.seconds
      ? { seconds: m.dataCriacao.seconds }
      : (m.dataCriacao instanceof Date ? { seconds: Math.floor(m.dataCriacao.getTime() / 1000) } : null)
  }
}

// Limite de segurança por parte do índice. O Firestore aceita até 1.048.576 bytes
// por documento; 900.000 deixa folga para a conta aproximada e o resto do documento.
const LIMITE_PARTE_INDICE = 900000

const codificador = new TextEncoder()

// Tamanho de um valor pela regra do Firestore (string = bytes + 1, número = 8 etc.)
function tamanhoFirestore(v) {
  if (v === null || v === undefined) return 1
  if (typeof v === "boolean") return 1
  if (typeof v === "number") return 8
  if (typeof v === "string") return codificador.encode(v).length + 1
  if (v instanceof Date) return 8
  if (Array.isArray(v)) return v.reduce((s, x) => s + tamanhoFirestore(x), 0)
  if (typeof v === "object") {
    return Object.entries(v).reduce((s, [k, x]) => s + codificador.encode(k).length + 1 + tamanhoFirestore(x), 0)
  }
  return 0
}

// Reparte os itens em grupos que caibam no limite de uma parte
function dividirEmPartes(itens) {
  const partes = [[]]
  let tamanhoAtual = 0
  for (const item of itens) {
    const t = tamanhoFirestore(item)
    if (tamanhoAtual + t > LIMITE_PARTE_INDICE && partes[partes.length - 1].length > 0) {
      partes.push([])
      tamanhoAtual = 0
    }
    partes[partes.length - 1].push(item)
    tamanhoAtual += t
  }
  return partes
}

async function gerarIndiceHome() {
  await carregarTeatros(true) // a cidade do Em cartaz vem do cadastro de teatros
  const snap = await getDocs(collection(db, "musicais"))
  const itens = snap.docs
    .filter(d => d.data().status !== "rascunho")
    .filter(d => d.data().arquivado !== true)
    .map(d => montarItemIndice(d.id, d.data()))

  const partes = dividirEmPartes(itens)
  const agora = new Date()

  // Quantas partes existiam antes, para apagar as que sobrarem
  const anteriorSnap = await getDoc(doc(db, "indices", "home"))
  const partesAnteriores = anteriorSnap.exists() ? (Number(anteriorSnap.data().partes) || 1) : 1

  // Tudo num lote só: ou grava todas as partes, ou nenhuma
  const lote = writeBatch(db)
  lote.set(doc(db, "indices", "home"), {
    itens: partes[0],
    total: itens.length,
    partes: partes.length,
    atualizadoEm: agora
  })
  for (let i = 1; i < partes.length; i++) {
    lote.set(doc(db, "indices", `home-${i + 1}`), {
      itens: partes[i],
      parte: i + 1,
      atualizadoEm: agora
    })
  }
  for (let n = partes.length + 1; n <= partesAnteriores; n++) {
    lote.delete(doc(db, "indices", `home-${n}`))
  }
  // Versão leve, a única que a Home baixa ao abrir
  const leve = montarIndiceLeve(itens, agora)
  lote.set(doc(db, "indices", "home-leve"), leve)
  await lote.commit()

  console.log(`Índice da Home: ${itens.length} musicais em ${partes.length} parte(s); índice leve com ${Math.round(tamanhoFirestore(leve) / 1024)} KB`)
  return itens.length
}

async function gerarIndiceComunidade() {
  const indice = await lerIndiceHome()
  const itensIndice = indice ? indice.itens : []
  const mapaCapas = {}
  itensIndice.forEach(it => { mapaCapas[it.id] = it.capa || "" })
  const snap = await getDocs(query(collection(db, "usuarios"), where("tamanhoTop5", "==", 5)))
  const perfis = snap.docs
    .filter(d => d.data().ocultarDaComunidade !== true)
    .map(d => {
      const u = d.data()
      const ids = Array.isArray(u.top5Ids) ? u.top5Ids : []
      const pares = ids.map(id => ({ id, capa: mapaCapas[id] || "" })).filter(par => par.capa)
      return {
        uid: d.id,
        nome: u.nomeCustom || u.nome || "Usuário",
        foto: u.foto || "",
        bio: u.bio || "",
        verificado: u.verificado === true,
        ids: pares.map(par => par.id),
        capas: pares.map(par => par.capa)
      }
    })
    .filter(p => p.capas.length === 5)
  const musicais = {}
  const usados = new Set()
  perfis.forEach(p => p.ids.forEach(id => usados.add(id)))
  itensIndice.forEach(it => { if (usados.has(it.id)) musicais[it.id] = it.titulo || "" })
  await setDoc(doc(db, "indices", "comunidade"), {
    perfis,
    musicais,
    total: perfis.length,
    atualizadoEm: new Date()
  })
  return perfis.length
}
function Admin() {
  const navigate = useNavigate()
  const [usuario, setUsuario] = useState(null)
  const [sugestoes, setSugestoes] = useState([])
  const [relatos, setRelatos] = useState([])
  const [musicais, setMusicais] = useState([])
  const [arquivados, setArquivados] = useState([])
  const [mensagens, setMensagens] = useState([])
  const [aba, setAba] = useState("sugestoes")
  const [carregando, setCarregando] = useState(true)
  const [carregadas, setCarregadas] = useState(new Set())
  const [capas, setCapas] = useState({})
  const [editandoSugestao, setEditandoSugestao] = useState(null)
  const [formSugestao, setFormSugestao] = useState({})
  const [equipeEdicao, setEquipeEdicao] = useState(equipeInicial())
  const [musicosEdicao, setMusicosEdicao] = useState([])
  const [teatrosEdicao, setTeatrosEdicao] = useState([])
  const [fontesEdicao, setFontesEdicao] = useState([])
  const [premiosEdicao, setPremiosEdicao] = useState([])
  const [curiosidadesEdicao, setCuriosidadesEdicao] = useState([])
  const [indiceStatus, setIndiceStatus] = useState("")
  const [comunidadeStatus, setComunidadeStatus] = useState("")
  const [emAltaVotos, setEmAltaVotos] = useState([])
  const [capasAtuais, setCapasAtuais] = useState({})
  const [janela, setJanela] = useState("7")
  const [visitas, setVisitas] = useState([])

  // Aba "Adicionar musical"
  const [formNovo, setFormNovo] = useState({ programaDigital: "" })
  const [capaNovo, setCapaNovo] = useState("")
  const [teatrosNovo, setTeatrosNovo] = useState([])
  const [equipeNovo, setEquipeNovo] = useState(equipeInicial())
  const [musicosNovo, setMusicosNovo] = useState([])
  const [fontesNovo, setFontesNovo] = useState([])
  const [premiosNovo, setPremiosNovo] = useState([])
  const [curiosidadesNovo, setCuriosidadesNovo] = useState([])
  const [temporadasNovo, setTemporadasNovo] = useState([])
  const [rascunhoId, setRascunhoId] = useState(null)
  const [rascunhosAdmin, setRascunhosAdmin] = useState([])
  const [enviandoCapaNovo, setEnviandoCapaNovo] = useState(false)
  const [enviandoCapaSugestao, setEnviandoCapaSugestao] = useState(null)

  // Aba "Entidades" (perfis enriquecidos de artistas, produtoras e assessorias)
  const [entidades, setEntidades] = useState([])
  const [formEntidade, setFormEntidade] = useState({ tipo: "artista", tipoImagem: "foto" })
  const [extrasEntidade, setExtrasEntidade] = useState([])
  const [fotosTrabalho, setFotosTrabalho] = useState([])
  const [videosTrabalho, setVideosTrabalho] = useState([])
  const [editandoEntidadeId, setEditandoEntidadeId] = useState(null)
  const [mostrarFormEntidade, setMostrarFormEntidade] = useState(false)
  const [buscaEntidade, setBuscaEntidade] = useState("")
  const [enviandoImagemEntidade, setEnviandoImagemEntidade] = useState(false)

  useEffect(() => {
    onAuthStateChanged(auth, (user) => setUsuario(user))
  }, [])

  async function buscarVisitas() {
    const [snap, indice] = await Promise.all([
      getDocs(collection(db, "visitas")),
      lerIndiceHome()
    ])
    const porId = {}
    if (indice) indice.itens.forEach(it => { porId[it.id] = it })
    setVisitas(
      snap.docs
        .map(d => ({
          musicalId: d.id,
          total: Number(d.data().total) || 0,
          titulo: porId[d.id]?.titulo || d.id,
          capa: porId[d.id]?.capa || ""
        }))
        .sort((a, b) => b.total - a.total)
    )
  }

  async function recarregarVisitas() {
    setCarregando(true)
    try { await buscarVisitas() } catch (e) { console.error("Erro ao carregar visitas:", e) }
    setCarregando(false)
  }

  async function carregarAba(qual) {
    if (carregadas.has(qual)) return
    setCarregando(true)
    try {
      if (qual === "sugestoes") {
        const q = query(collection(db, "sugestoes"), where("status", "==", "pendente"), orderBy("data", "desc"))
        const snap = await getDocs(q)
        setSugestoes(snap.docs.map(d => ({ id: d.id, ...d.data() })))
      } else if (qual === "adicionar") {
        const q = query(collection(db, "sugestoes"), where("status", "==", "rascunho_admin"), orderBy("data", "desc"))
        const snap = await getDocs(q)
        setRascunhosAdmin(snap.docs.map(d => ({ id: d.id, ...d.data() })))
      } else if (qual === "relatos") {
        const snap = await getDocs(query(collection(db, "relatorios"), orderBy("data", "desc")))
        setRelatos(snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(r => r.tipo !== "denuncia_comentario"))
      } else if (qual === "musicais") {
        const indice = await lerIndiceHome()
        const itens = indice ? indice.itens : []
        setMusicais(
          itens
            .slice()
            .sort((a, b) => (b.dataCriacao?.seconds || 0) - (a.dataCriacao?.seconds || 0))
        )
      } else if (qual === "arquivados") {
        const snap = await getDocs(query(collection(db, "musicais"), where("arquivado", "==", true)))
        setArquivados(
          snap.docs
            .map(d => ({ id: d.id, ...d.data() }))
            .sort((a, b) => (b.dataCriacao?.seconds || 0) - (a.dataCriacao?.seconds || 0))
        )
      } else if (qual === "mensagens") {
        const snap = await getDocs(query(collection(db, "mensagens"), orderBy("data", "desc")))
        setMensagens(snap.docs.map(d => ({ id: d.id, ...d.data() })))
      } else if (qual === "emalta") {
        const trintaDiasAtras = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
        const q = query(collectionGroup(db, "votos"), where("data", ">=", trintaDiasAtras))
        const [snap, indice] = await Promise.all([
          getDocs(q),
          lerIndiceHome()
        ])
        setEmAltaVotos(snap.docs.map(d => d.data()).filter(v => v.data && v.musicalId))
        const mapaCapas = {}
        if (indice) {
          indice.itens.forEach(it => { mapaCapas[it.id] = it.capa || "" })
        }
        setCapasAtuais(mapaCapas)
      } else if (qual === "visitas") {
        await buscarVisitas()
      } else if (qual === "entidades") {
        const snap = await getDocs(collection(db, "entidades"))
        setEntidades(snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.nome || "").localeCompare(b.nome || "")))
      }
      setCarregadas(prev => new Set(prev).add(qual))
    } catch (e) {
      console.error("Erro ao carregar aba:", qual, e)
    }
    setCarregando(false)
  }

  function trocarAba(qual) {
    setAba(qual)
    carregarAba(qual)
  }

  useEffect(() => {
    if (usuario && ADMINS.includes(usuario.uid)) {
      const params = new URLSearchParams(window.location.search)
      const editarNome = params.get("editar")
      if (editarNome) {
        // Veio da página da Pessoa com "?editar=Nome": abre a aba Entidades já editando.
        setAba("entidades")
        ;(async () => {
          const snap = await getDocs(collection(db, "entidades"))
          const lista = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.nome || "").localeCompare(b.nome || ""))
          setEntidades(lista)
          setCarregadas(prev => new Set(prev).add("entidades"))
          const alvo = lista.find(e => normalizarNome(e.nome) === normalizarNome(editarNome))
          if (alvo) {
            editarEntidade(alvo)
          } else {
            // Não existe ainda: deixa o nome preenchido pra facilitar criar (inofensivo na opção A).
            setFormEntidade({ tipo: "artista", tipoImagem: "foto", nome: decodeURIComponent(editarNome) })
          }
          setCarregando(false)
          window.history.replaceState({}, "", "/admin")
        })()
      } else {
        carregarAba(aba)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuario])

  async function atualizarIndiceComunidade() {
    setComunidadeStatus("Gerando índice da comunidade...")
    try {
      const qtd = await gerarIndiceComunidade()
      setComunidadeStatus(`Índice da comunidade atualizado ✓ (${qtd} perfis)`)
    } catch (e) {
      setComunidadeStatus("Erro ao gerar índice da comunidade. Tente novamente.")
    }
    setTimeout(() => setComunidadeStatus(""), 4000)
  }
  async function atualizarIndiceManual() {
    setIndiceStatus("Gerando índice...")
    try {
      const qtd = await gerarIndiceHome()
      try { await gerarIndiceComunidade() } catch (e) {}
      setIndiceStatus(`Índice atualizado ✓ (${qtd} musicais)`)
    } catch (e) {
      setIndiceStatus("Erro ao gerar índice. Tente novamente.")
    }
    setTimeout(() => setIndiceStatus(""), 4000)
  }

  // ── Helpers compartilhados para o editor de equipe ──────────────────────────

  function adicionarCargoLivreEm(equipe, setEquipe) {
    setEquipe([...equipe, { funcao: "", nomesTexto: "", livre: true, cargoTexto: "" }])
  }

  function mudarNomesEm(equipe, setEquipe, index, texto) {
    const novo = [...equipe]
    novo[index] = { ...novo[index], nomesTexto: texto }
    setEquipe(novo)
  }

  function mudarCargoLivreEm(equipe, setEquipe, index, texto) {
    const novo = [...equipe]
    novo[index] = { ...novo[index], cargoTexto: texto }
    setEquipe(novo)
  }

  function removerLinhaEquipeEm(equipe, setEquipe, index) {
    setEquipe(equipe.filter((_, i) => i !== index))
  }

  // ── Helpers originais que delegam para o estado de "Adicionar" ───────────────

  function adicionarCargoLivre() { adicionarCargoLivreEm(equipeNovo, setEquipeNovo) }
  function mudarNomes(index, texto) { mudarNomesEm(equipeNovo, setEquipeNovo, index, texto) }
  function mudarCargoLivre(index, texto) { mudarCargoLivreEm(equipeNovo, setEquipeNovo, index, texto) }
  function removerLinhaEquipe(index) { removerLinhaEquipeEm(equipeNovo, setEquipeNovo, index) }

  function moverTeatroNovo(index, direcao) {
    const destino = index + direcao
    if (destino < 0 || destino >= teatrosNovo.length) return
    const novo = [...teatrosNovo]
    ;[novo[index], novo[destino]] = [novo[destino], novo[index]]
    setTeatrosNovo(novo)
  }

  function moverTeatroEdicao(index, direcao) {
    const destino = index + direcao
    if (destino < 0 || destino >= teatrosEdicao.length) return
    const novo = [...teatrosEdicao]
    ;[novo[index], novo[destino]] = [novo[destino], novo[index]]
    setTeatrosEdicao(novo)
  }

  function moverCuriosidadeNovo(index, direcao) {
    const destino = index + direcao
    if (destino < 0 || destino >= curiosidadesNovo.length) return
    const novo = [...curiosidadesNovo]
    ;[novo[index], novo[destino]] = [novo[destino], novo[index]]
    setCuriosidadesNovo(novo)
  }

  // ── montarPayload agora vem de ../musicalSchema (fonte única) ────────────────
async function fazerUploadCapaNovo(arquivo) {
    if (!arquivo) return
    if (!arquivo.type.startsWith("image/")) {
      alert("Selecione um arquivo de imagem.")
      return
    }
    setEnviandoCapaNovo(true)
    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = () => reject(new Error("Falha ao ler o arquivo"))
        reader.readAsDataURL(arquivo)
      })

      const resposta = await fetch("/api/upload-imagem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imagemBase64: base64,
          nomeArquivo: arquivo.name,
          pasta: "capas",
        }),
      })
      const dados = await resposta.json()
      if (!resposta.ok || !dados.urlGrande) {
        throw new Error(dados.erro || "Erro no upload")
      }
      setCapaNovo(dados.urlGrande)
    } catch (e) {
      alert("Erro ao enviar a capa. Tente novamente.")
    }
    setEnviandoCapaNovo(false)
  }

  async function fazerUploadCapaSugestao(arquivo, sugestaoId) {
    if (!arquivo) return
    if (!arquivo.type.startsWith("image/")) {
      alert("Selecione um arquivo de imagem.")
      return
    }
    setEnviandoCapaSugestao(sugestaoId)
    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = () => reject(new Error("Falha ao ler o arquivo"))
        reader.readAsDataURL(arquivo)
      })

      const resposta = await fetch("/api/upload-imagem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imagemBase64: base64,
          nomeArquivo: arquivo.name,
          pasta: "capas",
        }),
      })
      const dados = await resposta.json()
      if (!resposta.ok || !dados.urlGrande) {
        throw new Error(dados.erro || "Erro no upload")
      }
      setCapas(prev => ({ ...prev, [sugestaoId]: dados.urlGrande }))
    } catch (e) {
      alert("Erro ao enviar a capa. Tente novamente.")
    }
    setEnviandoCapaSugestao(null)
  }

  async function salvarNovo(status) {
    if (!formNovo.titulo || !formNovo.titulo.trim()) {
      alert("O título é obrigatório.")
      return
    }

    const galeriaNova = galeriaDeTexto(formNovo.galeria)
    const videosNovos = videosDeTexto(formNovo.videos)

    const payload = {
      ...montarPayload(formNovo, equipeNovo, musicosNovo, teatrosNovo, capaNovo, fontesNovo, premiosNovo),
      curiosidades: curiosidadesNovo.map(t => t.trim()).filter(Boolean),
      personagens: (formNovo.personagens || "").trim(),
      temporadasCartaz: limparTemporadas(temporadasNovo),
      cartazConferidoEm: limparTemporadas(temporadasNovo).length > 0 ? dataDeHojeSP() : "",
      galeria: galeriaNova,
      videos: videosNovos,
    }

    if (status === "rascunho") {
      if (rascunhoId) {
        await updateDoc(doc(db, "sugestoes", rascunhoId), { ...payload, status: "rascunho_admin" })
        setRascunhosAdmin(prev => prev.map(r => r.id === rascunhoId ? { id: rascunhoId, ...payload, status: "rascunho_admin" } : r))
      } else {
        const novoRef = doc(collection(db, "sugestoes"))
        await setDoc(novoRef, { ...payload, status: "rascunho_admin", data: new Date() })
        setRascunhoId(novoRef.id)
        setRascunhosAdmin(prev => [{ id: novoRef.id, ...payload, status: "rascunho_admin" }, ...prev])
      }
      alert("Rascunho salvo! Ele fica aqui mesmo na aba \"Adicionar musical\" até você publicar.")
      return
    }

    const slug = (formNovo.titulo
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-]/g, "")
      .replace(/^-+|-+$/g, "")
    ) || "musical-" + Date.now()

    const existe = await getDoc(doc(db, "musicais", slug))
    if (existe.exists()) {
      if (!window.confirm(`Já existe um musical com esse título ("${formNovo.titulo}"). Publicar vai SOBRESCREVER o existente e zerar as avaliações. Continuar?`)) return
    }

    await setDoc(doc(db, "musicais", slug), {
      ...payload,
      teatrosAdicionais: [],
      totalVotos: 0,
      somaEstrelas: 0,
      dataCriacao: new Date()
    })

    if (rascunhoId) {
      try { await deleteDoc(doc(db, "sugestoes", rascunhoId)) } catch (e) { /* não bloqueia a publicação */ }
      setRascunhosAdmin(prev => prev.filter(r => r.id !== rascunhoId))
    }

    setMusicais(prev => [{ id: slug, titulo: formNovo.titulo, direcao: payload.direcao, ano: formNovo.ano, capa: capaNovo }, ...prev])
    setFormNovo({ programaDigital: "" })
    setCapaNovo("")
    setTeatrosNovo([])
    setEquipeNovo(equipeInicial())
    setMusicosNovo([])
    setFontesNovo([])
    setPremiosNovo([])
    setCuriosidadesNovo([])
    setTemporadasNovo([])
    setRascunhoId(null)
    try { await gerarIndiceHome() } catch (e) { /* não bloqueia a publicação */ }
    alert("Musical publicado!")
    setAba("musicais")
    carregarAba("musicais")
  }

  function continuarRascunho(r) {
    setFormNovo({
      titulo: r.titulo || "",
      tituloOriginal: r.tituloOriginal || "",
      tipoObra: r.tipoObra || "Musical",
      sinopse: r.sinopse || "",
      elenco: r.elenco || "",
      elencoAdicional: r.elencoAdicional || "",
      personagens: r.personagens || "",
      ano: r.ano || "",
      duracao: r.duracao || 0,
      duracaoIntervalo: r.duracaoIntervalo === true,
      programaDigital: r.programaDigital || "",
      linkAlbum: r.linkAlbum || "",
      musicas: r.musicas || "",
      galeria: galeriaParaTexto(r.galeria),
      videos: videosParaTexto(r.videos),
    })
    setEquipeNovo(equipeDeDocumento(r))
    setMusicosNovo(musicosDeDocumento(r))
    setTeatrosNovo(teatrosDeDocumento(r))
    setFontesNovo(fontesDeDocumento(r))
    setPremiosNovo(premiosDeDocumento(r))
    setCuriosidadesNovo(Array.isArray(r.curiosidades) ? r.curiosidades : [])
    setCapaNovo(r.capa || "")
    setTemporadasNovo(limparTemporadas(r.temporadasCartaz))
    setCuriosidadesNovo(Array.isArray(r.curiosidades) ? r.curiosidades : [])
    setRascunhoId(r.id)
  }

  async function deletarRascunho(id, titulo) {
    if (!window.confirm(`Deletar o rascunho "${titulo || "sem título"}"? Esta ação não pode ser desfeita.`)) return
    await deleteDoc(doc(db, "sugestoes", id))
    setRascunhosAdmin(prev => prev.filter(r => r.id !== id))
    if (rascunhoId === id) {
      setRascunhoId(null)
      setFormNovo({ programaDigital: "" })
      setCapaNovo("")
      setTeatrosNovo([])
      setEquipeNovo(equipeInicial())
      setMusicosNovo([])
      setFontesNovo([])
      setPremiosNovo([])
      setCuriosidadesNovo([]); setTemporadasNovo([])
    }
  }

  // Conversões de galeria e vídeos entre texto (um item por linha) e lista.
  // Usadas na aba Adicionar, no rascunho e na edição de sugestão: um formato
  // novo de link passa a valer nos três lugares de uma vez.
  function galeriaDeTexto(texto) {
    if (Array.isArray(texto)) return texto
    return (texto || "")
      .split("\n")
      .map(linha => linha.trim())
      .filter(Boolean)
      .map(linha => {
        const [url, ...resto] = linha.split("|")
        return { url: url.trim(), credito: resto.join("|").trim() }
      })
  }

  function videosDeTexto(texto) {
    if (Array.isArray(texto)) return texto
    return (texto || "")
      .split("\n")
      .map(linha => linha.trim())
      .filter(Boolean)
      .map(linha => {
        const [link, ...resto] = linha.split("|")
        return { id: extrairIdYoutube(link.trim()), titulo: resto.join("|").trim() }
      })
      .filter(v => v.id)
  }

  function galeriaParaTexto(galeria) {
    if (typeof galeria === "string") return galeria
    return (galeria || [])
      .map(f => (typeof f === "string" ? f : `${f.url}${f.credito ? ` | ${f.credito}` : ""}`))
      .join("\n")
  }

  function videosParaTexto(videos) {
    if (typeof videos === "string") return videos
    return (videos || [])
      .map(v => `https://www.youtube.com/watch?v=${v.id}${v.titulo ? ` | ${v.titulo}` : ""}`)
      .join("\n")
  }

  function moverCuriosidadeEdicao(index, direcao) {
    const destino = index + direcao
    if (destino < 0 || destino >= curiosidadesEdicao.length) return
    const novo = [...curiosidadesEdicao]
    ;[novo[index], novo[destino]] = [novo[destino], novo[index]]
    setCuriosidadesEdicao(novo)
  }

  function abrirEdicaoSugestao(s) {
    setFormSugestao({
      titulo: s.titulo || "",
      tituloOriginal: s.tituloOriginal || "",
      tipoObra: s.tipoObra || "Musical",
      sinopse: s.sinopse || "",
      elenco: s.elenco || "",
      elencoAdicional: s.elencoAdicional || "",
      personagens: s.personagens || "",
      ano: s.ano || "",
      duracao: s.duracao || 0,
      duracaoIntervalo: s.duracaoIntervalo === true,
      programaDigital: s.programaDigital || "",
      linkAlbum: s.linkAlbum || "",
      musicas: s.musicas || "",
      galeria: galeriaParaTexto(s.galeria),
      videos: videosParaTexto(s.videos),
    })
    setEquipeEdicao(equipeDeDocumento(s))
    setMusicosEdicao(musicosDeDocumento(s))
    setTeatrosEdicao(teatrosDeDocumento(s))
    setFontesEdicao(fontesDeDocumento(s))
    setPremiosEdicao(premiosDeDocumento(s))
    setCuriosidadesEdicao(Array.isArray(s.curiosidades) ? s.curiosidades : [])
    setCapas(prev => ({ ...prev, [s.id]: s.capa || prev[s.id] || "" }))
    setEditandoSugestao(s.id)
  }

  async function salvarEdicaoSugestao(sugestaoId) {
    const payload = {
      ...montarPayload(formSugestao, equipeEdicao, musicosEdicao, teatrosEdicao, capas[sugestaoId] || "", fontesEdicao, premiosEdicao),
      curiosidades: curiosidadesEdicao.map(t => t.trim()).filter(Boolean),
      personagens: (formSugestao.personagens || "").trim(),
      galeria: galeriaDeTexto(formSugestao.galeria),
      videos: videosDeTexto(formSugestao.videos),
    }
    await updateDoc(doc(db, "sugestoes", sugestaoId), payload)
    setSugestoes(prev => prev.map(s => s.id === sugestaoId ? { ...s, ...payload } : s))
    setEditandoSugestao(null)
    setFormSugestao({})
    setEquipeEdicao(equipeInicial())
    setMusicosEdicao([])
    setTeatrosEdicao([])
    setFontesEdicao([])
    setPremiosEdicao([])
    setCuriosidadesEdicao([])
  }

  async function aprovar(sugestao) {
    const slug = (sugestao.titulo
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-]/g, "")
      .replace(/^-+|-+$/g, "")
    ) || "musical-" + Date.now()

    const existe = await getDoc(doc(db, "musicais", slug))
    if (existe.exists()) {
      if (!window.confirm(`Já existe um musical com esse título ("${sugestao.titulo}"). Publicar vai SOBRESCREVER o existente e zerar as avaliações. Continuar?`)) return
    }

    // Reconstrói tudo via tradutor: lê tanto o formato novo quanto o antigo,
    // resgatando dados de sugestões antigas que se perderiam de outra forma.
    const payload = montarPayload(
      {
        titulo: sugestao.titulo,
        tituloOriginal: sugestao.tituloOriginal,
        tipoObra: sugestao.tipoObra,
        sinopse: sugestao.sinopse,
        elenco: sugestao.elenco,
        elencoAdicional: sugestao.elencoAdicional,
        ano: sugestao.ano,
        duracao: sugestao.duracao,
        duracaoIntervalo: sugestao.duracaoIntervalo,
        programaDigital: sugestao.programaDigital,
        linkAlbum: sugestao.linkAlbum,
        musicas: sugestao.musicas,
      },
      equipeDeDocumento(sugestao),
      musicosDeDocumento(sugestao),
      teatrosDeDocumento(sugestao),
      capas[sugestao.id] || sugestao.capa || "",
      fontesDeDocumento(sugestao),
      premiosDeDocumento(sugestao),
    )

    // Campos que não passam pelo montarPayload
    payload.curiosidades = Array.isArray(sugestao.curiosidades)
      ? sugestao.curiosidades.map(t => String(t).trim()).filter(Boolean)
      : []
    payload.galeria = galeriaDeTexto(sugestao.galeria)
    payload.personagens = (sugestao.personagens || "").trim()
    payload.videos = videosDeTexto(sugestao.videos)

    // Rede de segurança: se por acaso não veio nenhuma equipe, reconstrói a
    // partir das strings de direção antigas.
    if (payload.equipeCriativa.length === 0) {
      payload.equipeCriativa = montarEquipeDeStrings(sugestao.direcao, sugestao.direcaoMusical)
    }

    await setDoc(doc(db, "musicais", slug), {
      ...payload,
      totalVotos: 0,
      somaEstrelas: 0,
      dataCriacao: new Date()
    })
    await updateDoc(doc(db, "sugestoes", sugestao.id), { status: "aprovado" })
    setSugestoes(prev => prev.filter(s => s.id !== sugestao.id))
    setCapas(prev => { const next = { ...prev }; delete next[sugestao.id]; return next })
    try { await gerarIndiceHome() } catch (e) { /* não bloqueia a aprovação */ }
  }

  async function rejeitar(sugestaoId) {
    await updateDoc(doc(db, "sugestoes", sugestaoId), { status: "rejeitado" })
    setSugestoes(prev => prev.filter(s => s.id !== sugestaoId))
  }

  async function mandarMensagemParaSugestor(sugestorUid) {
    if (!sugestorUid) return
    const conversasSnap = await getDocs(
      query(collection(db, "conversas"), where("participantes", "array-contains", usuario.uid))
    )
    const conversaExistente = conversasSnap.docs.find(d => d.data().participantes.includes(sugestorUid))
    if (conversaExistente) {
      navigate(`/mensagens/${conversaExistente.id}`)
    } else {
      const novaConversa = await addDoc(collection(db, "conversas"), {
        participantes: [usuario.uid, sugestorUid],
        ultimaMensagem: "",
        ultimaMensagemData: serverTimestamp(),
        naoLidas: { [usuario.uid]: 0, [sugestorUid]: 0 },
      })
      navigate(`/mensagens/${novaConversa.id}`)
    }
  }

  async function resolverRelato(relatoId) {
    await deleteDoc(doc(db, "relatorios", relatoId))
    setRelatos(prev => prev.filter(r => r.id !== relatoId))
  }

  async function deletarMusical(musicalId, titulo) {
    if (!window.confirm(`Tem certeza que quer deletar "${titulo}"? Esta ação não pode ser desfeita.`)) return
    await deleteDoc(doc(db, "musicais", musicalId))
    setMusicais(prev => prev.filter(m => m.id !== musicalId))
    try { await gerarIndiceHome() } catch (e) { /* não bloqueia a deleção */ }
  }

  async function arquivarMusical(musicalId, titulo, estaArquivado) {
    const acao = estaArquivado ? "desarquivar" : "arquivar"
    if (!window.confirm(`Deseja ${acao} "${titulo}"?`)) return
    await updateDoc(doc(db, "musicais", musicalId), { arquivado: !estaArquivado })
    if (estaArquivado) {
      // Desarquivando: sai da lista de arquivados, volta pra publicados.
      const alvo = arquivados.find(m => m.id === musicalId)
      setArquivados(prev => prev.filter(m => m.id !== musicalId))
      if (alvo) setMusicais(prev => [{ ...alvo, arquivado: false }, ...prev.filter(m => m.id !== musicalId)])
    } else {
      // Arquivando: sai de publicados, entra em arquivados.
      const alvo = musicais.find(m => m.id === musicalId)
      setMusicais(prev => prev.filter(m => m.id !== musicalId))
      if (alvo) setArquivados(prev => [{ ...alvo, arquivado: true }, ...prev.filter(m => m.id !== musicalId)])
    }
    try { await gerarIndiceHome() } catch (e) { /* não bloqueia */ }
  }

  async function marcarMensagemLida(mensagemId) {
    await updateDoc(doc(db, "mensagens", mensagemId), { lida: true })
    setMensagens(prev => prev.map(m => m.id === mensagemId ? { ...m, lida: true } : m))
  }

  async function deletarMensagem(mensagemId) {
    if (!window.confirm("Deletar esta mensagem?")) return
    await deleteDoc(doc(db, "mensagens", mensagemId))
    setMensagens(prev => prev.filter(m => m.id !== mensagemId))
  }

  // ── Entidades (perfis enriquecidos) ─────────────────────────────────────────

  async function fazerUploadImagemEntidade(arquivo) {
    if (!arquivo) return
    if (!arquivo.type.startsWith("image/")) {
      alert("Selecione um arquivo de imagem.")
      return
    }
    setEnviandoImagemEntidade(true)
    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = () => reject(new Error("Falha ao ler o arquivo"))
        reader.readAsDataURL(arquivo)
      })
      const resposta = await fetch("/api/upload-imagem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imagemBase64: base64,
          nomeArquivo: arquivo.name,
          pasta: "entidades",
        }),
      })
      const dados = await resposta.json()
      if (!resposta.ok || !dados.urlGrande) {
        throw new Error(dados.erro || "Erro no upload")
      }
      setFormEntidade(prev => ({ ...prev, imagem: dados.urlGrande }))
    } catch (e) {
      alert("Erro ao enviar a imagem. Tente novamente.")
    }
    setEnviandoImagemEntidade(false)
  }

  function limparFormEntidade() {
    setFormEntidade({ tipo: "artista", tipoImagem: "foto" })
    setExtrasEntidade([])
    setFotosTrabalho([])
    setVideosTrabalho([])
    setEditandoEntidadeId(null)
    setMostrarFormEntidade(false)
  }

  function editarEntidade(e) {
    setFormEntidade({
      tipo: e.tipo || "artista",
      nome: e.nome || "",
      profissao: e.profissao || "",
      bio: e.bio || "",
      imagem: e.imagem || "",
      tipoImagem: e.tipoImagem || "foto",
      instagram: e.links?.instagram || "",
      facebook: e.links?.facebook || "",
      tiktok: e.links?.tiktok || "",
      x: e.links?.x || "",
      site: e.links?.site || "",
      email: e.links?.email || "",
      formacao: e.formacao || "",
      contato: e.contato || "",
      destaques: Array.isArray(e.destaques) ? e.destaques.join(", ") : "",
      publicado: e.publicado === true,
    })
    setExtrasEntidade(Array.isArray(e.links?.extras) ? e.links.extras.map(x => ({ ...x })) : [])
    setFotosTrabalho(Array.isArray(e.fotosTrabalho) ? [...e.fotosTrabalho] : [])
    setVideosTrabalho(
      Array.isArray(e.videosYoutube) && e.videosYoutube.length > 0
        ? [...e.videosYoutube]
        : (e.videoYoutube ? [e.videoYoutube] : [])
    )
    setEditandoEntidadeId(e.id)
    setMostrarFormEntidade(true)
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  async function salvarEntidade() {
    const nome = (formEntidade.nome || "").trim()
    if (!nome) {
      alert("O nome é obrigatório.")
      return
    }
    const novoId = normalizarNome(nome)
    if (!novoId) {
      alert("Nome inválido.")
      return
    }

    const extrasLimpos = extrasEntidade
      .map(x => ({ label: (x.label || "").trim(), url: (x.url || "").trim() }))
      .filter(x => x.label && x.url)

    const destaquesArray = (formEntidade.destaques || "")
      .split(",")
      .map(s => s.trim())
      .filter(Boolean)

    const payload = {
      tipo: formEntidade.tipo || "artista",
      nome,
      profissao: (formEntidade.profissao || "").trim(),
      bio: (formEntidade.bio || "").trim(),
      imagem: (formEntidade.imagem || "").trim(),
      tipoImagem: formEntidade.tipoImagem || "foto",
      links: {
        instagram: (formEntidade.instagram || "").trim(),
        facebook: (formEntidade.facebook || "").trim(),
        tiktok: (formEntidade.tiktok || "").trim(),
        x: (formEntidade.x || "").trim(),
        site: (formEntidade.site || "").trim(),
        email: (formEntidade.email || "").trim(),
        extras: extrasLimpos,
      },
      formacao: (formEntidade.formacao || "").trim(),
      contato: (formEntidade.contato || "").trim(),
      destaques: destaquesArray,
      videosYoutube: videosTrabalho.map(v => extrairIdYoutube((v || "").trim())).filter(Boolean),
      fotosTrabalho: fotosTrabalho.map(u => (u || "").trim()).filter(Boolean).slice(0, 20),
      publicado: formEntidade.publicado === true,
    }

    if (editandoEntidadeId && editandoEntidadeId !== novoId) {
      const jaExiste = await getDoc(doc(db, "entidades", novoId))
      if (jaExiste.exists()) {
        if (!window.confirm(`Já existe uma entidade com o ID "${novoId}". Salvar vai sobrescrevê-la. Continuar?`)) return
      }
      await deleteDoc(doc(db, "entidades", editandoEntidadeId))
    } else if (!editandoEntidadeId) {
      const jaExiste = await getDoc(doc(db, "entidades", novoId))
      if (jaExiste.exists()) {
        if (!window.confirm(`Já existe uma entidade com esse nome ("${nome}"). Salvar vai sobrescrevê-la. Continuar?`)) return
      }
    }

    await setDoc(doc(db, "entidades", novoId), payload)
    setEntidades(prev => {
      const semAntigo = prev.filter(x => x.id !== editandoEntidadeId && x.id !== novoId)
      return [{ id: novoId, ...payload }, ...semAntigo].sort((a, b) => (a.nome || "").localeCompare(b.nome || ""))
    })
    limparFormEntidade()
    alert("Entidade salva!")
  }

  async function deletarEntidade(id, nome) {
    if (!window.confirm(`Deletar a entidade "${nome}"? Esta ação não pode ser desfeita.`)) return
    await deleteDoc(doc(db, "entidades", id))
    setEntidades(prev => prev.filter(x => x.id !== id))
    if (editandoEntidadeId === id) limparFormEntidade()
  }

  // ── Renderizadores de campos ─────────────────────────────────────────────────

  const campoSugestao = (label, chave, multiline = false) => (
    <div style={{ marginBottom: "12px" }}>
      <label style={{ display: "block", fontSize: "12px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "4px" }}>
        {label}
      </label>
      {multiline ? (
        <textarea value={formSugestao[chave] || ""} onChange={e => setFormSugestao(prev => ({ ...prev, [chave]: e.target.value }))}
          style={{ width: "100%", height: "80px", padding: "8px 12px", border: "1px solid #e8e8e4", borderRadius: "6px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", resize: "vertical" }} />
      ) : (
        <input type="text" value={formSugestao[chave] || ""} onChange={e => setFormSugestao(prev => ({ ...prev, [chave]: e.target.value }))}
          style={{ width: "100%", padding: "8px 12px", border: "1px solid #e8e8e4", borderRadius: "6px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none" }} />
      )}
    </div>
  )

  const campoEntidade = (label, chave, multiline = false, placeholder = "") => (
    <div style={{ marginBottom: "12px" }}>
      <label style={{ display: "block", fontSize: "12px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "4px" }}>
        {label}
      </label>
      {multiline ? (
        <textarea value={formEntidade[chave] || ""} onChange={ev => setFormEntidade(prev => ({ ...prev, [chave]: ev.target.value }))} placeholder={placeholder}
          style={{ width: "100%", height: "90px", padding: "8px 12px", border: "1px solid #e8e8e4", borderRadius: "6px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", resize: "vertical" }} />
      ) : (
        <input type="text" value={formEntidade[chave] || ""} onChange={ev => setFormEntidade(prev => ({ ...prev, [chave]: ev.target.value }))} placeholder={placeholder}
          style={{ width: "100%", padding: "8px 12px", border: "1px solid #e8e8e4", borderRadius: "6px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none" }} />
      )}
    </div>
  )

  const campoNovo = (label, chave, multiline = false) => (
    <div style={{ marginBottom: "12px" }}>
      <label style={{ display: "block", fontSize: "12px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "4px" }}>
        {label}
      </label>
      {multiline ? (
        <textarea value={formNovo[chave] || ""} onChange={e => setFormNovo(prev => ({ ...prev, [chave]: e.target.value }))}
          style={{ width: "100%", height: "100px", padding: "8px 12px", border: "1px solid #e8e8e4", borderRadius: "6px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", resize: "vertical" }} />
      ) : (
        <input type="text" value={formNovo[chave] || ""} onChange={e => setFormNovo(prev => ({ ...prev, [chave]: e.target.value }))}
          style={{ width: "100%", padding: "8px 12px", border: "1px solid #e8e8e4", borderRadius: "6px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none" }} />
      )}
    </div>
  )

  const inputEquipeStyle = { flex: 1, padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none" }
  const cargoLivreStyle = { width: "150px", padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", flexShrink: 0 }

  // Editor de equipe genérico — recebe os estados como parâmetro
  function renderEditorEquipe(equipe, setEquipe) {
    return (
      <div style={{ marginBottom: "20px" }}>
        <label style={{ display: "block", fontSize: "12px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "10px" }}>
          Equipe
        </label>
        {equipe.map((item, i) => {
          const mostrarDivisor = i === ESSENCIAIS.length
          if (item.livre) {
            return (
              <div key={i}>
                <div style={{ display: "flex", gap: "8px", marginBottom: "8px", alignItems: "center" }}>
                  <input type="text" placeholder="Cargo" value={item.cargoTexto || ""} onChange={e => mudarCargoLivreEm(equipe, setEquipe, i, e.target.value)} style={cargoLivreStyle} />
                  <input type="text" placeholder="Nomes (separados por vírgula)" value={item.nomesTexto} onChange={e => mudarNomesEm(equipe, setEquipe, i, e.target.value)} style={inputEquipeStyle} />
                  <button onClick={() => { const nova = [...equipe]; [nova[i - 1], nova[i]] = [nova[i], nova[i - 1]]; setEquipe(nova) }} disabled={!equipe[i - 1]?.livre} style={{ background: "none", border: "none", color: equipe[i - 1]?.livre ? "#888" : "#ddd", cursor: equipe[i - 1]?.livre ? "pointer" : "default", fontSize: "12px", padding: "10px 2px" }} title="Mover para cima">▲</button><button onClick={() => { const nova = [...equipe]; [nova[i], nova[i + 1]] = [nova[i + 1], nova[i]]; setEquipe(nova) }} disabled={!equipe[i + 1]?.livre} style={{ background: "none", border: "none", color: equipe[i + 1]?.livre ? "#888" : "#ddd", cursor: equipe[i + 1]?.livre ? "pointer" : "default", fontSize: "12px", padding: "10px 2px" }} title="Mover para baixo">▼</button><button onClick={() => removerLinhaEquipeEm(equipe, setEquipe, i)} style={{ background: "none", border: "none", color: "#cc0000", cursor: "pointer", fontSize: "16px", padding: "10px 4px" }} title="Remover">✕</button>
                </div>
              </div>
            )
          }
          return (
            <div key={i}>
              {mostrarDivisor && (() => {
                    const iMusica = equipe.findIndex(r => r.essencial && r.funcao === "Música Original")
                    if (iMusica < 0) return null
                    return (
                      <label style={{ display: "flex", alignItems: "center", gap: "8px", margin: "2px 0 0 158px", fontSize: "14px", color: "#444", cursor: "pointer" }}>
                        <input type="checkbox" checked={equipe[iMusica].cancoes === true}
                          onChange={e => { const nova = [...equipe]; nova[iMusica] = { ...nova[iMusica], cancoes: e.target.checked }; setEquipe(nova) }} />
                        Música Original: são canções que já existiam (aparece como "Canções")
                      </label>
                    )
                  })()}
                  {mostrarDivisor && <div style={{ borderTop: "1px solid #eee", margin: "14px 0 12px" }} />}
              <div style={{ display: "flex", gap: "8px", marginBottom: "8px", alignItems: "center" }}>
                <span style={{ width: "150px", fontSize: "14px", fontWeight: item.essencial ? "600" : "400", color: item.essencial ? "#1a1a1a" : "#444", flexShrink: 0 }}>{item.funcao}</span>
                <input type="text" placeholder="Nomes (separados por vírgula)" value={item.nomesTexto} onChange={e => mudarNomesEm(equipe, setEquipe, i, e.target.value)} style={inputEquipeStyle} />
              </div>
            </div>
          )
        })}
        <button onClick={() => adicionarCargoLivreEm(equipe, setEquipe)} style={{ background: "none", border: "1px dashed #ccc", borderRadius: "6px", padding: "8px 16px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", color: "#888", cursor: "pointer", marginTop: "4px" }}>
          + Adicionar cargo
        </button>
      </div>
    )
  }

  // Editor de músicos genérico
  function renderEditorMusicos(musicos, setMusicos) {
    return (
      <div style={{ marginBottom: "20px" }}>
        <label style={{ display: "block", fontSize: "12px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "10px" }}>
          Músicos (por local)
        </label>
        {musicos.map((item, i) => (
          <div key={i} style={{ display: "flex", gap: "8px", marginBottom: "8px", alignItems: "flex-start" }}>
            <input type="text" placeholder="Local (ex: São Paulo)" value={item.local}
              onChange={e => { const novo = [...musicos]; novo[i] = { ...novo[i], local: e.target.value }; setMusicos(novo) }}
              style={{ width: "160px", padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", flexShrink: 0 }} />
            <textarea placeholder="Nomes (separados por vírgula)" value={item.nomesTexto} rows={3}
              onChange={e => { const novo = [...musicos]; novo[i] = { ...novo[i], nomesTexto: e.target.value }; setMusicos(novo) }}
              style={{ flex: 1, padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", resize: "vertical", lineHeight: 1.5 }} />
            <button onClick={() => setMusicos(musicos.filter((_, idx) => idx !== i))}
              style={{ background: "none", border: "none", color: "#cc0000", cursor: "pointer", fontSize: "16px", padding: "10px 4px" }} title="Remover">✕</button>
          </div>
        ))}
        <button onClick={() => setMusicos([...musicos, { local: "", nomesTexto: "" }])}
          style={{ background: "none", border: "1px dashed #ccc", borderRadius: "6px", padding: "8px 16px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", color: "#888", cursor: "pointer" }}>
          + Adicionar local
        </button>
      </div>
    )
  }

  // Editor de músicas genérico (string multilinha; "---" separa os atos)
  function renderEditorMusicas(valor, aoMudar) {
    return (
      <div style={{ marginBottom: "20px" }}>
        <label style={{ display: "block", fontSize: "12px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "4px" }}>
          Músicas
        </label>
        <p style={{ fontSize: "13px", color: "#aaa", marginTop: 0, marginBottom: "8px", lineHeight: 1.5 }}>
          Uma por linha, com o título em português da montagem. Em musicais de dois atos, uma linha só com --- separa o primeiro do segundo.
        </p>
        <textarea value={valor || ""} onChange={e => aoMudar(e.target.value)} rows={12}
          placeholder={"Abertura\nPrimeira música\n---\nEntreato\nSegunda música"}
          style={{ width: "100%", padding: "8px 12px", border: "1px solid #e8e8e4", borderRadius: "6px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", resize: "vertical", lineHeight: 1.5 }} />
      </div>
    )
  }

  // Resumo das músicas para o card da sugestão (ex: "22 músicas em 2 atos")
  function resumoMusicas(texto) {
    const atos = lerMusicas(texto)
    const total = atos.reduce((soma, ato) => soma + ato.length, 0)
    if (total === 0) return ""
    const base = `${total} ${total === 1 ? "música" : "músicas"}`
    return atos.length > 1 ? `${base} em ${atos.length} atos` : base
  }

  // Editor de fontes genérico
  function renderEditorFontes(fontes, setFontes) {
    return (
      <div style={{ marginBottom: "20px" }}>
        <label style={{ display: "block", fontSize: "12px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "10px" }}>
          Fontes (de onde a informação foi tirada)
        </label>
        {fontes.map((item, i) => (
          <div key={i} style={{ display: "flex", gap: "8px", marginBottom: "8px", alignItems: "center" }}>
            <input type="text" placeholder="Descrição (ex: Folha de S.Paulo, 12/03/1998)" value={item.descricao}
              onChange={e => { const novo = [...fontes]; novo[i] = { ...novo[i], descricao: e.target.value }; setFontes(novo) }}
              style={{ flex: 1, padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none" }} />
            <input type="text" placeholder="Link (opcional)" value={item.link}
              onChange={e => { const novo = [...fontes]; novo[i] = { ...novo[i], link: e.target.value }; setFontes(novo) }}
              style={{ width: "200px", padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", flexShrink: 0 }} />
            <button onClick={() => setFontes(fontes.filter((_, idx) => idx !== i))}
              style={{ background: "none", border: "none", color: "#cc0000", cursor: "pointer", fontSize: "16px", padding: "10px 4px" }} title="Remover">✕</button>
          </div>
        ))}
        <button onClick={() => setFontes([...fontes, { descricao: "", link: "" }])}
          style={{ background: "none", border: "1px dashed #ccc", borderRadius: "6px", padding: "8px 16px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", color: "#888", cursor: "pointer" }}>
          + Adicionar fonte
        </button>
      </div>
    )
  }

  // Editor de prêmios genérico (só vitórias)
  function renderEditorPremios(premios, setPremios) {
    return (
      <div style={{ marginBottom: "20px" }}>
        <label style={{ display: "block", fontSize: "12px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "10px" }}>
          Prêmios (só vitórias)
        </label>
        {premios.map((item, i) => (
          <div key={i} style={{ display: "flex", gap: "8px", marginBottom: "8px", alignItems: "center" }}>
            <input type="text" placeholder="Nome do prêmio" value={item.nome}
              onChange={e => { const novo = [...premios]; novo[i] = { ...novo[i], nome: e.target.value }; setPremios(novo) }}
              style={{ flex: 2, padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none" }} />
            <input type="text" placeholder="Ano" value={item.ano}
              onChange={e => { const novo = [...premios]; novo[i] = { ...novo[i], ano: e.target.value }; setPremios(novo) }}
              style={{ width: "90px", padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", flexShrink: 0 }} />
            <input type="text" placeholder="Categoria" value={item.categoria}
              onChange={e => { const novo = [...premios]; novo[i] = { ...novo[i], categoria: e.target.value }; setPremios(novo) }}
              style={{ flex: 2, padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none" }} />
            <button onClick={() => setPremios(premios.filter((_, idx) => idx !== i))}
              style={{ background: "none", border: "none", color: "#cc0000", cursor: "pointer", fontSize: "16px", padding: "10px 4px" }} title="Remover">✕</button>
          </div>
        ))}
        <button onClick={() => setPremios([...premios, { nome: "", ano: "", categoria: "" }])}
          style={{ background: "none", border: "1px dashed #ccc", borderRadius: "6px", padding: "8px 16px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", color: "#888", cursor: "pointer" }}>
          + Adicionar prêmio
        </button>
      </div>
    )
  }

  // Editor de curiosidades genérico
  function renderEditorCuriosidades(curiosidades, setCuriosidades, moverCuriosidade) {
    return (
      <div style={{ marginBottom: "20px" }}>
        <label style={{ display: "block", fontSize: "12px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "10px" }}>
          Curiosidades
        </label>
        {curiosidades.map((texto, i) => (
          <div key={i} style={{ display: "flex", gap: "8px", marginBottom: "8px", alignItems: "flex-start" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              <button onClick={() => moverCuriosidade(i, -1)} disabled={i === 0}
                style={{ background: "none", border: "1px solid #e8e8e4", borderRadius: "4px", padding: "2px 6px", cursor: i === 0 ? "default" : "pointer", color: i === 0 ? "#ddd" : "#888", fontSize: "12px" }} title="Mover para cima">▲</button>
              <button onClick={() => moverCuriosidade(i, 1)} disabled={i === curiosidades.length - 1}
                style={{ background: "none", border: "1px solid #e8e8e4", borderRadius: "4px", padding: "2px 6px", cursor: i === curiosidades.length - 1 ? "default" : "pointer", color: i === curiosidades.length - 1 ? "#ddd" : "#888", fontSize: "12px" }} title="Mover para baixo">▼</button>
            </div>
            <textarea placeholder="Curiosidade" value={texto} rows={2}
              onChange={e => { const novo = [...curiosidades]; novo[i] = e.target.value; setCuriosidades(novo) }}
              style={{ flex: 1, padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", resize: "vertical", lineHeight: 1.5 }} />
            <button onClick={() => setCuriosidades(curiosidades.filter((_, idx) => idx !== i))}
              style={{ background: "none", border: "none", color: "#cc0000", cursor: "pointer", fontSize: "16px", padding: "10px 4px" }} title="Remover">✕</button>
          </div>
        ))}
        <button onClick={() => setCuriosidades([...curiosidades, ""])}
          style={{ background: "none", border: "1px dashed #ccc", borderRadius: "6px", padding: "8px 16px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", color: "#888", cursor: "pointer" }}>
          + Adicionar curiosidade
        </button>
      </div>
    )
  }

  // Editor de teatros genérico
  function renderEditorTeatros(teatros, setTeatros, moverTeatro) {
    return (
      <div style={{ marginBottom: "20px" }}>
        <label style={{ display: "block", fontSize: "12px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "10px" }}>
          Teatros (o primeiro da lista é considerado a estreia)
        </label>
        {teatros.map((item, i) => (
          <div key={i} style={{ display: "flex", gap: "8px", marginBottom: "8px", alignItems: "flex-start" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
              <button onClick={() => moverTeatro(i, -1)} disabled={i === 0}
                style={{ background: "none", border: "1px solid #e8e8e4", borderRadius: "4px", padding: "2px 6px", cursor: i === 0 ? "default" : "pointer", color: i === 0 ? "#ddd" : "#888", fontSize: "12px" }} title="Mover para cima">▲</button>
              <button onClick={() => moverTeatro(i, 1)} disabled={i === teatros.length - 1}
                style={{ background: "none", border: "1px solid #e8e8e4", borderRadius: "4px", padding: "2px 6px", cursor: i === teatros.length - 1 ? "default" : "pointer", color: i === teatros.length - 1 ? "#ddd" : "#888", fontSize: "12px" }} title="Mover para baixo">▼</button>
            </div>
            <input type="text" placeholder="Ano" value={item.ano}
              onChange={e => { const novo = [...teatros]; novo[i] = { ...novo[i], ano: e.target.value }; setTeatros(novo) }}
              style={{ width: "90px", padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none" }} />
            <input type="text" placeholder="Teatros (separados por vírgula)" value={item.teatrosTexto}
              onChange={e => { const novo = [...teatros]; novo[i] = { ...novo[i], teatrosTexto: e.target.value }; setTeatros(novo) }}
              style={{ flex: 1, padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none" }} />
            <button onClick={() => setTeatros(teatros.filter((_, idx) => idx !== i))}
              style={{ background: "none", border: "none", color: "#cc0000", cursor: "pointer", fontSize: "16px", padding: "10px 4px" }} title="Remover">✕</button>
          </div>
        ))}
        <button onClick={() => setTeatros([...teatros, { ano: "", teatrosTexto: "" }])}
          style={{ background: "none", border: "1px dashed #ccc", borderRadius: "6px", padding: "8px 16px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", color: "#888", cursor: "pointer" }}>
          + Adicionar teatro
        </button>
      </div>
    )
  }

  const editorEquipe = renderEditorEquipe(equipeNovo, setEquipeNovo)
  const editorMusicos = renderEditorMusicos(musicosNovo, setMusicosNovo)

  const cutoffJanela = Date.now() - Number(janela) * 24 * 60 * 60 * 1000
  const rankingEmAlta = (() => {
    const mapa = {}
    emAltaVotos.forEach(v => {
      const quando = v.data?.toDate ? v.data.toDate().getTime() : 0
      if (quando < cutoffJanela) return
      if (!mapa[v.musicalId]) mapa[v.musicalId] = { musicalId: v.musicalId, titulo: v.titulo || v.musicalId, capa: capasAtuais[v.musicalId] || v.capa || "", count: 0, soma: 0 }
      mapa[v.musicalId].count += 1
      mapa[v.musicalId].soma += Number(v.estrelas) || 0
    })
    return Object.values(mapa).sort((a, b) => b.count - a.count)
  })()

  const naoLidas = mensagens.filter(m => !m.lida).length

  if (!usuario) return <main><p>Carregando...</p></main>
  if (!ADMINS.includes(usuario.uid)) return <main><p>Acesso negado.</p></main>

  return (
    <main>
      <button className="voltar" onClick={() => navigate("/")}>← Voltar</button>
      <p className="section-label">Painel de administração</p>
      <h1 className="page-title">Admin</h1>

      <div style={{ display: "flex", gap: "12px", marginBottom: "32px", flexWrap: "wrap" }}>
        <button onClick={() => trocarAba("sugestoes")} className={aba === "sugestoes" ? "btn-comentar" : "btn-sair"}>
          Sugestões pendentes {carregadas.has("sugestoes") && sugestoes.length > 0 && `(${sugestoes.length})`}
        </button>
        <button onClick={() => trocarAba("adicionar")} className={aba === "adicionar" ? "btn-comentar" : "btn-sair"}>
          ➕ Adicionar musical {carregadas.has("adicionar") && rascunhosAdmin.length > 0 && `(${rascunhosAdmin.length} rascunho${rascunhosAdmin.length > 1 ? "s" : ""})`}
        </button>
        <button onClick={() => trocarAba("relatos")} className={aba === "relatos" ? "btn-comentar" : "btn-sair"}>
          Relatos de erro {carregadas.has("relatos") && relatos.length > 0 && `(${relatos.length})`}
        </button>
        <button onClick={() => trocarAba("musicais")} className={aba === "musicais" ? "btn-comentar" : "btn-sair"}>
          Musicais publicados {carregadas.has("musicais") && `(${musicais.filter(m => m.arquivado !== true).length})`}
        </button>
        <button onClick={() => trocarAba("arquivados")} className={aba === "arquivados" ? "btn-comentar" : "btn-sair"}>
          📦 Arquivados {carregadas.has("arquivados") && arquivados.length > 0 && `(${arquivados.length})`}
        </button>
        <button onClick={() => trocarAba("mensagens")} className={aba === "mensagens" ? "btn-comentar" : "btn-sair"}>
          Mensagens {carregadas.has("mensagens") && naoLidas > 0 && `(${naoLidas} nova${naoLidas > 1 ? "s" : ""})`}
        </button>
        <button onClick={() => trocarAba("emalta")} className={aba === "emalta" ? "btn-comentar" : "btn-sair"}>
          🔥 Em alta
        </button>
        <button onClick={() => trocarAba("visitas")} className={aba === "visitas" ? "btn-comentar" : "btn-sair"}>
          Visitas
        </button>
        <button onClick={() => trocarAba("entidades")} className={aba === "entidades" ? "btn-comentar" : "btn-sair"}>
          🎭 Entidades {carregadas.has("entidades") && entidades.length > 0 && `(${entidades.length})`}
        </button>
        <button onClick={() => trocarAba("teatros")} className={aba === "teatros" ? "btn-comentar" : "btn-sair"}>
          Teatros
        </button>
        <button onClick={() => trocarAba("pendencias")} className={aba === "pendencias" ? "btn-comentar" : "btn-sair"}>
          Pendências
        </button>
                {ehDonoDoJogo(usuario) && (
          <button onClick={() => trocarAba("produtor")} className={aba === "produtor" ? "btn-comentar" : "btn-sair"}>
            Produtor (jogo)
          </button>
        )}
        <button onClick={() => trocarAba("comunicado")} className={aba === "comunicado" ? "btn-comentar" : "btn-sair"}>
          📢 Comunicado
        </button>
      </div>

      {carregando ? (
        <p style={{ color: "#888" }}>Carregando...</p>
      ) : aba === "sugestoes" ? (
        sugestoes.length === 0 ? (
          <p style={{ color: "#888" }}>Nenhuma sugestão pendente.</p>
        ) : (
          sugestoes.map(s => (
            <div key={s.id} style={{ background: "#fff", border: "1px solid #e8e8e4", borderRadius: "12px", padding: "20px", marginBottom: "16px" }}>
              {editandoSugestao === s.id ? (
                <>
                  <h2 style={{ fontFamily: "var(--fonte-titulo)", fontSize: "18px", marginBottom: "16px" }}>Editando sugestão</h2>
                  {campoSugestao("Título", "titulo")}
                  {campoSugestao("Título original", "tituloOriginal")}

                  <div style={{ marginBottom: "12px" }}>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "4px" }}>Tipo de obra</label>
                    <select value={formSugestao.tipoObra || "Musical"} onChange={e => setFormSugestao(prev => ({ ...prev, tipoObra: e.target.value }))}
                      style={{ padding: "8px 12px", border: "1px solid #e8e8e4", borderRadius: "6px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", background: "#fff" }}>
                      {TIPOS_OBRA.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>

                  {campoSugestao("Sinopse", "sinopse", true)}
                  {renderEditorEquipe(equipeEdicao, setEquipeEdicao)}
                  {campoSugestao("Elenco de estreia", "elenco", true)}
                  {campoSugestao("Elenco adicional", "elencoAdicional", true)}
                  <CampoPersonagens form={formSugestao} setForm={setFormSugestao} />
                  {renderEditorMusicos(musicosEdicao, setMusicosEdicao)}
                  {campoSugestao("Ano", "ano")}
                  <CampoDuracao form={formSugestao} setForm={setFormSugestao} />
                  {renderEditorTeatros(teatrosEdicao, setTeatrosEdicao, moverTeatroEdicao)}
                  {renderEditorMusicas(formSugestao.musicas, valor => setFormSugestao(prev => ({ ...prev, musicas: valor })))}
                  {campoSugestao("Galeria de fotos (uma URL por linha, opcional: url | crédito)", "galeria", true)}
                  {campoSugestao("Vídeos do YouTube (um link por linha, opcional: link | título)", "videos", true)}
                  {campoSugestao("Link do programa digital (opcional)", "programaDigital")}
                  {campoSugestao("Links do álbum gravado (um por linha — só gravação da montagem brasileira)", "linkAlbum", true)}
                  {renderEditorPremios(premiosEdicao, setPremiosEdicao)}
                  <div style={{ marginBottom: "16px" }}>
                    <label style={{ display: "block", fontSize: "12px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "6px" }}>
                      Capa (opcional)
                    </label>
                    <div style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: "8px" }}>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", background: enviandoCapaSugestao === s.id ? "#ccc" : "#1a1a1a", color: "#F5C518", borderRadius: "8px", padding: "8px 16px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", fontWeight: "600", cursor: enviandoCapaSugestao === s.id ? "wait" : "pointer" }}>
                        {enviandoCapaSugestao === s.id ? "Enviando..." : "📤 Enviar imagem"}
                        <input type="file" accept="image/*" disabled={enviandoCapaSugestao === s.id}
                          onChange={e => { fazerUploadCapaSugestao(e.target.files[0], s.id); e.target.value = "" }}
                          style={{ display: "none" }} />
                      </label>
                      <span style={{ fontSize: "12px", color: "#aaa" }}>ou cole uma URL abaixo</span>
                    </div>
                    <input type="text" placeholder="https://..." value={capas[s.id] || ""}
                      onChange={e => setCapas(prev => ({ ...prev, [s.id]: e.target.value }))}
                      style={{ width: "100%", padding: "8px 12px", border: "1px solid #e8e8e4", borderRadius: "6px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", marginBottom: "8px" }} />
                    {capas[s.id] && (
                      <img src={capas[s.id]} alt="Preview" style={{ width: "80px", height: "110px", objectFit: "cover", borderRadius: "6px", border: "1px solid #e8e8e4" }} />
                    )}
                  </div>
                  {renderEditorFontes(fontesEdicao, setFontesEdicao)}
                  {renderEditorCuriosidades(curiosidadesEdicao, setCuriosidadesEdicao, moverCuriosidadeEdicao)}
                  <div style={{ display: "flex", gap: "12px", marginTop: "8px" }}>
                    <button className="btn-comentar" onClick={() => salvarEdicaoSugestao(s.id)}>Salvar edição</button>
                    <button className="btn-sair" onClick={() => { setEditandoSugestao(null); setFormSugestao({}); setEquipeEdicao(equipeInicial()); setMusicosEdicao([]); setTeatrosEdicao([]); setFontesEdicao([]); setPremiosEdicao([]); setCuriosidadesEdicao([]) }}>Cancelar</button>
                  </div>
                </>
              ) : (
                <>
                  <h2 style={{ fontFamily: "var(--fonte-titulo)", fontSize: "20px", marginBottom: "12px" }}>{s.titulo}</h2>
                  {s.tituloOriginal && <p style={{ fontSize: "14px", color: "#444", marginBottom: "4px" }}><strong>Título original:</strong> {s.tituloOriginal}</p>}
                  {s.sinopse && <p style={{ fontSize: "14px", color: "#444", marginBottom: "8px" }}><strong>Sinopse:</strong> {s.sinopse}</p>}
                  {s.direcao && <p style={{ fontSize: "14px", color: "#444", marginBottom: "4px" }}><strong>Direção:</strong> {s.direcao}</p>}
                  {s.direcaoMusical && <p style={{ fontSize: "14px", color: "#444", marginBottom: "4px" }}><strong>Direção musical:</strong> {s.direcaoMusical}</p>}
                  {s.producao && <p style={{ fontSize: "14px", color: "#444", marginBottom: "4px" }}><strong>Produtora:</strong> {s.producao}</p>}
                  {s.elenco && <p style={{ fontSize: "14px", color: "#444", marginBottom: "4px" }}><strong>Elenco:</strong> {s.elenco}</p>}
                  {s.elencoAdicional && <p style={{ fontSize: "14px", color: "#444", marginBottom: "4px" }}><strong>Elenco adicional:</strong> {s.elencoAdicional}</p>}
                  {s.versionista && <p style={{ fontSize: "14px", color: "#444", marginBottom: "4px" }}><strong>Versionista:</strong> {s.versionista}</p>}
                  {s.textoOriginal && <p style={{ fontSize: "14px", color: "#444", marginBottom: "4px" }}><strong>Texto original:</strong> {s.textoOriginal}</p>}
                  {s.musicaOriginal && <p style={{ fontSize: "14px", color: "#444", marginBottom: "4px" }}><strong>{rotuloMusica(s)}:</strong> {s.musicaOriginal}</p>}
                  {s.ano && <p style={{ fontSize: "14px", color: "#444", marginBottom: "4px" }}><strong>Ano:</strong> {s.ano}</p>}
                  {s.teatro && <p style={{ fontSize: "14px", color: "#444", marginBottom: "4px" }}><strong>Teatro:</strong> {s.teatro}</p>}
                  {Array.isArray(s.equipeCriativa) && s.equipeCriativa.length > 0 && (
                    <p style={{ fontSize: "14px", color: "#444", marginBottom: "4px" }}>
                      <strong>Equipe criativa:</strong> {s.equipeCriativa.map(e => `${e.funcao}: ${Array.isArray(e.nomes) ? e.nomes.join(", ") : e.nomes}`).join(" · ")}
                    </p>
                  )}
                  {Array.isArray(s.musicos) && s.musicos.length > 0 && (
                    <p style={{ fontSize: "14px", color: "#444", marginBottom: "4px" }}>
                      <strong>Músicos:</strong> {s.musicos.map(m => `${m.local}: ${Array.isArray(m.nomes) ? m.nomes.join(", ") : m.nomes}`).join(" · ")}
                    </p>
                  )}
                  {resumoMusicas(s.musicas) && (
                    <p style={{ fontSize: "14px", color: "#444", marginBottom: "4px" }}>
                      <strong>Músicas:</strong> {resumoMusicas(s.musicas)} <span style={{ color: "#aaa" }}>(abra em Editar para conferir)</span>
                    </p>
                  )}
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", marginTop: "12px", marginBottom: "16px" }}>
                    <p style={{ fontSize: "13px", color: "#888", margin: 0 }}>Sugerido por: {s.nome}</p>
                    {s.userId && s.userId !== usuario.uid && (
                      <button onClick={() => mandarMensagemParaSugestor(s.userId)}
                        style={{ background: "transparent", color: "#555", border: "1px solid #e8e8e4", borderRadius: "20px", padding: "5px 14px", fontFamily: "var(--fonte-corpo)", fontSize: "12px", fontWeight: "600", cursor: "pointer" }}>
                        💬 Mandar mensagem
                      </button>
                    )}
                  </div>
                  <div style={{ marginBottom: "16px" }}>
                    <label style={{ display: "block", fontSize: "13px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "6px" }}>
                      Capa (opcional)
                    </label>
                    <div style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: "8px" }}>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", background: enviandoCapaSugestao === s.id ? "#ccc" : "#1a1a1a", color: "#F5C518", borderRadius: "8px", padding: "10px 18px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", fontWeight: "600", cursor: enviandoCapaSugestao === s.id ? "wait" : "pointer" }}>
                        {enviandoCapaSugestao === s.id ? "Enviando..." : "📤 Enviar imagem"}
                        <input type="file" accept="image/*" disabled={enviandoCapaSugestao === s.id}
                          onChange={e => { fazerUploadCapaSugestao(e.target.files[0], s.id); e.target.value = "" }}
                          style={{ display: "none" }} />
                      </label>
                      <span style={{ fontSize: "13px", color: "#aaa" }}>ou cole uma URL abaixo</span>
                    </div>
                    <input type="text" placeholder="https://..." value={capas[s.id] || ""}
                      onChange={e => setCapas(prev => ({ ...prev, [s.id]: e.target.value }))}
                      style={{ width: "100%", padding: "10px 14px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", outline: "none", marginBottom: "8px" }} />
                    {capas[s.id] && (
                      <img src={capas[s.id]} alt="Preview" style={{ width: "80px", height: "110px", objectFit: "cover", borderRadius: "6px", border: "1px solid #e8e8e4" }} />
                    )}
                  </div>
                  <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
                    <button className="btn-comentar" onClick={() => aprovar(s)}>Aprovar e publicar</button>
                    <button onClick={() => abrirEdicaoSugestao(s)}
                      style={{ background: "transparent", color: "#888", border: "1px solid #ccc", borderRadius: "6px", padding: "10px 20px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", cursor: "pointer" }}>
                      ✏️ Editar
                    </button>
                    <button className="btn-sair" onClick={() => rejeitar(s.id)}>Rejeitar</button>
                  </div>
                </>
              )}
            </div>
          ))
        )
      ) : aba === "adicionar" ? (
        <>
          {rascunhosAdmin.length > 0 && (
            <div style={{ background: "#fffbe6", border: "1px solid #F5C518", borderRadius: "12px", padding: "20px", marginBottom: "16px" }}>
              <h2 style={{ fontFamily: "var(--fonte-titulo)", fontSize: "16px", marginBottom: "12px" }}>Rascunhos salvos</h2>
              {rascunhosAdmin.map(r => (
                <div key={r.id} style={{ display: "flex", alignItems: "center", gap: "12px", padding: "10px 0", borderTop: "1px solid #f0e6b8" }}>
                  <p style={{ flex: 1, fontSize: "14px", fontWeight: "600", margin: 0 }}>{r.titulo || "(sem título)"}</p>
                  <button className="btn-comentar" onClick={() => continuarRascunho(r)}>✏️ Continuar editando</button>
                  <button onClick={() => deletarRascunho(r.id, r.titulo)}
                    style={{ background: "transparent", color: "#cc0000", border: "1px solid #cc0000", borderRadius: "6px", padding: "7px 14px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", cursor: "pointer" }}>
                    Deletar
                  </button>
                </div>
              ))}
            </div>
          )}
        <div style={{ background: "#fff", border: "1px solid #e8e8e4", borderRadius: "12px", padding: "20px", marginBottom: "16px" }}>
          <h2 style={{ fontFamily: "var(--fonte-titulo)", fontSize: "20px", marginBottom: "8px" }}>Adicionar musical</h2>
          <p style={{ fontSize: "14px", color: "#666", marginBottom: "20px", lineHeight: "1.5" }}>
            Preencha os campos abaixo e clique em <strong>Publicar musical</strong> para adicionar direto na database, sem passar pelo formulário de sugestão.
          </p>

          {campoNovo("Título", "titulo")}
          {campoNovo("Título original", "tituloOriginal")}

          <div style={{ marginBottom: "12px" }}>
            <label style={{ display: "block", fontSize: "12px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "4px" }}>Tipo de obra</label>
            <select value={formNovo.tipoObra || "Musical"} onChange={e => setFormNovo(prev => ({ ...prev, tipoObra: e.target.value }))}
              style={{ padding: "8px 12px", border: "1px solid #e8e8e4", borderRadius: "6px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", background: "#fff" }}>
              {TIPOS_OBRA.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>

          {campoNovo("Sinopse", "sinopse", true)}
          {editorEquipe}
          {campoNovo("Elenco de estreia", "elenco", true)}
          {campoNovo("Elenco adicional", "elencoAdicional", true)}
          <CampoPersonagens form={formNovo} setForm={setFormNovo} />
          {editorMusicos}
          {campoNovo("Ano", "ano")}
          <CampoDuracao form={formNovo} setForm={setFormNovo} />
          {renderEditorTeatros(teatrosNovo, setTeatrosNovo, moverTeatroNovo)}
          <EditorTemporadas temporadas={temporadasNovo} setTemporadas={setTemporadasNovo} />
          {renderEditorMusicas(formNovo.musicas, valor => setFormNovo(prev => ({ ...prev, musicas: valor })))}

          {campoNovo("Galeria de fotos (uma URL por linha — opcional: url | crédito)", "galeria", true)}
          {campoNovo("Vídeos do YouTube (um link por linha — opcional: link | título)", "videos", true)}
          {campoNovo("Link do programa digital (opcional)", "programaDigital")}
          {campoNovo("Links do álbum gravado (um por linha — só gravação da montagem brasileira)", "linkAlbum", true)}
          {renderEditorPremios(premiosNovo, setPremiosNovo)}

          <div style={{ marginTop: "8px", marginBottom: "16px" }}>
            <label style={{ display: "block", fontSize: "12px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "6px" }}>
              Capa (opcional)
            </label>
            <div style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: "8px" }}>
              <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", background: enviandoCapaNovo ? "#ccc" : "#1a1a1a", color: "#F5C518", borderRadius: "8px", padding: "10px 18px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", fontWeight: "600", cursor: enviandoCapaNovo ? "wait" : "pointer" }}>
                {enviandoCapaNovo ? "Enviando..." : "📤 Enviar imagem"}
                <input
                  type="file"
                  accept="image/*"
                  disabled={enviandoCapaNovo}
                  onChange={e => { fazerUploadCapaNovo(e.target.files[0]); e.target.value = "" }}
                  style={{ display: "none" }}
                />
              </label>
              <span style={{ fontSize: "13px", color: "#aaa" }}>ou cole uma URL abaixo</span>
            </div>
            <input type="text" placeholder="https://..." value={capaNovo} onChange={e => setCapaNovo(e.target.value)}
              style={{ width: "100%", padding: "8px 12px", border: "1px solid #e8e8e4", borderRadius: "6px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", marginBottom: "8px" }} />
            {capaNovo && (
              <img src={capaNovo} alt="Preview" style={{ width: "80px", height: "110px", objectFit: "cover", borderRadius: "6px", border: "1px solid #e8e8e4" }} />
            )}
          </div>

          {renderEditorFontes(fontesNovo, setFontesNovo)}
          {renderEditorCuriosidades(curiosidadesNovo, setCuriosidadesNovo, moverCuriosidadeNovo)}

          {rascunhoId && (
            <div style={{ background: "#fffbe6", border: "1px solid #F5C518", borderRadius: "8px", padding: "10px 14px", marginBottom: "16px", fontSize: "13px", color: "#666" }}>
              📝 Editando um rascunho salvo. Publicar ou salvar vai atualizar este mesmo item.
            </div>
          )}

          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
            <button className="btn-comentar" onClick={() => salvarNovo("publicado")}>✅ Publicar musical</button>
            <button className="btn-sair" onClick={() => salvarNovo("rascunho")}>💾 Salvar rascunho</button>
            <button className="btn-sair" onClick={() => { setFormNovo({ programaDigital: "" }); setCapaNovo(""); setTeatrosNovo([]); setEquipeNovo(equipeInicial()); setMusicosNovo([]); setFontesNovo([]); setPremiosNovo([]); setCuriosidadesNovo([]); setTemporadasNovo([]); setRascunhoId(null) }}>Limpar</button>
          </div>
        </div>
        </>
      ) : aba === "relatos" ? (
        relatos.length === 0 ? (
          <p style={{ color: "#888" }}>Nenhum relato de erro.</p>
        ) : (
          relatos.map(r => (
            <div key={r.id} style={{ background: "#fff", border: "1px solid #e8e8e4", borderRadius: "12px", padding: "20px", marginBottom: "16px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                <span style={{ fontSize: "11px", fontWeight: "600", textTransform: "uppercase", letterSpacing: "1px", background: "#fffbe6", color: "#888", borderRadius: "4px", padding: "2px 8px" }}>
                  Relato de erro
                </span>
                <p style={{ fontSize: "13px", fontWeight: "500", color: "#F5C518" }}>{r.musicalTitulo}</p>
              </div>
              <p style={{ fontSize: "15px", color: "#333", marginBottom: "12px", lineHeight: "1.6" }}>{r.texto}</p>
              {r.correcao && (
                <p style={{ fontSize: "15px", color: "#333", marginBottom: "12px", lineHeight: "1.6" }}>
                  <strong>Informação correta:</strong> {r.correcao}
                </p>
              )}
              {r.fonte && (
                <p style={{ fontSize: "13px", color: "#888", marginBottom: "12px", lineHeight: "1.5" }}>
                  <strong>Fonte:</strong> {r.fonte}
                </p>
              )}
              <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", marginBottom: "16px" }}>
                <p style={{ fontSize: "13px", color: "#888", margin: 0 }}>Reportado por: {r.nome}</p>
                {r.userId && r.userId !== usuario.uid && (
                  <button onClick={() => mandarMensagemParaSugestor(r.userId)}
                    style={{ background: "transparent", color: "#555", border: "1px solid #e8e8e4", borderRadius: "20px", padding: "5px 14px", fontFamily: "var(--fonte-corpo)", fontSize: "12px", fontWeight: "600", cursor: "pointer" }}>
                    💬 Mandar mensagem
                  </button>
                )}
              </div>
              <div style={{ display: "flex", gap: "12px" }}>
                <Link className="btn-comentar" to={`/musical/${r.musicalId}`} style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>Ver musical</Link>
                <button className="btn-sair" onClick={() => resolverRelato(r.id)}>Marcar como resolvido</button>
              </div>
            </div>
          ))
        )
      ) : aba === "mensagens" ? (
        mensagens.length === 0 ? (
          <p style={{ color: "#888" }}>Nenhuma mensagem ainda.</p>
        ) : (
          mensagens.map(m => (
            <div key={m.id} style={{ background: m.lida ? "#fff" : "#fffbe6", border: m.lida ? "1px solid #e8e8e4" : "1px solid #F5C518", borderRadius: "12px", padding: "20px", marginBottom: "16px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px", flexWrap: "wrap" }}>
                {!m.lida && (
                  <span style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", letterSpacing: "1px", background: "#F5C518", color: "#1a1a1a", borderRadius: "4px", padding: "2px 8px" }}>Nova</span>
                )}
                <p style={{ fontSize: "15px", fontWeight: "700", margin: 0 }}>{m.nome}</p>
                {m.email && (
                  <a href={`mailto:${m.email}`} style={{ fontSize: "13px", color: "#888", textDecoration: "none" }}>{m.email}</a>
                )}
                <p style={{ fontSize: "12px", color: "#bbb", margin: 0, marginLeft: "auto" }}>
                  {m.data?.toDate ? m.data.toDate().toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—"}
                </p>
              </div>
              <p style={{ fontSize: "15px", color: "#333", lineHeight: "1.6", marginBottom: "16px", whiteSpace: "pre-wrap" }}>{m.mensagem}</p>
              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                {!m.lida && (
                  <button className="btn-comentar" onClick={() => marcarMensagemLida(m.id)}>✓ Marcar como lida</button>
                )}
                {m.email && (
                  <a href={`mailto:${m.email}`} style={{ display: "inline-block", padding: "10px 20px", border: "1px solid #e8e8e4", borderRadius: "6px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", color: "#1a1a1a", textDecoration: "none", background: "#fff" }}>
                    Responder por e-mail
                  </a>
                )}
                <button onClick={() => deletarMensagem(m.id)}
                  style={{ background: "transparent", color: "#cc0000", border: "1px solid #cc0000", borderRadius: "6px", padding: "10px 20px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", cursor: "pointer" }}>
                  Deletar
                </button>
              </div>
            </div>
          ))
        )
      ) : aba === "arquivados" ? (
        <>
          <p style={{ fontSize: "13px", color: "#888", marginBottom: "20px", lineHeight: "1.5" }}>
            Musicais arquivados não aparecem na Home, na busca nem no ranking, e a página deles fica bloqueada para quem não é admin. O documento continua intacto — desarquivar devolve tudo ao normal.
          </p>
          {arquivados.length === 0 ? (
            <p style={{ color: "#888" }}>Nenhum musical arquivado.</p>
          ) : (
            arquivados.map(m => (
              <div key={m.id} style={{ background: "#fff", border: "1px solid #e8e8e4", borderRadius: "12px", padding: "16px", marginBottom: "12px", display: "flex", alignItems: "center", gap: "16px" }}>
                {m.capa ? (
                  <img src={m.capa} alt={m.titulo} style={{ width: "48px", height: "64px", objectFit: "cover", borderRadius: "4px", flexShrink: 0 }} />
                ) : (
                  <div style={{ width: "48px", height: "64px", background: "#1a1a1a", borderRadius: "4px", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <span style={{ color: "#F5C518", fontSize: "8px", textAlign: "center", padding: "4px" }}>{m.titulo}</span>
                  </div>
                )}
                <div style={{ flex: 1 }}>
                  <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "16px", fontWeight: "700", marginBottom: "4px" }}>
                    {m.titulo}
                    <span style={{ fontSize: "11px", fontWeight: "600", color: "#cc7a00", background: "#fff3e0", borderRadius: "4px", padding: "2px 6px", marginLeft: "8px" }}>arquivado</span>
                  </p>
                  <p style={{ fontSize: "13px", color: "#888" }}>{m.direcao || "—"} · {m.ano || "—"}</p>
                </div>
                <div style={{ display: "flex", gap: "8px", flexShrink: 0 }}>
                  <button className="btn-comentar" onClick={() => navigate(`/musical/${m.id}`)}>Ver</button>
                  <button onClick={() => arquivarMusical(m.id, m.titulo, true)}
                    style={{ background: "transparent", color: "#b8960a", border: "1px solid #b8960a", borderRadius: "6px", padding: "7px 14px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", cursor: "pointer" }}>
                    Desarquivar
                  </button>
                  <button onClick={() => deletarMusical(m.id, m.titulo)}
                    style={{ background: "transparent", color: "#cc0000", border: "1px solid #cc0000", borderRadius: "6px", padding: "7px 14px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", cursor: "pointer" }}>
                    Deletar
                  </button>
                </div>
              </div>
            ))
          )}
        </>
      ) : aba === "emalta" ? (
        <>
          <div style={{ display: "flex", gap: "8px", marginBottom: "16px" }}>
            <button onClick={() => setJanela("7")} className={janela === "7" ? "btn-comentar" : "btn-sair"}>Últimos 7 dias</button>
            <button onClick={() => setJanela("30")} className={janela === "30" ? "btn-comentar" : "btn-sair"}>Últimos 30 dias</button>
          </div>
          <p style={{ fontSize: "13px", color: "#888", marginBottom: "20px" }}>
            Musicais que mais receberam avaliações no período. Visível só para admins.
          </p>
          {rankingEmAlta.length === 0 ? (
            <p style={{ color: "#888" }}>Nenhuma avaliação registrada nesse período ainda.</p>
          ) : (
            rankingEmAlta.map((m, i) => (
              <div key={m.musicalId} style={{ background: "#fff", border: "1px solid #e8e8e4", borderRadius: "12px", padding: "16px", marginBottom: "12px", display: "flex", alignItems: "center", gap: "16px" }}>
                <span style={{ fontFamily: "var(--fonte-titulo)", fontSize: "22px", fontWeight: "700", color: "#b8960a", width: "28px", textAlign: "center", flexShrink: 0 }}>{i + 1}</span>
                {m.capa ? (
                  <img src={m.capa} alt={m.titulo} style={{ width: "48px", height: "64px", objectFit: "cover", borderRadius: "4px", flexShrink: 0 }} />
                ) : (
                  <div style={{ width: "48px", height: "64px", background: "#1a1a1a", borderRadius: "4px", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <span style={{ color: "#F5C518", fontSize: "8px", textAlign: "center", padding: "4px" }}>{m.titulo}</span>
                  </div>
                )}
                <div style={{ flex: 1 }}>
                  <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "16px", fontWeight: "700", marginBottom: "4px" }}>{m.titulo}</p>
                  <p style={{ fontSize: "13px", color: "#888" }}>
                    {m.count} {m.count === 1 ? "avaliação" : "avaliações"} · média {(m.soma / m.count).toFixed(1)} ★
                  </p>
                </div>
                <button className="btn-comentar" onClick={() => navigate(`/musical/${m.musicalId}`)} style={{ flexShrink: 0 }}>Ver</button>
              </div>
            ))
          )}
        </>
      ) : aba === "visitas" ? (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "16px", flexWrap: "wrap" }}>
            <p style={{ fontSize: "13px", color: "#888", margin: 0, flex: 1, minWidth: "220px", lineHeight: "1.5" }}>
              Quantas vezes a página de cada musical foi aberta (cada F5 conta). Visitas de admins não entram. Visível só para admins.
            </p>
            <button className="btn-sair" onClick={recarregarVisitas}>Atualizar</button>
          </div>
          {visitas.length === 0 ? (
            <p style={{ color: "#888" }}>Nenhuma visita registrada ainda.</p>
          ) : (
            <>
              <p style={{ fontSize: "14px", fontWeight: "600", marginBottom: "16px" }}>
                {visitas.reduce((s, v) => s + v.total, 0).toLocaleString("pt-BR")} visitas em {visitas.length} {visitas.length === 1 ? "musical" : "musicais"}
              </p>
              {visitas.map((m, i) => (
                <div key={m.musicalId} style={{ background: "#fff", border: "1px solid #e8e8e4", borderRadius: "12px", padding: "16px", marginBottom: "12px", display: "flex", alignItems: "center", gap: "16px" }}>
                  <span style={{ fontFamily: "var(--fonte-titulo)", fontSize: "22px", fontWeight: "700", color: "#b8960a", width: "36px", textAlign: "center", flexShrink: 0 }}>{i + 1}</span>
                  {m.capa ? (
                    <img src={m.capa} alt={m.titulo} style={{ width: "48px", height: "64px", objectFit: "cover", borderRadius: "4px", flexShrink: 0 }} />
                  ) : (
                    <div style={{ width: "48px", height: "64px", background: "#1a1a1a", borderRadius: "4px", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      <span style={{ color: "#F5C518", fontSize: "8px", textAlign: "center", padding: "4px" }}>{m.titulo}</span>
                    </div>
                  )}
                  <div style={{ flex: 1 }}>
                    <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "16px", fontWeight: "700", marginBottom: "4px" }}>{m.titulo}</p>
                    <p style={{ fontSize: "13px", color: "#888" }}>
                      {m.total.toLocaleString("pt-BR")} {m.total === 1 ? "visita" : "visitas"}
                    </p>
                  </div>
                  <button className="btn-comentar" onClick={() => navigate(`/musical/${m.musicalId}`)} style={{ flexShrink: 0 }}>Ver</button>
                </div>
              ))}
            </>
          )}
        </>
      ) : aba === "entidades" ? (
        <>
          <div style={{ background: "#fff", border: "1px solid #e8e8e4", borderRadius: "12px", padding: mostrarFormEntidade ? "20px" : "12px 20px", marginBottom: "24px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}>
              <h2 style={{ fontFamily: "var(--fonte-titulo)", fontSize: mostrarFormEntidade ? "20px" : "17px", margin: 0 }}>
                {mostrarFormEntidade ? (editandoEntidadeId ? "Editar entidade" : "Nova entidade") : "Cadastro de entidades"}
              </h2>
              <button className={mostrarFormEntidade ? "btn-sair" : "btn-comentar"}
                onClick={() => { if (mostrarFormEntidade) { limparFormEntidade() } else { setMostrarFormEntidade(true) } }}>
                {mostrarFormEntidade ? "Fechar" : "➕ Nova entidade"}
              </button>
            </div>
            {mostrarFormEntidade && (
            <>
            <p style={{ fontSize: "14px", color: "#666", marginBottom: "20px", lineHeight: "1.5" }}>
              Perfil que aparece no topo da página <strong>/pessoa/nome</strong>. O <strong>nome</strong> precisa bater com a grafia usada nos créditos dos musicais.
            </p>

            <div style={{ marginBottom: "12px" }}>
              <label style={{ display: "block", fontSize: "12px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "4px" }}>Tipo</label>
              <select value={formEntidade.tipo || "artista"} onChange={ev => setFormEntidade(prev => ({ ...prev, tipo: ev.target.value }))}
                style={{ padding: "8px 12px", border: "1px solid #e8e8e4", borderRadius: "6px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", background: "#fff" }}>
                <option value="artista">Artista</option>
                <option value="produtora">Produtora</option>
                <option value="assessoria">Assessoria de imprensa</option>
              </select>
            </div>

            {campoEntidade("Nome (igual aos créditos)", "nome")}
            {campoEntidade("Profissão (frase curta, aparece na página Destaques)", "profissao", false, "ex: Ator, cantor e dublador")}
            {campoEntidade("Bio", "bio", true)}

            <div style={{ marginBottom: "12px" }}>
              <label style={{ display: "block", fontSize: "12px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "4px" }}>Tipo de imagem</label>
              <select value={formEntidade.tipoImagem || "foto"} onChange={ev => setFormEntidade(prev => ({ ...prev, tipoImagem: ev.target.value }))}
                style={{ padding: "8px 12px", border: "1px solid #e8e8e4", borderRadius: "6px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", background: "#fff" }}>
                <option value="foto">Foto (recorta em quadrado)</option>
                <option value="logo">Logo (exibe inteira)</option>
              </select>
            </div>

            <div style={{ marginBottom: "16px" }}>
              <label style={{ display: "block", fontSize: "12px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "6px" }}>Imagem</label>
              <div style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: "8px" }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", background: enviandoImagemEntidade ? "#ccc" : "#1a1a1a", color: "#F5C518", borderRadius: "8px", padding: "10px 18px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", fontWeight: "600", cursor: enviandoImagemEntidade ? "wait" : "pointer" }}>
                  {enviandoImagemEntidade ? "Enviando..." : "📤 Enviar imagem"}
                  <input type="file" accept="image/*" disabled={enviandoImagemEntidade}
                    onChange={ev => { fazerUploadImagemEntidade(ev.target.files[0]); ev.target.value = "" }}
                    style={{ display: "none" }} />
                </label>
                <span style={{ fontSize: "13px", color: "#aaa" }}>ou cole uma URL abaixo</span>
              </div>
              <input type="text" placeholder="https://..." value={formEntidade.imagem || ""} onChange={ev => setFormEntidade(prev => ({ ...prev, imagem: ev.target.value }))}
                style={{ width: "100%", padding: "8px 12px", border: "1px solid #e8e8e4", borderRadius: "6px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", marginBottom: "8px" }} />
              {formEntidade.imagem && (
                formEntidade.tipoImagem === "logo" ? (
                  <img src={formEntidade.imagem} alt="Preview" style={{ maxWidth: "160px", maxHeight: "90px", objectFit: "contain", border: "1px solid #e8e8e4", borderRadius: "6px", padding: "4px", background: "#fafafa" }} />
                ) : (
                  <img src={formEntidade.imagem} alt="Preview" style={{ width: "90px", height: "90px", objectFit: "cover", borderRadius: "8px", border: "1px solid #e8e8e4" }} />
                )
              )}
            </div>

            {campoEntidade("Instagram (@ ou usuário)", "instagram", false, "ex: estamosaqui")}
            {campoEntidade("Facebook (usuário ou URL)", "facebook", false, "ex: estamosaqui")}
            {campoEntidade("TikTok (@ ou usuário)", "tiktok", false, "ex: estamosaqui")}
            {campoEntidade("X (@ ou usuário)", "x", false, "ex: estamosaqui")}
            {campoEntidade("Site oficial", "site", false, "https://...")}
            {campoEntidade("E-mail", "email")}

            <div style={{ marginBottom: "16px" }}>
              <label style={{ display: "block", fontSize: "12px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "8px" }}>Links extras</label>
              {extrasEntidade.map((ex, i) => (
                <div key={i} style={{ display: "flex", gap: "8px", marginBottom: "8px", alignItems: "center" }}>
                  <input type="text" placeholder="Rótulo (ex: TikTok)" value={ex.label || ""}
                    onChange={ev => { const novo = [...extrasEntidade]; novo[i] = { ...novo[i], label: ev.target.value }; setExtrasEntidade(novo) }}
                    style={{ width: "160px", padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", flexShrink: 0 }} />
                  <input type="text" placeholder="https://..." value={ex.url || ""}
                    onChange={ev => { const novo = [...extrasEntidade]; novo[i] = { ...novo[i], url: ev.target.value }; setExtrasEntidade(novo) }}
                    style={{ flex: 1, padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none" }} />
                  <button onClick={() => setExtrasEntidade(extrasEntidade.filter((_, idx) => idx !== i))}
                    style={{ background: "none", border: "none", color: "#cc0000", cursor: "pointer", fontSize: "16px", padding: "10px 4px" }} title="Remover">✕</button>
                </div>
              ))}
              <button onClick={() => setExtrasEntidade([...extrasEntidade, { label: "", url: "" }])}
                style={{ background: "none", border: "1px dashed #ccc", borderRadius: "6px", padding: "8px 16px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", color: "#888", cursor: "pointer" }}>
                + Adicionar link
              </button>
            </div>

            {campoEntidade("Formação (opcional)", "formacao")}
            {campoEntidade("Contato para contratação (opcional)", "contato")}

            <div style={{ marginBottom: "16px" }}>
              <label style={{ display: "block", fontSize: "12px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "8px" }}>
                Vídeos do YouTube (opcional)
              </label>
              {videosTrabalho.map((link, i) => (
                <div key={i} style={{ display: "flex", gap: "8px", marginBottom: "8px", alignItems: "center" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                    <button onClick={() => { if (i === 0) return; const novo = [...videosTrabalho]; [novo[i - 1], novo[i]] = [novo[i], novo[i - 1]]; setVideosTrabalho(novo) }} disabled={i === 0}
                      style={{ background: "none", border: "1px solid #e8e8e4", borderRadius: "4px", padding: "2px 6px", cursor: i === 0 ? "default" : "pointer", color: i === 0 ? "#ddd" : "#888", fontSize: "12px" }} title="Mover para cima">▲</button>
                    <button onClick={() => { if (i === videosTrabalho.length - 1) return; const novo = [...videosTrabalho]; [novo[i + 1], novo[i]] = [novo[i], novo[i + 1]]; setVideosTrabalho(novo) }} disabled={i === videosTrabalho.length - 1}
                      style={{ background: "none", border: "1px solid #e8e8e4", borderRadius: "4px", padding: "2px 6px", cursor: i === videosTrabalho.length - 1 ? "default" : "pointer", color: i === videosTrabalho.length - 1 ? "#ddd" : "#888", fontSize: "12px" }} title="Mover para baixo">▼</button>
                  </div>
                  <input type="text" placeholder="cole o link completo do YouTube" value={link}
                    onChange={ev => { const novo = [...videosTrabalho]; novo[i] = ev.target.value; setVideosTrabalho(novo) }}
                    style={{ flex: 1, padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none" }} />
                  <button onClick={() => setVideosTrabalho(videosTrabalho.filter((_, idx) => idx !== i))}
                    style={{ background: "none", border: "none", color: "#cc0000", cursor: "pointer", fontSize: "16px", padding: "10px 4px" }} title="Remover">✕</button>
                </div>
              ))}
              <button onClick={() => setVideosTrabalho([...videosTrabalho, ""])}
                style={{ background: "none", border: "1px dashed #ccc", borderRadius: "6px", padding: "8px 16px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", color: "#888", cursor: "pointer" }}>
                + Adicionar vídeo
              </button>
            </div>

            <div style={{ marginBottom: "16px" }}>
              <label style={{ display: "block", fontSize: "12px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "8px" }}>
                Fotos de trabalho (até 20, cole as URLs do R2). As três primeiras aparecem na página Destaques
              </label>
              {fotosTrabalho.map((url, i) => (
                <div key={i} style={{ display: "flex", gap: "8px", marginBottom: "8px", alignItems: "center" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                    <button onClick={() => { if (i === 0) return; const novo = [...fotosTrabalho]; [novo[i - 1], novo[i]] = [novo[i], novo[i - 1]]; setFotosTrabalho(novo) }} disabled={i === 0}
                      style={{ background: "none", border: "1px solid #e8e8e4", borderRadius: "4px", padding: "2px 6px", cursor: i === 0 ? "default" : "pointer", color: i === 0 ? "#ddd" : "#888", fontSize: "12px" }} title="Mover para cima">▲</button>
                    <button onClick={() => { if (i === fotosTrabalho.length - 1) return; const novo = [...fotosTrabalho]; [novo[i + 1], novo[i]] = [novo[i], novo[i + 1]]; setFotosTrabalho(novo) }} disabled={i === fotosTrabalho.length - 1}
                      style={{ background: "none", border: "1px solid #e8e8e4", borderRadius: "4px", padding: "2px 6px", cursor: i === fotosTrabalho.length - 1 ? "default" : "pointer", color: i === fotosTrabalho.length - 1 ? "#ddd" : "#888", fontSize: "12px" }} title="Mover para baixo">▼</button>
                  </div>
                  {url && url.trim() && (
                    <img src={url} alt={"Foto " + (i + 1)} style={{ width: "44px", height: "44px", objectFit: "cover", borderRadius: "6px", border: "1px solid #e8e8e4", flexShrink: 0 }} />
                  )}
                  <input type="text" placeholder="https://pub-...r2.dev/..." value={url}
                    onChange={ev => { const novo = [...fotosTrabalho]; novo[i] = ev.target.value; setFotosTrabalho(novo) }}
                    style={{ flex: 1, padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none" }} />
                  <button onClick={() => setFotosTrabalho(fotosTrabalho.filter((_, idx) => idx !== i))}
                    style={{ background: "none", border: "none", color: "#cc0000", cursor: "pointer", fontSize: "16px", padding: "10px 4px" }} title="Remover">✕</button>
                </div>
              ))}
              {fotosTrabalho.length < 20 && (
                <button onClick={() => setFotosTrabalho([...fotosTrabalho, ""])}
                  style={{ background: "none", border: "1px dashed #ccc", borderRadius: "6px", padding: "8px 16px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", color: "#888", cursor: "pointer" }}>
                  + Adicionar foto
                </button>
              )}
            </div>

            {campoEntidade("Destaques (separados por vírgula, opcional)", "destaques", true, "ex: Wicked, O Fantasma da Ópera")}

            <div style={{ marginBottom: "20px", display: "flex", alignItems: "center", gap: "8px" }}>
              <input type="checkbox" id="publicadoEntidade" checked={formEntidade.publicado === true}
                onChange={ev => setFormEntidade(prev => ({ ...prev, publicado: ev.target.checked }))}
                style={{ width: "18px", height: "18px", cursor: "pointer" }} />
              <label htmlFor="publicadoEntidade" style={{ fontSize: "14px", color: "#333", cursor: "pointer" }}>
                Publicado (visível na página). Desmarque para deixar como rascunho.
              </label>
            </div>

            <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
              <button className="btn-comentar" onClick={salvarEntidade}>
                {editandoEntidadeId ? "Salvar alterações" : "Criar entidade"}
              </button>
              <button className="btn-sair" onClick={limparFormEntidade}>
                {editandoEntidadeId ? "Cancelar edição" : "Limpar"}
              </button>
            </div>
            </>
            )}
          </div>

          <h2 style={{ fontFamily: "var(--fonte-titulo)", fontSize: "18px", marginBottom: "12px" }}>Entidades cadastradas</h2>
          {entidades.length > 0 && (
            <input type="text" value={buscaEntidade} onChange={ev => setBuscaEntidade(ev.target.value)}
              placeholder="Buscar entidade pelo nome..."
              style={{ width: "100%", boxSizing: "border-box", padding: "10px 14px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", marginBottom: "16px" }} />
          )}
          {entidades.length === 0 ? (
            <p style={{ color: "#888" }}>Nenhuma entidade cadastrada ainda.</p>
          ) : entidades.filter(e => (e.nome || "").toLowerCase().includes(buscaEntidade.trim().toLowerCase())).length === 0 ? (
            <p style={{ color: "#888" }}>Nenhuma entidade encontrada para "{buscaEntidade}".</p>
          ) : (
            entidades.filter(e => (e.nome || "").toLowerCase().includes(buscaEntidade.trim().toLowerCase())).map(e => (
              <div key={e.id} style={{ background: "#fff", border: "1px solid #e8e8e4", borderRadius: "12px", padding: "16px", marginBottom: "12px", display: "flex", alignItems: "center", gap: "16px" }}>
                {e.imagem ? (
                  <img src={e.imagem} alt={e.nome} style={{ width: "56px", height: "56px", objectFit: e.tipoImagem === "logo" ? "contain" : "cover", borderRadius: "8px", flexShrink: 0, background: "#fafafa", border: "1px solid #f0f0f0" }} />
                ) : (
                  <div style={{ width: "56px", height: "56px", background: "#f0f0f0", borderRadius: "8px", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "#bbb", fontSize: "20px" }}>🎭</div>
                )}
                <div style={{ flex: 1 }}>
                  <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "16px", fontWeight: "700", marginBottom: "2px" }}>
                    {e.nome} {!e.publicado && <span style={{ fontSize: "11px", fontWeight: "600", color: "#cc7a00", background: "#fff3e0", borderRadius: "4px", padding: "2px 6px", marginLeft: "6px" }}>rascunho</span>}
                  </p>
                  <p style={{ fontSize: "13px", color: "#888", textTransform: "capitalize" }}>{e.tipo}</p>
                </div>
                <div style={{ display: "flex", gap: "8px", flexShrink: 0, flexWrap: "wrap" }}>
                  <button className="btn-comentar" onClick={() => navigate(`/pessoa/${encodeURIComponent(e.nome)}`)}>Ver</button>
                  <button onClick={() => editarEntidade(e)}
                    style={{ background: "transparent", color: "#888", border: "1px solid #ccc", borderRadius: "6px", padding: "7px 14px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", cursor: "pointer" }}>✏️ Editar</button>
                  <button onClick={() => deletarEntidade(e.id, e.nome)}
                    style={{ background: "transparent", color: "#cc0000", border: "1px solid #cc0000", borderRadius: "6px", padding: "7px 14px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", cursor: "pointer" }}>Deletar</button>
                </div>
              </div>
            ))
          )}
        </>
      ) : aba === "produtor" && ehDonoDoJogo(usuario) ? (
        <AdminProdutor />
      ) : aba === "teatros" ? (
        <PainelTeatros usuario={usuario} atualizarIndice={gerarIndiceHome} />
      ) : aba === "pendencias" ? (
        <PainelPendencias />
      ) : aba === "comunicado" ? (
        <div style={{ background: "#fff", border: "1px solid #e8e8e4", borderRadius: "12px", padding: "20px" }}>
          <h2 style={{ fontFamily: "var(--fonte-titulo)", fontSize: "20px", marginBottom: "16px" }}>Enviar comunicado</h2>
          <EnviarComunicado />
        </div>
      ) : (
        <>
          <div style={{ background: "#fffbe6", border: "1px solid #F5C518", borderRadius: "12px", padding: "16px 20px", marginBottom: "20px", display: "flex", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: "220px" }}>
              <p style={{ fontSize: "14px", fontWeight: "700", margin: "0 0 2px" }}>Índice da Home</p>
              <p style={{ fontSize: "13px", color: "#666", margin: 0, lineHeight: "1.4" }}>
                A Home lê este índice em vez de carregar todos os musicais. Ele se atualiza sozinho ao publicar, aprovar ou deletar. Use o botão se precisar forçar a atualização.
              </p>
              {indiceStatus && (
                <p style={{ fontSize: "13px", fontWeight: "600", color: "#1a1a1a", margin: "8px 0 0" }}>{indiceStatus}</p>
              )}
            </div>
            <button className="btn-comentar" onClick={atualizarIndiceManual}>🔄 Atualizar índice da Home</button>
            <button className="btn-comentar" onClick={atualizarIndiceComunidade} style={{ marginLeft: "8px" }}>👥 Atualizar índice da Comunidade</button>
            {comunidadeStatus && (
              <p style={{ fontSize: "13px", fontWeight: "600", color: "#1a1a1a", margin: "8px 0 0" }}>{comunidadeStatus}</p>
            )}
          </div>

          {musicais.filter(m => m.arquivado !== true).length === 0 ? (
            <p style={{ color: "#888" }}>Nenhum musical publicado.</p>
          ) : (
            musicais.filter(m => m.arquivado !== true).map(m => (
              <div key={m.id} style={{ background: "#fff", border: "1px solid #e8e8e4", borderRadius: "12px", padding: "16px", marginBottom: "12px", display: "flex", alignItems: "center", gap: "16px" }}>
                {m.capa ? (
                  <img src={m.capa} alt={m.titulo} style={{ width: "48px", height: "64px", objectFit: "cover", borderRadius: "4px", flexShrink: 0 }} />
                ) : (
                  <div style={{ width: "48px", height: "64px", background: "#1a1a1a", borderRadius: "4px", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <span style={{ color: "#F5C518", fontSize: "8px", textAlign: "center", padding: "4px" }}>{m.titulo}</span>
                  </div>
                )}
                <div style={{ flex: 1 }}>
                  <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "16px", fontWeight: "700", marginBottom: "4px" }}>
                    {m.titulo}
                    {m.arquivado && <span style={{ fontSize: "11px", fontWeight: "600", color: "#cc7a00", background: "#fff3e0", borderRadius: "4px", padding: "2px 6px", marginLeft: "8px" }}>arquivado</span>}
                  </p>
                  <p style={{ fontSize: "13px", color: "#888" }}>{m.direcao || "—"} · {m.ano || "—"}</p>
                </div>
                <div style={{ display: "flex", gap: "8px", flexShrink: 0 }}>
                  <button className="btn-comentar" onClick={() => navigate(`/musical/${m.id}`)}>Ver</button>
                  <button onClick={() => arquivarMusical(m.id, m.titulo, m.arquivado === true)}
                    style={{ background: "transparent", color: "#b8960a", border: "1px solid #b8960a", borderRadius: "6px", padding: "7px 14px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", cursor: "pointer" }}>
                    {m.arquivado ? "Desarquivar" : "Arquivar"}
                  </button>
                  <button onClick={() => deletarMusical(m.id, m.titulo)}
                    style={{ background: "transparent", color: "#cc0000", border: "1px solid #cc0000", borderRadius: "6px", padding: "7px 14px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", cursor: "pointer" }}>
                    Deletar
                  </button>
                </div>
              </div>
            ))
          )}
        </>
      )}
    </main>
  )
}

export default Admin
