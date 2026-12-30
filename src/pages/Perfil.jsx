import { useEffect, useState, useCallback, useRef } from "react"
import { collection, getDocs, query, doc, setDoc, deleteDoc, getDoc, addDoc, serverTimestamp, where, updateDoc, increment } from "firebase/firestore"
import { db, auth, provider } from "../firebase"
import { useParams, useNavigate } from "react-router-dom"
import { onAuthStateChanged, reauthenticateWithPopup } from "firebase/auth"
import { ehAdmin } from "../admins"
import CardMusical from "../components/CardMusical"
import { lerIndiceHome } from "../indiceHome"
import CropperFoto from "../components/CropperFoto"
import html2canvas from "html2canvas"
import logoCard from "../assets/mcdb-logo-card.png"
import AbaImpressoes from "../components/AbaImpressoes"
import Ingresso, { hojeSP, numerarSessoes, teatrosDoMusical } from "../components/Ingresso"

function SeloVerificado({ tamanho = 20 }) {
  return (
    <span title="Usuário verificado" style={{ display: "inline-flex", flex: "none" }}>
      <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="12" fill="#1D9BF0" />
        <path d="M7 13l3 3 7-7" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  )
}

// ── Visual do cabeçalho do perfil ──
const AZUL = "#1b2238"
const DOURADO = "#F5C518"

function Icone({ tamanho = 20, cor = "currentColor", espessura = 2, children }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke={cor} strokeWidth={espessura} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}
const IconeCamera = ({ tamanho = 20 }) => (
  <Icone tamanho={tamanho}><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" /><circle cx="12" cy="13" r="4" /></Icone>
)
const IconeLapis = ({ tamanho = 18 }) => (
  <Icone tamanho={tamanho}><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></Icone>
)
const IconeMensagem = ({ tamanho = 24 }) => (
  <Icone tamanho={tamanho} cor={DOURADO}><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4a8.6 8.6 0 0 1-3.8-.9L3 21l1.9-5A8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5z" /></Icone>
)
const IconeCompartilhar = ({ tamanho = 20 }) => (
  <Icone tamanho={tamanho}><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /><path d="M16 6l-4-4-4 4" /><path d="M12 2v13" /></Icone>
)
const IconeCadeado = ({ tamanho = 18 }) => (
  <Icone tamanho={tamanho}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></Icone>
)
const IconeGlobo = ({ tamanho = 22 }) => (
  <Icone tamanho={tamanho} cor="#b8890b"><circle cx="12" cy="12" r="10" /><path d="M2 12h20" /><path d="M12 2a15 15 0 0 1 0 20a15 15 0 0 1 0-20z" /></Icone>
)
const IconeInstagram = () => (
  <Icone tamanho={24}><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" /></Icone>
)
const IconeTiktok = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M16.6 3c.4 2.2 1.8 3.7 4 3.9v3.2c-1.5 0-2.9-.4-4-1.2v6.3c0 3.3-2.6 5.8-5.8 5.8S5 18.5 5 15.3s2.6-5.8 5.8-5.8c.3 0 .6 0 .9.1v3.3c-.3-.1-.6-.2-.9-.2-1.4 0-2.6 1.2-2.6 2.6s1.2 2.6 2.6 2.6 2.6-1.2 2.6-2.6V3z" />
  </svg>
)
const IconeX = () => (
  <Icone tamanho={20} espessura={2.4}><path d="M4 4l16 16" /><path d="M20 4L4 20" /></Icone>
)

const estiloRedeCirculo = (fundo) => ({
  width: "48px", height: "48px", borderRadius: "50%", background: fundo, color: "#fff",
  display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "none", textDecoration: "none",
})

const estiloBotaoPrimario = {
  display: "inline-flex", alignItems: "center", gap: "10px", height: "52px", padding: "0 24px",
  borderRadius: "12px", border: "none", background: AZUL, color: "#fff",
  fontFamily: "var(--fonte-corpo)", fontSize: "18px", fontWeight: 700, cursor: "pointer",
}

const estiloBotaoSecundario = {
  display: "inline-flex", alignItems: "center", gap: "8px", height: "52px", padding: "0 20px",
  borderRadius: "12px", border: "1.5px solid #c9c3b6", background: "#fff", color: "#1a1a1a",
  fontFamily: "var(--fonte-corpo)", fontSize: "17px", fontWeight: 600, cursor: "pointer",
}

const estiloRotulo = { display: "block", fontSize: "15px", fontWeight: 600, color: "#333", marginBottom: "6px" }

const estiloCampo = {
  width: "100%", padding: "10px 12px", border: "1px solid #d9d4c8", borderRadius: "8px",
  fontFamily: "var(--fonte-corpo)", fontSize: "16px", outline: "none", boxSizing: "border-box", background: "#fff",
}

const estiloAba = (ativa) => ({
  flex: "none", display: "inline-flex", alignItems: "center", gap: "8px", height: "56px", padding: "0 16px",
  marginBottom: "-2px", background: "none", border: "none",
  borderBottom: `4px solid ${ativa ? DOURADO : "transparent"}`, cursor: "pointer",
  fontFamily: "var(--fonte-titulo)", fontSize: "19px", fontWeight: ativa ? 600 : 500,
  color: ativa ? AZUL : "#3d3d3d", whiteSpace: "nowrap",
})

const estiloPilula = (ativa) => ({
  fontFamily: "var(--fonte-corpo)", fontSize: "14px", fontWeight: 700, padding: "2px 9px",
  borderRadius: "999px", background: ativa ? DOURADO : "#e8e3d8", color: "#1a1a1a",
})

const estiloFiltro = (ativo, desativado) => ({
  height: "42px", padding: "0 18px", borderRadius: "999px", fontFamily: "var(--fonte-corpo)",
  fontSize: "16px", fontWeight: 600,
  border: ativo ? `1.5px solid ${DOURADO}` : "1.5px solid #d9d4c8",
  background: ativo ? DOURADO : "#fff",
  color: desativado ? "#bbb" : "#1a1a1a",
  cursor: desativado ? "not-allowed" : "pointer",
})

function Perfil() {
  const { userId } = useParams()
  const [cardPronto, setCardPronto] = useState(null)
  const [gerandoCard, setGerandoCard] = useState(false)
  const navigate = useNavigate()
  const [usuarioLogado, setUsuarioLogado] = useState(null)
  const [votos, setVotos] = useState([])
  const [impressoes, setImpressoes] = useState([])
  const [queroVer, setQueroVer] = useState([])
  const [jaVi, setJaVi] = useState([])
  const [musicais, setMusicais] = useState({})
  const [nomeUsuario, setNomeUsuario] = useState("")
  const [fotoUsuario, setFotoUsuario] = useState("")
  const [fotoCustom, setFotoCustom] = useState("")
  const [nomeCustom, setNomeCustom] = useState("")
  const [enviandoFoto, setEnviandoFoto] = useState(false)
  const [imagemParaCortar, setImagemParaCortar] = useState(null)
  const inputFotoRef = useRef(null)
  const [carregando, setCarregando] = useState(true)
  const [top3, setTop3] = useState([])
  const [avaliacoesPublicas, setAvaliacoesPublicas] = useState(true)
const [reacoesPublicas, setReacoesPublicas] = useState(true)
  const [editandoTop3, setEditandoTop3] = useState(false)
  const [top3Selecionado, setTop3Selecionado] = useState([])
  const [buscaTop3, setBuscaTop3] = useState("")
  const [verificado, setVerificado] = useState(false)
  const [banido, setBanido] = useState(false)
  const [processandoConta, setProcessandoConta] = useState(false)

  const [seguindo, setSeguindo] = useState([])
  const [seguidores, setSeguidores] = useState([])
  const [jaSigo, setJaSigo] = useState(false)
  const [carregandoSeguir, setCarregandoSeguir] = useState(false)

  const [mostrarSeguidores, setMostrarSeguidores] = useState(false)
  const [mostrarSeguindo, setMostrarSeguindo] = useState(false)

  const [sessoesPorMusical, setSessoesPorMusical] = useState({})
  const [sessoesExpandidas, setSessoesExpandidas] = useState({})
  const [tabAtiva, setTabAtiva] = useState("avaliacoes")
  const [authResolvido, setAuthResolvido] = useState(false)
  const [sessoesCarregadasDe, setSessoesCarregadasDe] = useState(null) // userId cujas sessões já chegaram
  const abaInicialDefinidaRef = useRef(null)

  // Filtro da aba "Já vi / Não vi"
  const [filtroVistos, setFiltroVistos] = useState("ja-vi") // "ja-vi" | "sem-avaliacao" | "nao-vi"

  // Redes sociais e bio
  const [redesSociais, setRedesSociais] = useState({ instagram: "", tiktok: "", x: "", site: "" })
  const [bio, setBio] = useState("")
  const [editandoRedes, setEditandoRedes] = useState(false)
  const [redesTemp, setRedesTemp] = useState({ instagram: "", tiktok: "", x: "", site: "" })
  const [bioTemp, setBioTemp] = useState("")
  const [nomeTemp, setNomeTemp] = useState("")
  const [nomeAlteradoEm, setNomeAlteradoEm] = useState(0)

  // Mensagem
  const [enviandoMensagem, setEnviandoMensagem] = useState(false)

  // Listas personalizadas DO DONO DO PERFIL (exibidas na aba "Listas")
  const [listas, setListas] = useState([]) // [{ id, nome, itens:[] }]
  const [editandoListaId, setEditandoListaId] = useState(null)
  const [editandoListaNome, setEditandoListaNome] = useState("")

  // ── Estado para a barra de cartaz (Já vi / Quero ver / + Listas) ──
  // Sempre referente a QUEM ESTÁ LOGADO, não ao dono do perfil.
  const [jaViSet, setJaViSet] = useState(new Set())
  const [queroVerSet, setQueroVerSet] = useState(new Set())
  const [minhasListas, setMinhasListas] = useState([])              // listas de quem está logado
  const [musicaisNasListas, setMusicaisNasListas] = useState({})    // {musicalId: Set(listaId)}
  const [dropdownCardAberto, setDropdownCardAberto] = useState(null)
  const [toast, setToast] = useState(null)
  const [reacoesUsuario, setReacoesUsuario] = useState({ gostei: [], naoGostei: [] })
  const [verMaisGostei, setVerMaisGostei] = useState(false)
  const [verMaisNaoGostei, setVerMaisNaoGostei] = useState(false)

  function mostrarToast(msg) {
    setToast(msg)
    setTimeout(() => setToast(null), 2500)
  }

  useEffect(() => {
    onAuthStateChanged(auth, (user) => { setUsuarioLogado(user); setAuthResolvido(true) })
  }, [])

  useEffect(() => {
    async function buscarDados() {
      try {
        const [indice, queroVerSnap, jaViSnap, top3Snap, seguindoSnap, seguidoresSnap, usuarioDoc] = await Promise.all([
          lerIndiceHome(),
          getDocs(collection(db, "usuarios", userId, "queroVer")),
          getDocs(collection(db, "usuarios", userId, "jaVi")),
          getDocs(collection(db, "usuarios", userId, "top3")),
          getDocs(collection(db, "usuarios", userId, "seguindo")),
          getDocs(collection(db, "usuarios", userId, "seguidores")),
          getDoc(doc(db, "usuarios", userId))
        ])

        const musicaisMap = {}
        const itensIndice = indice ? indice.itens : []
        itensIndice.forEach(item => {
          if (item && item.id) musicaisMap[item.id] = { ...item, id: item.id }
        })
        setMusicais(musicaisMap)




        const top3Lista = top3Snap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .sort((a, b) => a.ordem - b.ordem)

        setTop3(top3Lista)
        setQueroVer(queroVerSnap.docs.map(d => ({ id: d.id, ...d.data() })))
        setJaVi(jaViSnap.docs.map(d => ({ id: d.id, ...d.data() })))
        setSeguindo(seguindoSnap.docs.map(d => ({ id: d.id, ...d.data() })))
        setSeguidores(seguidoresSnap.docs.map(d => ({ id: d.id, ...d.data() })))

        if (usuarioDoc.exists()) {
          const data = usuarioDoc.data()
          setAvaliacoesPublicas(data.avaliacoesPublicas ?? true)
setReacoesPublicas(data.reacoesPublicas ?? true)
          setVerificado(data.verificado ?? false)
          setBanido(data.banido ?? false)
          if (data.nome) setNomeUsuario(data.nome)
          if (data.foto) setFotoUsuario(data.foto)
          if (data.fotoCustom) setFotoCustom(data.fotoCustom)
          if (data.nomeCustom) { setNomeCustom(data.nomeCustom); setNomeTemp(data.nomeCustom) }
          setNomeAlteradoEm(data.nomeAlteradoEm?.toMillis?.() || 0)
          setRedesSociais({
            instagram: data.instagram || "",
            tiktok: data.tiktok || "",
            x: data.x || "",
            site: data.site || "",
          })
          setBio(data.bio || "")
        }

      } catch (e) {
        // Nunca deixa a página presa em "Carregando..." se alguma leitura falhar.
        console.error("Erro ao carregar perfil:", e)
      } finally {
        setCarregando(false)
      }
    }

    buscarDados()
  }, [userId])

  // ── Sessões e listas: têm itens privados ──
  // O dono lê tudo; os outros só podem PEDIR as públicas. As regras do Firestore
  // recusam a consulta inteira se ela puder trazer algo privado, por isso o filtro
  // vai na consulta e a busca espera o login resolver.
  useEffect(() => {
    if (!authResolvido) return
    let cancelado = false
    const souDono = usuarioLogado?.uid === userId
    setSessoesPorMusical({})
    setListas([])

    async function buscarSessoes() {
      try {
        const col = collection(db, "usuarios", userId, "sessoesAssistidas")
        const snap = await getDocs(souDono ? col : query(col, where("publico", "==", true)))
        if (cancelado) return
        const porMusical = {}
        snap.docs.forEach(d => {
          const s = { id: d.id, ...d.data() }
          if (!porMusical[s.musicalId]) porMusical[s.musicalId] = []
          porMusical[s.musicalId].push(s)
        })
        Object.values(porMusical).forEach(lista => lista.sort((a, b) =>
          (a.data + (a.horario || "")) > (b.data + (b.horario || "")) ? -1 : 1))
        setSessoesPorMusical(porMusical)
      } catch (e) {
        console.error("Erro ao carregar sessões:", e)
      } finally {
        if (!cancelado) setSessoesCarregadasDe(userId)
      }
    }

    async function buscarListas() {
      try {
        const col = collection(db, "usuarios", userId, "listas")
        const snap = await getDocs(souDono ? col : query(col, where("publica", "==", true)))
        const dados = await Promise.all(snap.docs.map(async listaDoc => {
          const itensSnap = await getDocs(collection(db, "usuarios", userId, "listas", listaDoc.id, "itens"))
          return {
            id: listaDoc.id,
            nome: listaDoc.data().nome,
            publica: listaDoc.data().publica,
            itens: itensSnap.docs.map(d => ({ id: d.id, ...d.data() })),
          }
        }))
        if (!cancelado) setListas(dados)
      } catch (e) {
        console.error("Erro ao carregar listas:", e)
      }
    }

    buscarSessoes()
    buscarListas()
    return () => { cancelado = true }
  }, [authResolvido, usuarioLogado, userId])

  // ── Recomendações ──
  // O dono lê tudo. O visitante só lê os "gostei", e só se o dono não ocultou
  // (as regras do Firestore recusam a consulta nos outros casos).
  useEffect(() => {
    if (!authResolvido || carregando) return
    let cancelado = false
    const souDono = usuarioLogado?.uid === userId
    setReacoesUsuario({ gostei: [], naoGostei: [] })
    if (!souDono && !reacoesPublicas) return
    const col = collection(db, "usuarios", userId, "reacoes")
    getDocs(souDono ? col : query(col, where("reacao", "==", "gostei")))
      .then(snap => {
        if (cancelado) return
        const gostei = []
        const naoGostei = []
        snap.docs.forEach(d => {
          const dados = d.data()
          const item = { musicalId: d.id, titulo: dados.titulo || d.id, capa: dados.capa || "" }
          if (dados.reacao === "gostei") gostei.push(item)
          else if (dados.reacao === "nao_gostei") naoGostei.push(item)
        })
        setReacoesUsuario({ gostei, naoGostei })
      })
      .catch(e => console.error("Erro ao carregar recomendações:", e))
    return () => { cancelado = true }
  }, [authResolvido, carregando, usuarioLogado, userId, reacoesPublicas])

  // ── Aba inicial ──
  // No perfil de outra pessoa a aba "Avaliações" só mostraria o aviso de privacidade.
  // Abre em "Ingressos" quando há sessões públicas; senão, em "Já vi / Não vi".
  // Roda uma vez por perfil visitado, depois que os dados e o login carregaram.
  useEffect(() => {
    if (carregando || !authResolvido || sessoesCarregadasDe !== userId) return
    if (abaInicialDefinidaRef.current === userId) return
    abaInicialDefinidaRef.current = userId
    if (usuarioLogado && usuarioLogado.uid === userId) { setTabAtiva("avaliacoes"); return }
    const temSessoesPublicas = Object.values(sessoesPorMusical).some(lista => lista.some(s => s.publico))
    setTabAtiva(temSessoesPublicas ? "sessoes" : "vistos")
  }, [carregando, authResolvido, usuarioLogado, userId, sessoesPorMusical, sessoesCarregadasDe])

  // ── Carrega o "já vi", "quero ver" e as listas de QUEM ESTÁ LOGADO ──
  // É o que alimenta a barra de cartaz, independente de qual perfil você está vendo.
  useEffect(() => {
    async function carregarMeuEstado() {
      if (!usuarioLogado) {
        setJaViSet(new Set()); setQueroVerSet(new Set()); setMinhasListas([]); setMusicaisNasListas({})
        return
      }
      const uid = usuarioLogado.uid
      try {
        const [jvSnap, qvSnap, listasSnap] = await Promise.all([
          getDocs(collection(db, "usuarios", uid, "jaVi")),
          getDocs(collection(db, "usuarios", uid, "queroVer")),
          getDocs(collection(db, "usuarios", uid, "listas")),
        ])
        setJaViSet(new Set(jvSnap.docs.map(d => d.id)))
        setQueroVerSet(new Set(qvSnap.docs.map(d => d.id)))

        const listasDados = listasSnap.docs.map(d => ({ id: d.id, nome: d.data().nome }))
        setMinhasListas(listasDados)
        const mapa = {}
        for (const lista of listasDados) {
          const itensSnap = await getDocs(collection(db, "usuarios", uid, "listas", lista.id, "itens"))
          itensSnap.docs.forEach(d => {
            if (!mapa[d.id]) mapa[d.id] = new Set()
            mapa[d.id].add(lista.id)
          })
        }
        setMusicaisNasListas(mapa)
      } catch (e) {
        console.error("Erro ao carregar seu estado:", e)
      }
    }
    carregarMeuEstado()
  }, [usuarioLogado])

  // Votos PRIVADOS (Fase 2): só o dono lê o próprio voto.
  useEffect(() => {
    async function carregarMeusVotos() {
      if (!usuarioLogado || usuarioLogado.uid !== userId) {
        setVotos([])
        return
      }
      const candidatos = jaVi.map(item => item.id)
      if (candidatos.length === 0) {
        setVotos([])
        return
      }
      try {
        const snaps = await Promise.all(
          candidatos.map(mid =>
            getDoc(doc(db, "musicais", mid, "votos", userId)).catch(() => null)
          )
        )
        const encontrados = []
        snaps.forEach((snap, i) => {
          if (snap && snap.exists()) {
            encontrados.push({ musicalId: candidatos[i], estrelas: snap.data().estrelas })
          }
        })
        setVotos(encontrados)
      } catch (e) {
        console.error("Erro ao carregar avaliações:", e)
        setVotos([])
      }
    }
    carregarMeusVotos()
  }, [usuarioLogado, userId, jaVi])

  // Impressões: o dono lê todas as suas; o visitante, só as públicas; o admin,
  // as públicas incluindo as ocultadas. Os filtros precisam bater com as regras
  // do Firestore, senão a consulta inteira é recusada.
  useEffect(() => {
    if (!authResolvido) return
    let cancelado = false
    setImpressoes([])
    const filtros = [where("userId", "==", userId)]
    if (usuarioLogado?.uid !== userId) {
      filtros.push(where("publico", "==", true))
      if (!ehAdmin(usuarioLogado)) filtros.push(where("oculta", "==", false))
    }
    getDocs(query(collection(db, "impressoes"), ...filtros))
      .then(snap => {
        if (cancelado) return
        setImpressoes(snap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.criadoEm?.toMillis?.() || 0) - (a.criadoEm?.toMillis?.() || 0)))
      })
      .catch(e => console.error("Erro ao carregar impressões:", e))
    return () => { cancelado = true }
  }, [authResolvido, usuarioLogado, userId])

  // Fecha o dropdown de listas do cartaz ao clicar fora
  useEffect(() => {
    if (!dropdownCardAberto) return
    function handler(e) {
      if (e.target.closest("[data-listas-dropdown]")) return
      if (e.target.closest(`[data-btn-listas="${dropdownCardAberto}"]`)) return
      setDropdownCardAberto(null)
    }
    document.addEventListener("mousedown", handler)
    return () => document.removeEventListener("mousedown", handler)
  }, [dropdownCardAberto])

  useEffect(() => {
    async function verificarSeguindo() {
      if (!usuarioLogado || usuarioLogado.uid === userId) return
      const ref = doc(db, "usuarios", usuarioLogado.uid, "seguindo", userId)
      const snap = await getDoc(ref)
      setJaSigo(snap.exists())
    }
    verificarSeguindo()
  }, [usuarioLogado, userId])

  // ── Handlers da barra de cartaz (gravam sempre na conta de quem está logado) ──
  const handleToggleJaVi = useCallback(async (e, musical) => {
    e.preventDefault(); e.stopPropagation()
    if (!usuarioLogado) return mostrarToast("Faça login para usar esta função.")
    const uid = usuarioLogado.uid
    const refJaVi = doc(db, "usuarios", uid, "jaVi", musical.id)
    const refQueroVer = doc(db, "usuarios", uid, "queroVer", musical.id)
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
  }, [usuarioLogado, jaViSet, queroVerSet])

  const handleToggleQueroVer = useCallback(async (e, musical) => {
    e.preventDefault(); e.stopPropagation()
    if (!usuarioLogado) return mostrarToast("Faça login para usar esta função.")
    const uid = usuarioLogado.uid
    const refQueroVer = doc(db, "usuarios", uid, "queroVer", musical.id)
    const refJaVi = doc(db, "usuarios", uid, "jaVi", musical.id)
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
  }, [usuarioLogado, queroVerSet, jaViSet])

  const handleAbrirDropdown = useCallback((e, musicalId) => {
    e.preventDefault(); e.stopPropagation()
    if (!usuarioLogado) return mostrarToast("Faça login para usar listas.")
    setDropdownCardAberto(prev => prev === musicalId ? null : musicalId)
  }, [usuarioLogado])

  const handleToggleNaLista = useCallback(async (e, musical, listaId) => {
    e.preventDefault(); e.stopPropagation()
    const uid = usuarioLogado.uid
    const ref = doc(db, "usuarios", uid, "listas", listaId, "itens", musical.id)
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
    // Se estou no MEU perfil, mantém a aba "Listas" em sincronia
    if (usuarioLogado.uid === userId) {
      setListas(prev => prev.map(l => {
        if (l.id !== listaId) return l
        const jaEstaNaAba = l.itens.some(i => i.id === musical.id)
        if (jaEsta && jaEstaNaAba) return { ...l, itens: l.itens.filter(i => i.id !== musical.id) }
        if (!jaEsta && !jaEstaNaAba) return { ...l, itens: [...l.itens, { id: musical.id, musicalId: musical.id, titulo: musical.titulo, capa: musical.capa || null, direcao: musical.direcao || "" }] }
        return l
      }))
    }
  }, [usuarioLogado, musicaisNasListas, userId])

  const handleCriarLista = useCallback(async (e, musical, nome, onDone) => {
    e.preventDefault(); e.stopPropagation()
    const nomeLimpo = nome.trim()
    if (!nomeLimpo) return
    const uid = usuarioLogado.uid
    const listaRef = await addDoc(collection(db, "usuarios", uid, "listas"), { nome: nomeLimpo, criadaEm: serverTimestamp(), publica: true })
    const listaId = listaRef.id
    await setDoc(doc(db, "usuarios", uid, "listas", listaId, "itens", musical.id), {
      musicalId: musical.id, titulo: musical.titulo, capa: musical.capa || null, direcao: musical.direcao || "", adicionadoEm: serverTimestamp()
    })
    setMinhasListas(prev => [...prev, { id: listaId, nome: nomeLimpo }])
    setMusicaisNasListas(prev => {
      const novo = { ...prev }
      const set = new Set(novo[musical.id] || [])
      set.add(listaId)
      novo[musical.id] = set
      return novo
    })
    if (usuarioLogado.uid === userId) {
      setListas(prev => [...prev, { id: listaId, nome: nomeLimpo, publica: true, itens: [{ id: musical.id, musicalId: musical.id, titulo: musical.titulo, capa: musical.capa || null, direcao: musical.direcao || "" }] }])
    }
    onDone()
    mostrarToast(`Adicionado a "${nomeLimpo}"`)
  }, [usuarioLogado, userId])

  // Props compartilhadas passadas a cada CardMusical
  const cardProps = {
    usuario: usuarioLogado,
    jaViSet, queroVerSet,
    listas: minhasListas,
    musicaisNasListas,
    onToggleJaVi: handleToggleJaVi,
    onToggleQueroVer: handleToggleQueroVer,
    onAbrirDropdown: handleAbrirDropdown,
    onToggleNaLista: handleToggleNaLista,
    onCriarLista: handleCriarLista,
  }

  async function toggleSeguir() {
    if (!usuarioLogado) return mostrarToast("Faça login para seguir alguém.")
    setCarregandoSeguir(true)
    const refMeuSeguindo = doc(db, "usuarios", usuarioLogado.uid, "seguindo", userId)
    const refSeguidorDele = doc(db, "usuarios", userId, "seguidores", usuarioLogado.uid)
    if (jaSigo) {
      await Promise.all([deleteDoc(refMeuSeguindo), deleteDoc(refSeguidorDele)])
      setJaSigo(false)
      setSeguidores(prev => prev.filter(s => s.id !== usuarioLogado.uid))
    } else {
      const dadosAlvo = { userId, nome: nomeUsuario || "Usuario", foto: fotoUsuario || "" }
      const meusDados = { userId: usuarioLogado.uid, nome: usuarioLogado.displayName || "Usuario", foto: usuarioLogado.photoURL || "" }
      await Promise.all([setDoc(refMeuSeguindo, dadosAlvo), setDoc(refSeguidorDele, meusDados)])
      setJaSigo(true)
      setSeguidores(prev => [...prev, { id: usuarioLogado.uid, ...meusDados }])
      try {
        await addDoc(collection(db, "notificacoes", userId, "itens"), {
          tipo: "seguidor",
          de: usuarioLogado.displayName || "Alguém",
          texto: `${usuarioLogado.displayName || "Alguém"} começou a seguir você`,
          link: `/perfil/${usuarioLogado.uid}`,
          lida: false,
          data: serverTimestamp(),
        })
      } catch (e) {}
    }
    setCarregandoSeguir(false)
  }

  async function enviarMensagem() {
    if (!usuarioLogado) return mostrarToast("Faça login para enviar mensagens.")
    setEnviandoMensagem(true)
    const conversasSnap = await getDocs(
      query(collection(db, "conversas"), where("participantes", "array-contains", usuarioLogado.uid))
    )
    const conversaExistente = conversasSnap.docs.find(d => d.data().participantes.includes(userId))
    if (conversaExistente) {
      navigate(`/mensagens/${conversaExistente.id}`)
    } else {
      const novaConversa = await addDoc(collection(db, "conversas"), {
        participantes: [usuarioLogado.uid, userId],
        ultimaMensagem: "",
        ultimaMensagemData: serverTimestamp(),
        naoLidas: { [usuarioLogado.uid]: 0, [userId]: 0 },
      })
      navigate(`/mensagens/${novaConversa.id}`)
    }
    setEnviandoMensagem(false)
  }

  async function salvarRedesSociais() {
    const nomeLimpo = nomeTemp.trim().slice(0, 40)
    const nomeMudou = nomeLimpo !== nomeCustom
    if (nomeMudou && Date.now() - nomeAlteradoEm < 24 * 60 * 60 * 1000) {
      return mostrarToast("Você só pode trocar o nome uma vez por dia.")
    }
    const dados = { ...redesTemp, bio: bioTemp.slice(0, 200) }
    if (nomeMudou) {
      dados.nomeCustom = nomeLimpo
      dados.nomeAlteradoEm = serverTimestamp()
    }
    await setDoc(doc(db, "usuarios", userId), dados, { merge: true })
    setRedesSociais(redesTemp)
    setBio(bioTemp.slice(0, 200))
    if (nomeMudou) {
      setNomeCustom(nomeLimpo)
      setNomeAlteradoEm(Date.now())
    }
    setEditandoRedes(false)
  }

  async function trocarFotoPerfil(e) {
    const arquivo = e.target.files?.[0]
    e.target.value = "" // permite reescolher o mesmo arquivo depois
    if (!arquivo) return
    if (!arquivo.type.startsWith("image/")) {
      return mostrarToast("Escolha um arquivo de imagem.")
    }
    if (arquivo.size > 8 * 1024 * 1024) {
      return mostrarToast("Imagem muito grande (máx. 8 MB).")
    }
    // Em vez de subir direto, abre o recortador com a imagem escolhida.
    try {
      const dataUrl = await new Promise((res, rej) => {
        const fr = new FileReader()
        fr.onload = () => res(fr.result)
        fr.onerror = rej
        fr.readAsDataURL(arquivo)
      })
      setImagemParaCortar(dataUrl)
    } catch (err) {
      console.error("Erro ao ler imagem:", err)
      mostrarToast("Não foi possível abrir a imagem. Tente outra.")
    }
  }

  // Recebe o blob quadrado já recortado no navegador, otimiza no R2 e salva.
  async function enviarFotoCortada(blob) {
    setEnviandoFoto(true)
    try {
      const base64 = await new Promise((res, rej) => {
        const fr = new FileReader()
        fr.onload = () => res(fr.result)
        fr.onerror = rej
        fr.readAsDataURL(blob)
      })
      const resp = await fetch("/api/upload-imagem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imagemBase64: base64,
          nomeArquivo: `avatar-${userId}`,
          pasta: "avatares",
          tipo: "avatar",
        }),
      })
      const dados = await resp.json()
      if (!resp.ok || !dados.url) throw new Error(dados.erro || "falha no upload")
      await setDoc(doc(db, "usuarios", userId), { fotoCustom: dados.url }, { merge: true })
      setFotoCustom(dados.url)
      setImagemParaCortar(null)
      mostrarToast("Foto de perfil atualizada!")
    } catch (err) {
      console.error("Erro ao trocar foto:", err)
      mostrarToast("Não foi possível trocar a foto agora. Tente novamente.")
    } finally {
      setEnviandoFoto(false)
    }
  }

  async function removerFotoPerfil() {
    if (!window.confirm("Remover sua foto personalizada e voltar para a foto do Google?")) return
    setEnviandoFoto(true)
    try {
      await setDoc(doc(db, "usuarios", userId), { fotoCustom: "" }, { merge: true })
      setFotoCustom("")
      mostrarToast("Foto personalizada removida.")
    } catch (err) {
      console.error("Erro ao remover foto:", err)
      mostrarToast("Não foi possível remover agora. Tente novamente.")
    } finally {
      setEnviandoFoto(false)
    }
  }

  async function salvarTop3() {
    const snap = await getDocs(collection(db, "usuarios", userId, "top3"))
    for (const d of snap.docs) await deleteDoc(d.ref)
    const idsSalvos = []
    for (let i = 0; i < top3Selecionado.length; i++) {
      const m = musicais[top3Selecionado[i]]
      if (m) {
        await setDoc(doc(db, "usuarios", userId, "top3", m.id), {
          musicalId: m.id, titulo: m.titulo, capa: m.capa || null, direcao: m.direcao || "", ordem: i
        })
        idsSalvos.push(m.id)
      }
    }
    await updateDoc(doc(db, "usuarios", userId), {
      tamanhoTop5: idsSalvos.length,
      top5Ids: idsSalvos
    })
    const novoTop3 = top3Selecionado.map((id, i) => ({ id, musicalId: id, ordem: i, ...musicais[id] })).filter(Boolean)
    setTop3(novoTop3)
    setEditandoTop3(false)
    setBuscaTop3("")
  }

  function toggleTop3(musicalId) {
    if (top3Selecionado.includes(musicalId)) {
      setTop3Selecionado(prev => prev.filter(id => id !== musicalId))
    } else {
      if (top3Selecionado.length >= 5) return mostrarToast("Você já selecionou 5 musicais.")
      setTop3Selecionado(prev => {
        const novo = [...prev]
        const primeiroVazio = [0, 1, 2, 3, 4].find(i => !novo[i])
        if (primeiroVazio !== undefined) novo[primeiroVazio] = musicalId
        else novo.push(musicalId)
        return novo
      })
    }
  }

  async function toggleAvaliacoesPublicas() {
    const novo = !avaliacoesPublicas
    setAvaliacoesPublicas(novo)
    await setDoc(doc(db, "usuarios", userId), { avaliacoesPublicas: novo }, { merge: true })
  }

  async function toggleReacoesPublicas() {
  const novo = !reacoesPublicas
  setReacoesPublicas(novo)
  await setDoc(doc(db, "usuarios", userId), { reacoesPublicas: novo }, { merge: true })
}

async function toggleVerificado() {
    const novo = !verificado
    setVerificado(novo)
    await setDoc(doc(db, "usuarios", userId), { verificado: novo }, { merge: true })
  }

  // ===== Banimento (admin, perfil de outra pessoa) =====
  async function toggleBanir() {
    const novo = !banido
    if (novo && !window.confirm(`Banir ${nomeUsuario || "este usuário"}? Isso oculta as impressões públicas dele e bloqueia novas ações (votar, escrever impressões, seguir, listas).`)) return
    if (!novo && !window.confirm(`Desbanir ${nomeUsuario || "este usuário"}?`)) return

    setProcessandoConta(true)
    try {
      await setDoc(doc(db, "usuarios", userId), { banido: novo, banidoEm: novo ? serverTimestamp() : null }, { merge: true })
      setBanido(novo)

      if (novo) {
        // Busca de novo em vez de usar a lista da tela, que pode estar desatualizada
        const impSnap = await getDocs(query(collection(db, "impressoes"), where("userId", "==", userId), where("publico", "==", true)))
        for (const d of impSnap.docs) await updateDoc(d.ref, { oculta: true })
        setImpressoes(prev => prev.map(i => ({ ...i, oculta: true })))

        try {
          const ativSnap = await getDocs(query(collection(db, "atividades"), where("userId", "==", userId)))
          for (const d of ativSnap.docs) await deleteDoc(d.ref)
        } catch (e) {}
      }
    } catch (e) {
      mostrarToast("Erro ao atualizar o banimento. Tente novamente.")
    }
    setProcessandoConta(false)
  }

  // ===== Autodeleção de conta (dono do perfil) =====
  async function deletarPropriaConta() {
    if (!usuarioLogado || usuarioLogado.uid !== userId) return
    if (!window.confirm("Tem certeza que quer deletar sua conta? Suas avaliações, impressões, fotos da plateia, listas e mensagens serão apagados permanentemente.")) return
    if (!window.confirm("Última confirmação: essa ação não pode ser desfeita. Deletar mesmo assim?")) return

    setProcessandoConta(true)

    try {
      await reauthenticateWithPopup(usuarioLogado, provider)
    } catch (e) {
      mostrarToast("Não foi possível confirmar sua identidade. Tente novamente.")
      setProcessandoConta(false)
      return
    }

    try {
      // Fotos da visão da plateia: só o servidor pode apagar (documento + arquivos no R2).
      // Vem antes de tudo: se falhar, a exclusão para sem ter apagado nada.
      // No localhost a /api não existe, então a exclusão só funciona no site publicado.
      const token = await usuarioLogado.getIdToken()
      const respVisoes = await fetch("/api/visoes", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ acao: "apagarTodasMinhas" }),
      })
      const dadosVisoes = await respVisoes.json().catch(() => null)
      if (!respVisoes.ok || !dadosVisoes?.ok) throw new Error("falha ao apagar as visões da plateia")

      // Ranking do jogo Corrente dos Musicais: também só o servidor pode apagar.
      const respCorrente = await fetch("/api/corrente", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ acao: "apagarMinhas" }),
      })
      const dadosCorrente = await respCorrente.json().catch(() => null)
      if (!respCorrente.ok || !dadosCorrente?.ok) throw new Error("falha ao apagar o ranking do jogo")

      // 0. Apaga as impressões. Também sem try/catch próprio: se falhar,
      // a exclusão para aqui em vez de deixar textos da pessoa no banco.
      const impSnap = await getDocs(query(collection(db, "impressoes"), where("userId", "==", userId)))
      for (const d of impSnap.docs) await deleteDoc(d.ref)

      // 1. Apaga votos e corrige totalVotos/somaEstrelas/distribuicao de cada musical
      // Confere todos os musicais, não só os marcados como "Já vi": quem desmarca
      // "Já vi" continua com a nota gravada, e ela também precisa ser apagada.
      const idsParaConferir = [...new Set([...Object.keys(musicais), ...jaVi.map(i => i.id)])]
      const votosSnaps = await Promise.all(idsParaConferir.map(mid => getDoc(doc(db, "musicais", mid, "votos", userId))))
      const todosOsVotos = votosSnaps
        .map((snap, i) => snap.exists() ? { musicalId: idsParaConferir[i], estrelas: snap.data().estrelas } : null)
        .filter(Boolean)
      for (const v of todosOsVotos) {
        try {
          await deleteDoc(doc(db, "musicais", v.musicalId, "votos", userId))
          const mRef = doc(db, "musicais", v.musicalId)
          const mSnap = await getDoc(mRef)
          if (mSnap.exists()) {
            const m = mSnap.data()
            const totalVotos = Math.max(0, (Number(m.totalVotos) || 0) - 1)
            const somaEstrelas = Math.max(0, (Number(m.somaEstrelas) || 0) - Number(v.estrelas))
            const dadosUpdate = { totalVotos, somaEstrelas }
            if (m.distribuicao) {
              const faixa = String(Number(v.estrelas))
              const distribuicao = { ...m.distribuicao }
              if (distribuicao[faixa]) distribuicao[faixa] = Math.max(0, Number(distribuicao[faixa]) - 1)
              dadosUpdate.distribuicao = distribuicao
            }
            await updateDoc(mRef, dadosUpdate)
          }
        } catch (e) {}
      }

      // 2. Apaga subcoleções do usuário.
      // "Já vi" decrementa a popularidade; "Quero ver" NÃO — ele nunca incrementa
      // (ver toggleJaVi/toggleQueroVer no Musical.jsx), então só apaga o documento.
      {
        const snap = await getDocs(collection(db, "usuarios", userId, "jaVi"))
        for (const d of snap.docs) {
          const musicalId = d.data().musicalId || d.id
          try { await updateDoc(doc(db, "musicais", musicalId), { popularidade: increment(-1) }) } catch (e) {}
          await deleteDoc(d.ref)
        }
      }
      for (const sub of ["queroVer", "top3", "sessoesAssistidas"]) {
        const snap = await getDocs(collection(db, "usuarios", userId, sub))
        for (const d of snap.docs) await deleteDoc(d.ref)
      }

      // 3b. Apaga listas personalizadas e seus itens (subcoleção aninhada)
      try {
        const listasSnap = await getDocs(collection(db, "usuarios", userId, "listas"))
        for (const listaDoc of listasSnap.docs) {
          const itensSnap = await getDocs(collection(db, "usuarios", userId, "listas", listaDoc.id, "itens"))
          for (const item of itensSnap.docs) await deleteDoc(item.ref)
          await deleteDoc(listaDoc.ref)
        }
      } catch (e) {}

      // 3c. Apaga reações (espelho no usuário + cópia em cada musical)
      try {
        const reacoesSnap = await getDocs(collection(db, "usuarios", userId, "reacoes"))
        for (const r of reacoesSnap.docs) {
          try { await deleteDoc(doc(db, "musicais", r.id, "reacoes", userId)) } catch (e) {}
          await deleteDoc(r.ref)
        }
      } catch (e) {}

      // 4. Desfaz relações de seguir nos dois lados
      for (const s of seguindo) {
        try { await deleteDoc(doc(db, "usuarios", userId, "seguindo", s.id)) } catch (e) {}
        try { await deleteDoc(doc(db, "usuarios", s.id, "seguidores", userId)) } catch (e) {}
      }
      for (const s of seguidores) {
        try { await deleteDoc(doc(db, "usuarios", userId, "seguidores", s.id)) } catch (e) {}
        try { await deleteDoc(doc(db, "usuarios", s.id, "seguindo", userId)) } catch (e) {}
      }

      // 5. Apaga atividades do feed
      try {
        const ativSnap = await getDocs(query(collection(db, "atividades"), where("userId", "==", userId)))
        for (const d of ativSnap.docs) await deleteDoc(d.ref)
      } catch (e) {}

      // 6. Apaga notificações
      try {
        const notifSnap = await getDocs(collection(db, "notificacoes", userId, "itens"))
        for (const d of notifSnap.docs) await deleteDoc(d.ref)
      } catch (e) {}

      // 7. Apaga conversas em que participa
      try {
        const conversasSnap = await getDocs(query(collection(db, "conversas"), where("participantes", "array-contains", userId)))
        for (const d of conversasSnap.docs) {
          const msgsSnap = await getDocs(collection(db, "conversas", d.id, "mensagens"))
          for (const msg of msgsSnap.docs) await deleteDoc(msg.ref)
          await deleteDoc(d.ref)
        }
      } catch (e) {}

      // 8. Apaga o documento de usuário
      await deleteDoc(doc(db, "usuarios", userId))

      // 9. Apaga a conta no Firebase Auth
      await usuarioLogado.delete()

      navigate("/")
    } catch (e) {
      console.error("Erro ao deletar conta:", e)
      mostrarToast("Algo deu errado ao deletar a conta. Tente novamente ou entre em contato pelo formulário da Home.")
      setProcessandoConta(false)
    }
  }

  function toggleSessoes(musicalId) {
    setSessoesExpandidas(prev => ({ ...prev, [musicalId]: !prev[musicalId] }))
  }

  function formatarData(dataStr) {
    if (!dataStr) return ""
    const [ano, mes, dia] = dataStr.split("-")
    return `${dia}/${mes}/${ano}`
  }

  function labelChip(s) {
    let label = formatarData(s.data)
    if (s.horario) label += ` · ${s.horario}`
    if (s.teatro) label += ` · ${s.teatro}`
    if (s.assento) label += ` · ${s.assento}`
    return label
  }

  function normalizarUrlSite(url) {
    if (!url) return ""
    if (/^https?:\/\//i.test(url)) return url
    return `https://${url}`
  }

  // ── Card do perfil: gerar (1º toque) → preview → compartilhar (2º toque) ──
  // O Chrome no iOS invalida o "gesto do usuário" depois de awaits longos,
  // então o navigator.share() precisa rodar num toque separado e limpo.
  async function gerarCardPerfil() {
    const el = document.getElementById("card-perfil-exportar")
    if (!el || gerandoCard) return
    setGerandoCard(true)
    el.style.display = "flex"

    const imgs = Array.from(el.querySelectorAll("img"))
    const originais = imgs.map((img) => img.src)

    try {
      // Pré-carrega imagens externas como data URL (evita o html2canvas
      // baixar tudo durante a captura, que é o que causa a lentidão)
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
            await new Promise((res) => {
              img.onload = res
              img.onerror = res
              img.src = dataUrl
            })
          } catch {
            // se falhar, mantém o src original — o useCORS ainda tenta
          }
        })
      )

      // Espera o navegador pintar o elemento antes de capturar
      await new Promise((r) =>
        requestAnimationFrame(() => requestAnimationFrame(r))
      )

      const canvas = await html2canvas(el, {
        useCORS: true,
        backgroundColor: null,
        scale: 2,
        logging: false,
      })

      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/png")
      )
      if (!blob) throw new Error("canvas vazio")

      const nomeArquivo = `mcdb-${nomePerfil || "perfil"}.png`
      const arquivo = new File([blob], nomeArquivo, { type: "image/png" })

      setCardPronto({ arquivo, url: URL.createObjectURL(blob), nomeArquivo })
    } catch (err) {
      console.error("Erro ao gerar card:", err)
      mostrarToast("Não foi possível gerar o card agora. Tente novamente.")
    } finally {
      imgs.forEach((img, i) => {
        img.src = originais[i]
      })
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
    // Nenhum await antes daqui: o gesto do toque precisa chegar "fresco"
    // no navigator.share(), senão o Chrome iOS dispara NotAllowedError.
    try {
      await navigator.share({ files: [cardPronto.arquivo] })
    } catch {
      // usuário cancelou — não é erro
    }
  }

  function baixarCardPronto() {
    if (!cardPronto) return
    const link = document.createElement("a")
    link.download = cardPronto.nomeArquivo
    link.href = cardPronto.url
    link.click()
  }

  const isProprioPerfil = usuarioLogado && usuarioLogado.uid === userId
  const isAdmin = ehAdmin(usuarioLogado)
  const nomePerfil = nomeCustom || (isProprioPerfil ? usuarioLogado.displayName : nomeUsuario)
  const fotoPerfil = fotoCustom || (isProprioPerfil ? usuarioLogado.photoURL : fotoUsuario)

  const mediaVotos = votos.length > 0
    ? (votos.reduce((acc, v) => acc + v.estrelas, 0) / votos.length).toFixed(1)
    : null

  const totalIngressos = Object.values(sessoesPorMusical)
    .reduce((acc, lista) => acc + (isProprioPerfil ? lista.length : lista.filter(s => s.publico).length), 0)

  const votosIds = votos.map(v => v.musicalId)
  const jaViSemAvaliacao = jaVi.filter(item => !votosIds.includes(item.musicalId))
  const jaViExibidos = (isProprioPerfil && filtroVistos === "sem-avaliacao") ? jaViSemAvaliacao : jaVi

  if (carregando) return <main><p>Carregando...</p></main>

  const normalizarBusca = (t) =>
    (t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")

  const buscaTop3Norm = normalizarBusca(buscaTop3)
  const musicaisFiltradosTop3 = Object.values(musicais).filter(m =>
    normalizarBusca(m.titulo).includes(buscaTop3Norm)
  )

  // Monta o objeto "musical" completo a partir de um item de lista (que tem dados resumidos)
  const musicalDoItem = (item) => {
    const id = item.musicalId || item.id
    return musicais[id] || { id, titulo: item.titulo, capa: item.capa, direcao: item.direcao }
  }

  const cardUsuario = (pessoa) => (
    <a key={pessoa.id} href={"/perfil/" + pessoa.userId}
      style={{ textDecoration: "none", color: "inherit", display: "flex", alignItems: "center", gap: "12px", padding: "10px 14px", border: "1px solid #e8e8e4", borderRadius: "8px", background: "#f5f5f0" }}
    >
      {pessoa.foto
      ? <img
          src={pessoa.foto}
          alt={pessoa.nome}
          referrerPolicy="no-referrer"
          onError={(e) => {
            e.target.style.display = "none";
            e.target.nextSibling.style.display = "flex";
          }}
          style={{ width: "36px", height: "36px", borderRadius: "50%", objectFit: "cover", flexShrink: 0 }}
        />
      : null}
    <div style={{ width: "36px", height: "36px", borderRadius: "50%", background: "#1a1a1a", display: pessoa.foto ? "none" : "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: "600", flexShrink: 0 }}>{(pessoa.nome || "U").charAt(0).toUpperCase()}</div>
      <span style={{ fontSize: "14px", fontWeight: "500" }}>{pessoa.nome || "Usuario"}</span>
    </a>
  )

  const estiloContador = {
    background: "none", border: "none", padding: 0, fontSize: "18px", color: "#1a1a1a",
    cursor: "pointer", fontFamily: "var(--fonte-corpo)",
  }
  const estiloNumero = { fontSize: "21px", fontWeight: 700 }

  const temRedesSociais = redesSociais.instagram || redesSociais.tiktok || redesSociais.x || redesSociais.site

  return (
    <main>
      {imagemParaCortar && (
        <CropperFoto
          imagemSrc={imagemParaCortar}
          enviando={enviandoFoto}
          onConfirmar={enviarFotoCortada}
          onCancelar={() => setImagemParaCortar(null)}
        />
      )}
      {toast && (
        <div style={{ position: "fixed", bottom: "24px", left: "50%", transform: "translateX(-50%)", background: "#1a1a1a", color: "#F5C518", padding: "12px 24px", borderRadius: "8px", fontSize: "14px", fontWeight: "500", zIndex: 999, boxShadow: "0 4px 12px rgba(0,0,0,0.2)" }}>
          {toast}
        </div>
      )}

      <button className="voltar" onClick={() => navigate("/")}>← Voltar</button>

      {/* ── CABEÇALHO DO PERFIL ── */}
      <section style={{ display: "flex", flexWrap: "wrap", gap: "24px 36px", alignItems: "flex-start", marginBottom: "16px" }}>

        {/* Foto */}
        <div style={{ position: "relative", flex: "none", width: "clamp(112px, 30vw, 168px)", aspectRatio: "1 / 1" }}>
          <div style={{ width: "100%", height: "100%", borderRadius: "50%", border: `5px solid ${DOURADO}`, boxSizing: "border-box", overflow: "hidden", background: "#e8e3d8", display: "flex", alignItems: "center", justifyContent: "center" }}>
            {fotoPerfil
              ? <img src={fotoPerfil} alt={nomePerfil} referrerPolicy="no-referrer" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
              : <span style={{ fontFamily: "var(--fonte-titulo)", fontSize: "56px", color: "#1a1a1a" }}>{(nomePerfil || "U").charAt(0).toUpperCase()}</span>
            }
          </div>
          {isProprioPerfil && (
            <>
              <input ref={inputFotoRef} type="file" accept="image/*" onChange={trocarFotoPerfil} style={{ display: "none" }} />
              <button onClick={() => inputFotoRef.current?.click()} disabled={enviandoFoto}
                aria-label="Trocar foto de perfil" title="Trocar foto"
                style={{ position: "absolute", right: "0", bottom: "0", width: "44px", height: "44px", borderRadius: "50%", border: "3px solid #fff", background: AZUL, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", padding: 0, cursor: enviandoFoto ? "wait" : "pointer", opacity: enviandoFoto ? 0.6 : 1 }}>
                <IconeCamera />
              </button>
            </>
          )}
        </div>

        {/* Informações */}
        <div style={{ flex: "1 1 320px", minWidth: 0, display: "flex", flexDirection: "column", gap: "14px" }}>

          {/* Nome + Editar perfil */}
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "12px 16px" }}>
            <h1 style={{ margin: 0, fontFamily: "var(--fonte-titulo)", fontWeight: 600, fontSize: "clamp(30px, 6vw, 44px)", lineHeight: 1.05, color: "#1a1a1a", display: "flex", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
              {nomePerfil || "Usuário"}
              {verificado && <SeloVerificado tamanho={28} />}
            </h1>
            {isProprioPerfil && (
              <button
                onClick={() => {
                  if (editandoRedes) return setEditandoRedes(false)
                  setRedesTemp({ ...redesSociais }); setBioTemp(bio); setNomeTemp(nomeCustom); setEditandoRedes(true)
                }}
                style={{ ...estiloBotaoSecundario, height: "44px", fontSize: "16px", marginLeft: "auto" }}>
                <IconeLapis /> {editandoRedes ? "Fechar edição" : "Editar perfil"}
              </button>
            )}
          </div>

          {banido && (
            <p style={{ color: "#cc0000", fontSize: "15px", fontWeight: "600", margin: 0 }}>
              Esta conta está banida{isProprioPerfil ? ". Você não pode votar, escrever impressões, seguir ou usar listas." : "."}
            </p>
          )}

          {/* Seguidores / seguindo / avaliações */}
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px 26px", fontSize: "18px", color: "#3a3a3a" }}>
            <button style={estiloContador} onClick={() => { setMostrarSeguidores(prev => !prev); setMostrarSeguindo(false) }}>
              <strong style={estiloNumero}>{seguidores.length}</strong> {seguidores.length === 1 ? "seguidor" : "seguidores"}
            </button>
            <button style={estiloContador} onClick={() => { setMostrarSeguindo(prev => !prev); setMostrarSeguidores(false) }}>
              <strong style={estiloNumero}>{seguindo.length}</strong> seguindo
            </button>
            {votos.length > 0 && (
              <>
                <span><strong style={{ ...estiloNumero, color: "#1a1a1a" }}>{votos.length}</strong> {votos.length === 1 ? "avaliação" : "avaliações"}</span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "#1a1a1a", color: "#fff", borderRadius: "999px", padding: "6px 14px", fontSize: "16px" }}>
                  <span style={{ color: DOURADO, fontSize: "18px" }}>★</span>
                  <strong style={{ fontSize: "18px" }}>{mediaVotos}</strong> média pessoal
                </span>
              </>
            )}
          </div>

          {/* Bio */}
          {bio && (
            <p style={{ margin: 0, fontSize: "18px", lineHeight: 1.45, color: "#1a1a1a", maxWidth: "560px" }}>{bio}</p>
          )}

          {/* Redes sociais */}
          {temRedesSociais && (
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "12px" }}>
              {redesSociais.instagram && (
                <a href={`https://instagram.com/${redesSociais.instagram.replace("@", "")}`} target="_blank" rel="noopener noreferrer"
                  aria-label={`Instagram @${redesSociais.instagram.replace("@", "")}`} title={`@${redesSociais.instagram.replace("@", "")}`}
                  style={estiloRedeCirculo("#d62976")}>
                  <IconeInstagram />
                </a>
              )}
              {redesSociais.tiktok && (
                <a href={`https://tiktok.com/@${redesSociais.tiktok.replace("@", "")}`} target="_blank" rel="noopener noreferrer"
                  aria-label={`TikTok @${redesSociais.tiktok.replace("@", "")}`} title={`@${redesSociais.tiktok.replace("@", "")}`}
                  style={estiloRedeCirculo("#111")}>
                  <IconeTiktok />
                </a>
              )}
              {redesSociais.x && (
                <a href={`https://x.com/${redesSociais.x.replace("@", "")}`} target="_blank" rel="noopener noreferrer"
                  aria-label={`X @${redesSociais.x.replace("@", "")}`} title={`@${redesSociais.x.replace("@", "")}`}
                  style={estiloRedeCirculo("#111")}>
                  <IconeX />
                </a>
              )}
              {redesSociais.site && (
                <a href={normalizarUrlSite(redesSociais.site)} target="_blank" rel="noopener noreferrer"
                  style={{ display: "inline-flex", alignItems: "center", gap: "8px", marginLeft: "6px", fontSize: "18px", fontWeight: 700, color: "#8a6a00", textDecoration: "none", wordBreak: "break-all" }}>
                  <IconeGlobo />
                  {redesSociais.site.replace(/^https?:\/\//i, "").replace(/\/$/, "")}
                </a>
              )}
            </div>
          )}

          {/* Ações */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "4px" }}>
            {isProprioPerfil && (
              <>
                <button onClick={() => navigate("/mensagens")} style={estiloBotaoPrimario}>
                  <IconeMensagem /> Mensagens
                </button>
                <button onClick={gerarCardPerfil} disabled={gerandoCard}
                  style={{ ...estiloBotaoSecundario, cursor: gerandoCard ? "wait" : "pointer", opacity: gerandoCard ? 0.6 : 1 }}>
                  <IconeCompartilhar /> {gerandoCard ? "Gerando..." : "Compartilhar card do perfil"}
                </button>
              </>
            )}
            {!isProprioPerfil && usuarioLogado && (
              <>
                <button onClick={toggleSeguir} disabled={carregandoSeguir}
                  style={{
                    ...estiloBotaoSecundario,
                    border: jaSigo ? "1.5px solid #c9c3b6" : `1.5px solid ${DOURADO}`,
                    background: jaSigo ? "#fff" : DOURADO,
                    fontWeight: 700,
                    cursor: carregandoSeguir ? "not-allowed" : "pointer",
                    opacity: carregandoSeguir ? 0.6 : 1,
                  }}>
                  {carregandoSeguir ? "..." : jaSigo ? "Seguindo" : "Seguir"}
                </button>
                <button onClick={enviarMensagem} disabled={enviandoMensagem}
                  style={{ ...estiloBotaoPrimario, opacity: enviandoMensagem ? 0.6 : 1 }}>
                  <IconeMensagem /> Mensagem
                </button>
              </>
            )}
          </div>

          {isAdmin && !isProprioPerfil && (
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button onClick={toggleVerificado} style={{ padding: "5px 14px", borderRadius: "20px", fontSize: "12px", border: "1px solid #1D9BF0", background: verificado ? "#1D9BF0" : "transparent", color: verificado ? "#fff" : "#1D9BF0", cursor: "pointer", fontFamily: "var(--fonte-corpo)" }}>
                {verificado ? "✓ Verificado — Remover selo" : "Verificar usuário"}
              </button>
              <button onClick={toggleBanir} disabled={processandoConta}
                style={{ padding: "5px 14px", borderRadius: "20px", fontSize: "12px", border: "1px solid #cc0000", background: banido ? "#cc0000" : "transparent", color: banido ? "#fff" : "#cc0000", cursor: processandoConta ? "not-allowed" : "pointer", opacity: processandoConta ? 0.6 : 1, fontFamily: "var(--fonte-corpo)" }}>
                {processandoConta ? "..." : banido ? "🚫 Banido — Desbanir" : "Banir usuário"}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* ── EDITAR PERFIL (inclui foto e exclusão de conta) ── */}
      {isProprioPerfil && editandoRedes && (
        <div style={{ margin: "8px 0 28px", background: "#fff", border: "1px solid #e2ddd2", borderRadius: "14px", padding: "22px", maxWidth: "520px" }}>
          <h2 style={{ fontFamily: "var(--fonte-titulo)", fontSize: "26px", fontWeight: 600, margin: "0 0 18px", color: "#1a1a1a" }}>Editar perfil</h2>

          <div style={{ marginBottom: "20px" }}>
            <span style={estiloRotulo}>Foto de perfil</span>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              <button onClick={() => inputFotoRef.current?.click()} disabled={enviandoFoto}
                style={{ ...estiloBotaoSecundario, height: "42px", fontSize: "15px", cursor: enviandoFoto ? "wait" : "pointer", opacity: enviandoFoto ? 0.6 : 1 }}>
                <IconeCamera tamanho={18} /> {enviandoFoto ? "Enviando..." : "Trocar foto"}
              </button>
              {fotoCustom && !enviandoFoto && (
                <button onClick={removerFotoPerfil} style={{ ...estiloBotaoSecundario, height: "42px", fontSize: "15px", color: "#555" }}>
                  Remover foto
                </button>
              )}
            </div>
          </div>

          <div style={{ marginBottom: "18px" }}>
            <label style={estiloRotulo}>Nome de exibição</label>
            <input
              type="text"
              value={nomeTemp}
              onChange={e => setNomeTemp(e.target.value.slice(0, 40))}
              placeholder={usuarioLogado?.displayName || "Seu nome"}
              style={estiloCampo}
            />
            <p style={{ fontSize: "13px", color: nomeTemp.length >= 40 ? "#c0392b" : "#888", textAlign: "right", margin: "4px 0 0" }}>
              {nomeTemp.length}/40 · deixe em branco para usar o nome do Google
            </p>
            {Date.now() - nomeAlteradoEm < 24 * 60 * 60 * 1000 && (
              <p style={{ fontSize: "13px", color: "#c0392b", margin: "4px 0 0" }}>
                Nome já alterado hoje. Poderá trocar novamente em {Math.ceil((24 * 60 * 60 * 1000 - (Date.now() - nomeAlteradoEm)) / (60 * 60 * 1000))}h.
              </p>
            )}
          </div>

          <div style={{ marginBottom: "18px" }}>
            <label style={estiloRotulo}>Bio</label>
            <textarea
              value={bioTemp}
              onChange={e => setBioTemp(e.target.value.slice(0, 200))}
              placeholder="Conte um pouco sobre você..."
              rows={3}
              style={{ ...estiloCampo, resize: "vertical" }}
            />
            <p style={{ fontSize: "13px", color: bioTemp.length >= 200 ? "#c0392b" : "#888", textAlign: "right", margin: "4px 0 0" }}>
              {bioTemp.length}/200
            </p>
          </div>

          {[
            { chave: "instagram", label: "Instagram", placeholder: "@seunome" },
            { chave: "tiktok", label: "TikTok", placeholder: "@seunome" },
            { chave: "x", label: "X (Twitter)", placeholder: "@seunome" },
            { chave: "site", label: "Site", placeholder: "seusite.com.br" },
          ].map(({ chave, label, placeholder }) => (
            <div key={chave} style={{ marginBottom: "14px" }}>
              <label style={estiloRotulo}>{label}</label>
              <input type="text" value={redesTemp[chave]}
                onChange={e => setRedesTemp(prev => ({ ...prev, [chave]: e.target.value }))}
                placeholder={placeholder}
                style={estiloCampo}
              />
            </div>
          ))}

          <div style={{ display: "flex", gap: "10px", marginTop: "8px" }}>
            <button onClick={salvarRedesSociais} style={{ ...estiloBotaoPrimario, height: "46px", fontSize: "16px" }}>Salvar</button>
            <button onClick={() => setEditandoRedes(false)} style={{ ...estiloBotaoSecundario, height: "46px", fontSize: "16px" }}>Cancelar</button>
          </div>

          {/* Exclusão de conta: fica só aqui dentro, longe da página principal */}
          <div style={{ marginTop: "32px", paddingTop: "20px", borderTop: "1px solid #eee" }}>
            <p style={{ fontSize: "16px", fontWeight: 700, color: "#cc0000", margin: "0 0 6px" }}>Excluir minha conta</p>
            <p style={{ fontSize: "14px", color: "#666", margin: "0 0 14px", lineHeight: 1.5 }}>
              Deletar sua conta apaga permanentemente suas avaliações, impressões, fotos da visão da plateia, participação no ranking do jogo, listas ("já vi", "quero ver", top 5), conexões de seguir e mensagens. Essa ação não pode ser desfeita.
            </p>
            <button onClick={deletarPropriaConta} disabled={processandoConta}
              style={{ background: "transparent", color: "#cc0000", border: "1px solid #cc0000", borderRadius: "8px", padding: "10px 20px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", fontWeight: 600, cursor: processandoConta ? "not-allowed" : "pointer", opacity: processandoConta ? 0.6 : 1 }}>
              {processandoConta ? "Processando..." : "Deletar minha conta"}
            </button>
          </div>
        </div>
      )}
        {/* Preview do card gerado — o compartilhamento acontece aqui, num toque limpo */}
        {cardPronto && (
          <div
            onClick={fecharPreviewCard}
            style={{
              position: "fixed", inset: 0, background: "rgba(0,0,0,0.88)",
              zIndex: 9999, display: "flex", flexDirection: "column",
              alignItems: "center", justifyContent: "center", padding: "20px", gap: "16px",
            }}
          >
            <img
              src={cardPronto.url}
              alt="Card do perfil"
              onClick={(e) => e.stopPropagation()}
              style={{ maxWidth: "100%", maxHeight: "62vh", borderRadius: "8px", boxShadow: "0 4px 24px rgba(0,0,0,0.5)" }}
            />
            <div
              onClick={(e) => e.stopPropagation()}
              style={{ display: "flex", gap: "10px", flexWrap: "wrap", justifyContent: "center" }}
            >
              {typeof navigator !== "undefined" && navigator.canShare && navigator.canShare({ files: [cardPronto.arquivo] }) && (
                <button onClick={compartilharCardPronto}
                  style={{ padding: "12px 22px", background: "#F5C518", color: "#1a1a1a", border: "none", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", fontWeight: "600", cursor: "pointer" }}>
                  📤 Compartilhar
                </button>
              )}
              <button onClick={baixarCardPronto}
                style={{ padding: "12px 22px", background: "transparent", color: "#fff", border: "1px solid #fff", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", fontWeight: "600", cursor: "pointer" }}>
                ⬇️ Baixar
              </button>
              <button onClick={fecharPreviewCard}
                style={{ padding: "12px 22px", background: "transparent", color: "#aaa", border: "1px solid #555", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", cursor: "pointer" }}>
                Fechar
              </button>
            </div>
          </div>
        )}

        {/* Card oculto para exportação — proporção Stories (9:16) */}
        <div id="card-perfil-exportar" style={{
          display: "none",
          position: "fixed", top: "-9999px", left: "-9999px",
          width: "400px",
          height: "711px",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#1a1a1a",
          fontFamily: "var(--fonte-corpo)",
          gap: "0",
        }}>
          {/* Logo */}
          <img
           src={logoCard}
            alt="MCDb"
            crossOrigin="anonymous"
            style={{ width: "120px", marginBottom: "40px" }}
          />

          {/* Foto de perfil */}
          {fotoPerfil && (
            <img
              src={fotoPerfil}
              alt={nomePerfil}
              crossOrigin="anonymous"
              style={{ width: "100px", height: "100px", borderRadius: "50%", border: "4px solid #F5C518", objectFit: "cover", marginBottom: "20px" }}
            />
          )}

          {/* Nome */}
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
            <p style={{ fontSize: "26px", fontWeight: "700", color: "#fff", margin: 0 }}>
              {nomePerfil || "Usuário"}
            </p>
            {verificado && (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="12" fill="#1D9BF0" />
                <path d="M7 13l3 3 7-7" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </div>

          {/* Média */}
          {mediaVotos && (
            <div style={{ textAlign: "center", margin: "0 0 48px" }}>
              <p style={{ fontSize: "24px", color: "#F5C518", margin: 0, fontWeight: "700" }}>
                ★ {mediaVotos} <span style={{ color: "#888", fontWeight: "400", fontSize: "16px" }}>/ 5</span>
              </p>
              <p style={{ fontSize: "13px", color: "#999", margin: "6px 0 0", fontWeight: "400" }}>
                nota média · {votos.length} {votos.length === 1 ? "musical avaliado" : "musicais avaliados"}
              </p>
            </div>
          )}

          {/* ME SIGA + área de link */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "16px" }}>
            <p style={{ fontSize: "19px", fontWeight: "700", color: "#F5C518", letterSpacing: "3px", textTransform: "uppercase", margin: 0 }}>
              ME SIGA
            </p>
            {/* Área reservada para o selo de link do Instagram */}
            <div style={{
              width: "180px",
              height: "48px",
              borderRadius: "24px",
              border: "2px dashed #444",
              background: "#222",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
            }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#555" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
              </svg>
              <span style={{ fontSize: "13px", color: "#555" }}>adicionar link</span>
            </div>
          </div>
        </div>

        {mostrarSeguidores && (
          <div style={{ marginTop: "16px", padding: "16px", border: "1px solid #e8e8e4", borderRadius: "8px", background: "#fafafa" }}>
            <p style={{ fontSize: "13px", fontWeight: "600", marginBottom: "12px", color: "#333" }}>Seguidores ({seguidores.length})</p>
            {seguidores.length === 0
              ? <p style={{ fontSize: "13px", color: "#888" }}>Nenhum seguidor ainda.</p>
              : <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>{seguidores.map(cardUsuario)}</div>
            }
          </div>
        )}

        {mostrarSeguindo && (
          <div style={{ marginTop: "16px", padding: "16px", border: "1px solid #e8e8e4", borderRadius: "8px", background: "#fafafa" }}>
            <p style={{ fontSize: "13px", fontWeight: "600", marginBottom: "12px", color: "#333" }}>Seguindo ({seguindo.length})</p>
            {seguindo.length === 0
              ? <p style={{ fontSize: "13px", color: "#888" }}>Nao esta seguindo ninguem ainda.</p>
              : <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>{seguindo.map(cardUsuario)}</div>
            }
          </div>
        )}

      {/* SEU MCDb 2026 (só no próprio perfil) */}
      {isProprioPerfil && (
        <button onClick={() => navigate("/seu-mcdb")}
          style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "16px", width: "100%", margin: "32px 0 0", padding: "20px 24px", border: "none", borderRadius: "20px", background: "#0a2c59", color: "#fff", fontFamily: "var(--fonte-corpo)", cursor: "pointer", textAlign: "left", boxSizing: "border-box" }}>
          <span style={{ display: "flex", flexDirection: "column", gap: "6px", minWidth: 0 }}>
            <span style={{ fontFamily: "var(--fonte-titulo)", fontSize: "28px", fontWeight: 600, lineHeight: 1.1, color: DOURADO }}>Seu MCDb 2026</span>
            <span style={{ fontSize: "17px", lineHeight: 1.4, color: "#d6deeb" }}>Veja quantos musicais você viu este ano e monte o seu Top 5 para os Stories</span>
          </span>
          <span aria-hidden="true" style={{ flex: "none", width: "48px", height: "48px", borderRadius: "50%", background: DOURADO, color: "#1a1a1a", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "24px", fontWeight: 700 }}>→</span>
        </button>
      )}

      {/* TOP 5 */}
      <div id="top5" style={{ margin: "40px 0", background: "#1a1a1a", borderRadius: "20px", padding: "clamp(18px, 3vw, 26px)" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: "16px", marginBottom: "20px" }}>
          <h2 style={{ fontFamily: "var(--fonte-titulo)", fontSize: "30px", fontWeight: 600, color: DOURADO, margin: 0 }}>Meu Top 5</h2>
          {isProprioPerfil && !editandoTop3 && (
            <button onClick={() => { setTop3Selecionado(top3.map(t => t.musicalId)); setEditandoTop3(true) }}
              style={{ background: "none", border: "none", fontSize: "16px", color: "#d9d4c7", cursor: "pointer", padding: 0, fontFamily: "var(--fonte-corpo)", textDecoration: "underline" }}>
              Editar
            </button>
          )}
        </div>
        {editandoTop3 ? (
          <div>
            <div style={{ display: "flex", gap: "8px", marginBottom: "16px", flexWrap: "wrap" }}>
              {[0, 1, 2, 3, 4].map(pos => {
                const id = top3Selecionado[pos]
                const m = id ? musicais[id] : null
                return (
                  <div key={pos} style={{ flex: "1 1 140px", background: "#2a2a2a", border: "2px solid #F5C518", borderRadius: "8px", padding: "8px", minHeight: "60px", display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ background: "#F5C518", color: "#1a1a1a", borderRadius: "50%", width: "20px", height: "20px", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "11px", fontWeight: "700", flexShrink: 0 }}>{pos + 1}</span>
                    {m ? (
                      <>
                        <span style={{ fontSize: "12px", color: "#fff", flex: 1, lineHeight: "1.3" }}>{m.titulo}</span>
                        <button onClick={() => setTop3Selecionado(prev => prev.filter((_, i) => i !== pos))} style={{ background: "none", border: "none", color: "#888", cursor: "pointer", fontSize: "14px", padding: 0, flexShrink: 0 }}>✕</button>
                      </>
                    ) : (
                      <span style={{ fontSize: "12px", color: "#555", fontStyle: "italic" }}>vazio</span>
                    )}
                  </div>
                )
              })}
            </div>
            <p style={{ fontSize: "13px", color: "#888", marginBottom: "12px" }}>Selecione até 5 musicais favoritos ({top3Selecionado.length}/5)</p>
            <input type="text" placeholder="Buscar musical..." value={buscaTop3} onChange={e => setBuscaTop3(e.target.value)}
              style={{ width: "100%", padding: "10px 14px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", marginBottom: "12px" }}
            />
            <div style={{ maxHeight: "300px", overflowY: "auto", border: "1px solid #333", borderRadius: "8px", marginBottom: "16px" }}>
              {musicaisFiltradosTop3.map(m => (
                <div key={m.id} onClick={() => toggleTop3(m.id)}
                  style={{ display: "flex", alignItems: "center", gap: "12px", padding: "10px 14px", cursor: "pointer", background: top3Selecionado.includes(m.id) ? "#2a2a1a" : "#222", borderBottom: "1px solid #333" }}
                >
                  {m.capa
                    ? <img src={m.capa} alt={m.titulo} style={{ width: "32px", height: "44px", objectFit: "cover", borderRadius: "3px", flexShrink: 0 }} />
                    : <div style={{ width: "32px", height: "44px", background: "#333", borderRadius: "3px", flexShrink: 0 }} />
                  }
                  <div style={{ flex: 1 }}>
                    <p style={{ fontSize: "14px", fontWeight: "500", color: "#fff" }}>{m.titulo}</p>
                    <p style={{ fontSize: "12px", color: "#666" }}>{m.direcao || "—"}</p>
                  </div>
                  {top3Selecionado.includes(m.id) && (
                    <span style={{ background: "#F5C518", color: "#1a1a1a", borderRadius: "50%", width: "20px", height: "20px", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: "11px", fontWeight: "700" }}>
                      {top3Selecionado.indexOf(m.id) + 1}
                    </span>
                  )}
                </div>
              ))}
            </div>
            <div style={{ display: "flex", gap: "12px" }}>
              <button className="btn-comentar" onClick={salvarTop3}>Salvar</button>
              <button className="btn-sair" onClick={() => { setEditandoTop3(false); setBuscaTop3("") }}>Cancelar</button>
            </div>
          </div>
        ) : top3.length === 0 ? (
          <p style={{ fontSize: "16px", color: "#aaa", fontStyle: "italic", margin: 0 }}>
            {isProprioPerfil ? "Clique em editar para escolher seus 5 musicais favoritos." : "Nenhum favorito definido ainda."}
          </p>
        ) : (
          <div className="top5-grid">
            {top3.map((item, i) => {
              const capa = musicais[item.musicalId]?.capa || item.capa
              return (
                <a key={item.id} href={"/musical/" + item.musicalId}
                  style={{ textDecoration: "none", color: "#fff", display: "flex", flexDirection: "column", minWidth: 0 }}>
                  <div style={{ position: "relative", width: "100%", aspectRatio: "2/3", borderRadius: "10px", overflow: "hidden", border: `3px solid ${DOURADO}`, background: "#333", boxSizing: "border-box" }}>
                    {capa
                      ? <img src={capa} alt={item.titulo} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                      : <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: DOURADO, fontSize: "14px", padding: "8px", textAlign: "center", boxSizing: "border-box" }}>{item.titulo}</div>
                    }
                    <span style={{ position: "absolute", top: "8px", left: "8px", width: "32px", height: "32px", borderRadius: "50%", background: DOURADO, color: "#1a1a1a", fontFamily: "var(--fonte-titulo)", fontWeight: 700, fontSize: "17px", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      {i + 1}
                    </span>
                  </div>
                  <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "17px", fontWeight: 500, lineHeight: 1.2, color: "#fff", margin: "10px 0 3px" }}>{item.titulo}</p>
                  <p style={{ fontSize: "14px", color: "#c7c1b3", margin: 0 }}>Dir. {item.direcao || "—"}</p>
                </a>
              )
            })}
          </div>
        )}

      </div>

      {/* ABAS — deslizáveis no mobile; a aba clicada é centralizada na tela */}
      <nav aria-label="Seções do perfil" style={{ display: "flex", gap: "4px", borderBottom: "2px solid #ddd7ca", marginBottom: "20px", overflowX: "auto", overflowY: "hidden", flexWrap: "nowrap", WebkitOverflowScrolling: "touch", scrollbarWidth: "none" }}>
        {[
          { id: "avaliacoes", label: "Avaliações", total: votos.length },
          { id: "impressoes", label: "Impressões", total: impressoes.length },
          { id: "sessoes", label: "Ingressos", total: totalIngressos },
          ...(reacoesPublicas || isProprioPerfil ? [{ id: "reacoes", label: "Recomendados", total: reacoesUsuario.gostei.length }] : []),
          { id: "vistos", label: "Já vi / Não vi", total: null },
          { id: "listas", label: "Listas", total: listas.length },
        ].map(tab => {
          const ativa = tabAtiva === tab.id
          return (
            <button key={tab.id} style={estiloAba(ativa)}
              onClick={(e) => {
                setTabAtiva(tab.id)
                e.currentTarget.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" })
              }}>
              {tab.label}
              {tab.total !== null && <span style={estiloPilula(ativa)}>{tab.total}</span>}
            </button>
          )
        })}
      </nav>

      {/* TABS */}
      {tabAtiva === "avaliacoes" && (
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "16px", flexWrap: "wrap" }}>
            {isProprioPerfil && (
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "16px", color: "#555" }}><IconeCadeado /> Suas avaliações são privadas. Só aparecem para os outros as notas das impressões que você publicar.</span>
              </div>
            )}
          </div>
          {isProprioPerfil ? (
            votos.length === 0 ? (
              <div style={{ textAlign: "center", padding: "40px 0" }}>
                <p style={{ fontSize: "32px", marginBottom: "8px" }}>⭐</p>
                <p style={{ fontSize: "16px", fontWeight: "600", marginBottom: "4px" }}>Você ainda não avaliou nenhum musical</p>
                <p style={{ fontSize: "14px", color: "#888", marginBottom: "16px" }}>Suas notas ficam guardadas aqui, só pra você.</p>
                <a href="/" style={{ color: "#b8960a", fontWeight: "600", textDecoration: "none" }}>Explorar musicais →</a>
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: "16px" }}>
                {votos.map(voto => {
                  const musical = musicais[voto.musicalId]
                  if (!musical) return null
                  return (
                    <CardMusical
                      key={voto.musicalId}
                      musical={musical}
                      dropdownAberto={dropdownCardAberto === musical.id}
                      metaExtra={<p style={{ fontSize: "12px", color: "#b8960a", fontWeight: "700", margin: 0 }}>★ {voto.estrelas}</p>}
                      {...cardProps}
                    />
                  )
                })}
              </div>
            )
          ) : (
            <p className="login-aviso">As avaliações deste usuário são privadas.</p>
          )}
        </div>
      )}

      {tabAtiva === "reacoes" && (
        <div>
          {isProprioPerfil && (
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "20px", padding: "12px 16px", background: "#f5f5f0", border: "1px solid #e8e8e4", borderRadius: "8px" }}>
              <span style={{ fontSize: "13px", color: "#555", flex: 1 }}>
                {reacoesPublicas ? "Suas recomendações são visíveis no seu perfil público." : "Suas recomendações estão ocultas para outros visitantes."}
              </span>
              <button onClick={toggleReacoesPublicas} style={{ padding: "5px 14px", borderRadius: "20px", fontSize: "12px", fontFamily: "var(--fonte-corpo)", border: "1px solid #e8e8e4", background: reacoesPublicas ? "#F5C518" : "transparent", color: reacoesPublicas ? "#1a1a1a" : "#888", cursor: "pointer", fontWeight: "600", whiteSpace: "nowrap" }}>
                {reacoesPublicas ? "🌐 Públicas" : "🔒 Ocultas"}
              </button>
            </div>
          )}
        <div>
          <div>
            <h3 style={{ fontSize: "14px", fontWeight: "700", color: "#b8960a", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "14px" }}>
              👍 Recomendados ({reacoesUsuario.gostei.length})
            </h3>
            {reacoesUsuario.gostei.length === 0
              ? <p style={{ fontSize: "13px", color: "#888", fontStyle: "italic" }}>Nenhum ainda.</p>
              : <>
                  <ol style={{ margin: 0, padding: "0 0 0 18px", display: "flex", flexDirection: "column", gap: "8px" }}>
                    {(verMaisGostei ? reacoesUsuario.gostei : reacoesUsuario.gostei.slice(0, 10)).map(item => (
                      <li key={item.musicalId}>
                        <a href={"/musical/" + item.musicalId} style={{ fontSize: "14px", color: "#1a1a1a", textDecoration: "none", lineHeight: "1.4" }}
                          onMouseOver={e => e.currentTarget.style.color = "#b8960a"}
                          onMouseOut={e => e.currentTarget.style.color = "#1a1a1a"}>
                          {item.titulo || item.musicalId}
                        </a>
                      </li>
                    ))}
                  </ol>
                  {reacoesUsuario.gostei.length > 10 && (
                    <button onClick={() => setVerMaisGostei(p => !p)} style={{ marginTop: "12px", background: "none", border: "none", color: "#b8960a", fontSize: "13px", cursor: "pointer", padding: 0, fontFamily: "var(--fonte-corpo)", textDecoration: "underline" }}>
                      {verMaisGostei ? "Ver menos" : `Ver mais ${reacoesUsuario.gostei.length - 10} musicais`}
                    </button>
                  )}
                </>
            }
          </div>
          </div>
        </div>
      )}

      {/* JÁ VI / NÃO VI — uma aba só, com filtro no topo */}
      {tabAtiva === "vistos" && (
        <div>
          <div style={{ display: "flex", gap: "8px", marginBottom: "20px", flexWrap: "wrap" }}>
            {[
              { id: "ja-vi", label: `Já vi (${jaVi.length})`, mostrar: true },
              { id: "sem-avaliacao", label: `Ainda não avaliei (${jaViSemAvaliacao.length})`, mostrar: isProprioPerfil && jaVi.length > 0 },
              { id: "nao-vi", label: `Não vi (${queroVer.length})`, mostrar: true },
            ].filter(f => f.mostrar).map(f => {
              const ativo = filtroVistos === f.id
              const desativado = f.id === "sem-avaliacao" && jaViSemAvaliacao.length === 0
              return (
                <button key={f.id} onClick={() => setFiltroVistos(f.id)} disabled={desativado} style={estiloFiltro(ativo, desativado)}>
                  {f.label}
                </button>
              )
            })}
          </div>

          {filtroVistos === "nao-vi" ? (
            queroVer.length === 0 ? (
              <p className="login-aviso">{isProprioPerfil ? <span><span style={{ fontSize: "20px" }}>🍿</span><br />Sua lista de desejos está vazia.<br /><a href="/" style={{ color: "#b8960a", fontWeight: "600", textDecoration: "none" }}>Descobrir musicais →</a></span> : "Este usuário ainda não tem musicais na lista."}</p>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: "16px" }}>
                {queroVer.map(item => {
                  const m = musicalDoItem(item)
                  return (
                    <CardMusical
                      key={item.id}
                      musical={m}
                      dropdownAberto={dropdownCardAberto === m.id}
                      metaExtra={<p style={{ fontSize: "12px", color: "#888", margin: 0 }}>Direção: {m.direcao || "—"}</p>}
                      {...cardProps}
                    />
                  )
                })}
              </div>
            )
          ) : (
            jaViExibidos.length === 0 ? (
              <p className="login-aviso">
                {isProprioPerfil
                  ? (filtroVistos === "sem-avaliacao"
                      ? "Você já avaliou tudo que marcou como visto! 🎉"
                      : <span><span style={{ fontSize: "20px" }}>🎭</span><br />Você ainda não marcou nenhum musical como visto.<br /><a href="/" style={{ color: "#b8960a", fontWeight: "600", textDecoration: "none" }}>Explorar musicais →</a></span>)
                  : "Este usuário ainda não marcou nenhum musical como visto."}
              </p>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: "16px" }}>
                {jaViExibidos.map(item => {
                  const m = musicalDoItem(item)
                  const sessoes = sessoesPorMusical[item.musicalId] || []
                  const sessoesVisiveis = isProprioPerfil ? sessoes : sessoes.filter(s => s.publico)
                  const temSessoes = sessoesVisiveis.length > 0
                  return (
                    <CardMusical
                      key={item.id}
                      musical={m}
                      dropdownAberto={dropdownCardAberto === m.id}
                      metaExtra={
                        temSessoes
                          ? <p style={{ fontSize: "12px", color: "#888", margin: 0 }}>📅 {sessoesVisiveis.length} {sessoesVisiveis.length === 1 ? "sessão" : "sessões"}</p>
                          : <p style={{ fontSize: "12px", color: "#888", margin: 0 }}>Direção: {m.direcao || "—"}</p>
                      }
                      {...cardProps}
                    />
                  )
                })}
              </div>
            )
          )}
        </div>
      )}

      {tabAtiva === "impressoes" && (
        <AbaImpressoes
          impressoes={impressoes}
          setImpressoes={setImpressoes}
          musicais={musicais}
          votos={votos}
          isProprioPerfil={isProprioPerfil}
          isAdmin={isAdmin}
          usuarioLogado={usuarioLogado}
          donoId={userId}
          nomeDono={nomePerfil}
          mostrarToast={mostrarToast}
        />
      )}

      {/* LISTAS PERSONALIZADAS (do dono do perfil) */}
      {tabAtiva === "listas" && (
        <div>
          {(() => {
            const listasVisiveis = isProprioPerfil ? listas : listas.filter(l => l.publica !== false)
            return listasVisiveis.length === 0 ? (
            <p className="login-aviso">
              {isProprioPerfil
                ? 'Você ainda não criou nenhuma lista. Use o botão "+ Listas" nos cartazes para criar.'
                : listas.length > 0 ? 'Este usuário não tem listas públicas.' : 'Este usuário ainda não criou nenhuma lista.'}
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
              {listasVisiveis.map(lista => (
                <div key={lista.id} style={{ border: "1px solid #e8e8e4", borderRadius: "12px", overflow: "hidden" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "12px", padding: "14px 16px", background: "#f9f9f9", borderBottom: lista.itens.length > 0 ? "1px solid #e8e8e4" : "none" }}>
                    {isProprioPerfil && editandoListaId === lista.id ? (
                      <div style={{ display: "flex", gap: "8px", flex: 1 }}>
                        <input
                          autoFocus
                          type="text"
                          value={editandoListaNome}
                          onChange={e => setEditandoListaNome(e.target.value)}
                          onKeyDown={async e => {
                            if (e.key === "Enter") {
                              const nome = editandoListaNome.trim()
                              if (!nome) return
                              await setDoc(doc(db, "usuarios", userId, "listas", lista.id), { nome }, { merge: true })
                              setListas(prev => prev.map(l => l.id === lista.id ? { ...l, nome } : l))
                              setEditandoListaId(null)
                            }
                            if (e.key === "Escape") setEditandoListaId(null)
                          }}
                          style={{ flex: 1, padding: "6px 10px", border: "1px solid #F5C518", borderRadius: "6px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", fontWeight: "600", outline: "none" }}
                        />
                        <button
                          onClick={async () => {
                            const nome = editandoListaNome.trim()
                            if (!nome) return
                            await setDoc(doc(db, "usuarios", userId, "listas", lista.id), { nome }, { merge: true })
                            setListas(prev => prev.map(l => l.id === lista.id ? { ...l, nome } : l))
                            setEditandoListaId(null)
                          }}
                          style={{ background: "#F5C518", border: "none", borderRadius: "6px", padding: "6px 14px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", fontWeight: "600", cursor: "pointer" }}>
                          Salvar
                        </button>
                        <button onClick={() => setEditandoListaId(null)} style={{ background: "none", border: "1px solid #ddd", borderRadius: "6px", padding: "6px 12px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", cursor: "pointer", color: "#888" }}>Cancelar</button>
                      </div>
                    ) : (
                      <>
                        <div style={{ flex: 1 }}>
                          <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "17px", fontWeight: "700", margin: 0, color: "#1a1a1a" }}>{lista.nome}</p>
                          <p style={{ fontSize: "12px", color: "#888", margin: "2px 0 0" }}>{lista.itens.length} {lista.itens.length === 1 ? "musical" : "musicais"}</p>
                        </div>
                        {isProprioPerfil && (
                          <div style={{ display: "flex", gap: "6px" }}>
                            <button
                              onClick={async () => {
                                const nova = lista.publica === false ? true : false
                                await setDoc(doc(db, "usuarios", userId, "listas", lista.id), { publica: nova }, { merge: true })
                                setListas(prev => prev.map(l => l.id === lista.id ? { ...l, publica: nova } : l))
                              }}
                              style={{ background: "none", border: "1px solid #e8e8e4", borderRadius: "6px", padding: "5px 10px", fontFamily: "var(--fonte-corpo)", fontSize: "12px", color: lista.publica === false ? "#888" : "#5a9e6f", cursor: "pointer" }}>
                              {lista.publica === false ? "🔒 Privada" : "🌐 Pública"}
                            </button>
                            <button
                              onClick={() => { setEditandoListaId(lista.id); setEditandoListaNome(lista.nome) }}
                              style={{ background: "none", border: "1px solid #e8e8e4", borderRadius: "6px", padding: "5px 10px", fontFamily: "var(--fonte-corpo)", fontSize: "12px", color: "#888", cursor: "pointer" }}>
                              ✏️ Renomear
                            </button>
                            <button
                              onClick={async () => {
                                if (!window.confirm(`Deletar a lista "${lista.nome}"? Os musicais não serão apagados.`)) return
                                for (const item of lista.itens) {
                                  await deleteDoc(doc(db, "usuarios", userId, "listas", lista.id, "itens", item.id))
                                }
                                await deleteDoc(doc(db, "usuarios", userId, "listas", lista.id))
                                setListas(prev => prev.filter(l => l.id !== lista.id))
                                setMinhasListas(prev => prev.filter(l => l.id !== lista.id))
                              }}
                              style={{ background: "none", border: "1px solid #f0c0c0", borderRadius: "6px", padding: "5px 10px", fontFamily: "var(--fonte-corpo)", fontSize: "12px", color: "#cc0000", cursor: "pointer" }}>
                              🗑 Deletar
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {lista.itens.length === 0 ? (
                    <p style={{ fontSize: "13px", color: "#aaa", padding: "16px", fontStyle: "italic" }}>Nenhum musical nesta lista ainda.</p>
                  ) : (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: "12px", padding: "16px" }}>
                      {lista.itens.map(item => {
                        const m = musicalDoItem(item)
                        return (
                          <CardMusical
                            key={item.id}
                            musical={m}
                            dropdownAberto={dropdownCardAberto === m.id}
                            esconderDirecao
                            {...cardProps}
                          />
                        )
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )
          })()}
        </div>
      )}

      {tabAtiva === "sessoes" && (() => {
        const hoje = hojeSP()
        const ingressos = []
        Object.entries(sessoesPorMusical).forEach(([mid, sessoes]) => {
          const visiveis = isProprioPerfil ? sessoes : sessoes.filter(s => s.publico)
          if (visiveis.length === 0) return
          const m = musicais[mid]
          const teatros = teatrosDoMusical(m)
          const teatroUnico = teatros.length === 1 ? teatros[0] : ""
          // "Sua Nª vez" conta só as sessões que este visitante pode ver
          const numeros = numerarSessoes(visiveis, hoje)
          visiveis.forEach(s => ingressos.push({
            ...s,
            mid,
            tituloExibido: m?.titulo || s.titulo || "",
            teatroExibido: s.teatro || teatroUnico,
            vez: numeros[s.id],
          }))
        })

        if (ingressos.length === 0) return (
          <p className="login-aviso">
            {isProprioPerfil
              ? "Você ainda não registrou nenhuma sessão. Na página de um musical que você já viu, toque no ingresso em \"Suas sessões\"."
              : "Este usuário não tem ingressos públicos."}
          </p>
        )

        // Mais recentes primeiro, agrupados por ano
        ingressos.sort((a, b) => ((a.data + (a.horario || "")) > (b.data + (b.horario || "")) ? -1 : 1))
        const porAno = []
        ingressos.forEach(s => {
          const ano = (s.data || "").slice(0, 4) || "Sem data"
          const grupo = porAno.find(g => g.ano === ano)
          if (grupo) grupo.itens.push(s)
          else porAno.push({ ano, itens: [s] })
        })

        return (
          <div>
            {porAno.map(grupo => (
              <section key={grupo.ano} style={{ marginBottom: "32px" }}>
                <h2 style={{ fontFamily: "var(--fonte-titulo)", fontSize: "32px", fontWeight: 600, color: "var(--cor-titulo)", margin: "0 0 14px", lineHeight: 1.1 }}>
                  {grupo.ano}
                  <span style={{ fontFamily: "var(--fonte-corpo)", fontSize: "16px", fontWeight: 400, color: "#777", marginLeft: "12px" }}>
                    {grupo.itens.length} {grupo.itens.length === 1 ? "ingresso" : "ingressos"}
                  </span>
                </h2>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 340px), 1fr))", gap: "18px" }}>
                  {grupo.itens.map(s => (
                    <a key={s.id} href={"/musical/" + s.mid} style={{ display: "block", height: "100%", textDecoration: "none", color: "inherit" }}>
                      <Ingresso
                        titulo={s.tituloExibido}
                        teatro={s.teatroExibido}
                        data={s.data}
                        horario={s.horario}
                        assento={s.assento}
                        vez={s.vez}
                        emBreve={s.data > hoje}
                        privado={isProprioPerfil && !s.publico}
                        preencher
                      />
                    </a>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )
      })()}

    </main>
  )
}

export default Perfil
