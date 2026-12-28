import { Helmet } from "react-helmet-async"
import { useEffect, useState, useRef } from "react"
import { doc, getDoc, setDoc, updateDoc, collection, addDoc, getDocs, deleteDoc, increment, serverTimestamp, runTransaction } from "firebase/firestore"
import { db, auth } from "../firebase"
import { useParams, useNavigate } from "react-router-dom"
import { onAuthStateChanged } from "firebase/auth"
import ReportarErro from "../components/ReportarErro"
import PainelDebugAdmin from "../components/PainelDebugAdmin"
import html2canvas from "html2canvas"
import logoCartao from "../assets/mcdb-logo-card.png"
import { Link } from "react-router-dom";
import { encontrarTeatroPorNome, teatros as TEATROS_CADASTRADOS } from "../data/teatros";
import { dataDeHojeSP, dataCurta, limparTemporadas, situacaoTemporada, ehUltimasSessoes, temporadasVisiveis } from "../cartaz";
import { ehAdmin } from "../admins";
import ModalContribuir, { registrarAvaliacao } from "../components/ModalContribuir";
import { ESSENCIAIS, ESSENCIAL_CAMPO, COMPLEMENTARES, TIPOS_OBRA, montarEquipeDeStrings, extrairIdYoutube, rotuloAlbum, premiosDeDocumento, lerMusicas, NOMES_ATOS, rotuloMusica, lerDuracao, formatarDuracao } from "../musicalSchema";
import MinhasImpressoes from "../components/MinhasImpressoes";
import { sincronizarNota } from "../impressoes";
import { temPersonagens, ElencoComPersonagens, CampoPersonagens } from "../components/Elenco";
import CampoDuracao from "../components/CampoDuracao";
import Ingresso, { BotaoIngressos, hojeSP, numerarSessoes, teatrosDoMusical, formatarDataIngresso } from "../components/Ingresso";

function nomesClicaveis(texto) {
  if (!texto) return null
  return texto.split(",").map((nome, i, arr) => (
    <span key={i}>
      <Link
        to={"/pessoa/" + encodeURIComponent(nome.trim())}
        style={{ color: "#444", borderBottom: "1px dotted #aaa", textDecoration: "none" }}
      >
        {nome.trim()}
      </Link>
      {i < arr.length - 1 ? ", " : ""}
    </span>
  ))
}
function otimizarImagem(url, largura) {
  if (!url) return url;
  url = url.replace("https://pub-c2de81da01f44e4aa685a9b28614c01d.r2.dev", "https://img.musicalcast.com.br");
  // Imagens do Cloudflare R2: já geramos duas versões (-800 e -400).
  // Escolhemos a menor quando a largura pedida for pequena; senão, a grande.
  if (url.includes("-800.webp") || url.includes("-400.webp")) {
    const querPequena = largura <= 400;
    return url
      .replace("-800.webp", querPequena ? "-400.webp" : "-800.webp")
      .replace("-400.webp", querPequena ? "-400.webp" : "-800.webp");
  }
  // Imagens do Cloudinary: otimização por transformação na URL.
  if (url.includes("/upload/")) {
    return url.replace("/upload/", `/upload/w_${largura},c_limit,q_auto,f_auto/`);
  }
  // Qualquer outra fonte (Postimages, links soltos): usa como está.
  return url;
}

// ESSENCIAIS, ESSENCIAL_CAMPO e COMPLEMENTARES agora vêm de ../musicalSchema (fonte única)

// Bloco "Equipe" da exibição: complementares na ordem fixa + cargos livres ao final
function equipeSecundariaOrdenada(equipeCriativa) {
  if (!equipeCriativa || equipeCriativa.length === 0) return []
  const fixas = COMPLEMENTARES
    .filter(funcao => funcao !== "Coreografia")
    .map(funcao => equipeCriativa.find(item => item.funcao === funcao && item.nomes && item.nomes.length > 0))
    .filter(Boolean)
  const conhecidas = [...ESSENCIAIS, ...COMPLEMENTARES, "Músicos"]
  const livres = equipeCriativa.filter(item =>
    !conhecidas.includes(item.funcao) && item.nomes && item.nomes.length > 0
  )
  return [...fixas, ...livres]
}

// montarEquipeDeStrings agora vem de ../musicalSchema (fonte única)

// Monta as linhas do editor: essenciais (de equipeCriativa ou do campo plano) + complementares + livres
function equipeParaEditor(musical) {
  const ec = Array.isArray(musical.equipeCriativa) ? musical.equipeCriativa : []
  const essenciais = ESSENCIAIS.map(funcao => {
    const noArray = ec.find(e => e.funcao === funcao && e.nomes && e.nomes.length > 0)
    const nomesTexto = noArray ? noArray.nomes.join(", ") : (musical[ESSENCIAL_CAMPO[funcao]] || "")
    const cancoes = funcao === "Música Original" && musical.cancoesExistentes === true
    return { funcao, nomesTexto, essencial: true, ...(cancoes ? { cancoes: true } : {}) }
  })
  const complementares = COMPLEMENTARES.map(funcao => {
    const noArray = ec.find(e => e.funcao === funcao && e.nomes && e.nomes.length > 0)
    return { funcao, nomesTexto: noArray ? noArray.nomes.join(", ") : "", essencial: false }
  })
  const conhecidas = [...ESSENCIAIS, ...COMPLEMENTARES]
  const livres = ec
    .filter(e => !conhecidas.includes(e.funcao) && e.funcao !== "Músicos" && e.nomes && e.nomes.length > 0)
    .map(e => ({ funcao: "", nomesTexto: e.nomes.join(", "), livre: true, cargoTexto: e.funcao }))
  return [...essenciais, ...complementares, ...livres]
}

const LABELS = {
  0.5: "Horrível", 1: "Muito ruim", 1.5: "Ruim", 2: "Regular",
  2.5: "Razoável", 3: "Bom", 3.5: "Muito bom", 4: "Ótimo",
  4.5: "Excelente", 5: "Obra-prima"
}

// Gera uma versão menor/otimizada da URL do Cloudinary para a grade de miniaturas
function cloudinaryThumb(url, largura = 400) {
  if (!url || !url.includes("/upload/")) return url
  return url.replace("/upload/", `/upload/w_${largura},c_limit,q_auto,f_auto/`)
}

// Compatibilidade: itens da galeria podem ser string (formato antigo) ou { url, credito }
function urlDaFoto(foto) {
  return typeof foto === "string" ? foto : (foto?.url || "")
}
function creditoDaFoto(foto) {
  return typeof foto === "string" ? "" : (foto?.credito || "")
}

// ── Zoom do lightbox da galeria ──
// Clique (ou toque) amplia no ponto clicado; outro clique volta ao normal.
// Rodinha do mouse e pinça com dois dedos ajustam o zoom; arrastar move a imagem ampliada.
const ZOOM_MAX = 5
const ZOOM_CLIQUE = 2.5

function FotoZoom({ src, srcAlta, alt, credito }) {
  const imgRef = useRef(null)
  const vistaRef = useRef({ s: 1, x: 0, y: 0 })
  const ponteiros = useRef(new Map())
  const gesto = useRef(null)
  const [vista, setVista] = useState({ s: 1, x: 0, y: 0 })
  const [animar, setAnimar] = useState(false)
  const [arrastando, setArrastando] = useState(false)
  const [srcAtual, setSrcAtual] = useState(src)
  const [telaDeToque] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)").matches)
  const ampliado = vista.s > 1.01

  // Trava a rolagem da página enquanto o lightbox está aberto
  useEffect(() => {
    const anterior = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => { document.body.style.overflow = anterior }
  }, [])

  // Ao ampliar pela primeira vez, troca para a versão em alta (quando existir) depois de baixada
  useEffect(() => {
    if (!ampliado || !srcAlta || srcAlta === srcAtual) return
    const pre = new Image()
    pre.onload = () => setSrcAtual(srcAlta)
    pre.src = srcAlta
  }, [ampliado, srcAlta, srcAtual])

  // Medidas da imagem sem o zoom (offset* ignora transform). O lightbox é fixo no canto da tela.
  function medidas() {
    const el = imgRef.current
    return {
      w: el.offsetWidth, h: el.offsetHeight,
      cx: el.offsetLeft + el.offsetWidth / 2,
      cy: el.offsetTop + el.offsetHeight / 2,
    }
  }

  // Não deixa a imagem ampliada fugir da tela
  function limitar(t, s, tamanho, centro, janela) {
    const meio = (s * tamanho) / 2
    let a = janela - centro - meio
    let b = meio - centro
    if (a > b) [a, b] = [b, a]
    return Math.min(b, Math.max(a, t))
  }

  function aplicar(s, x, y, comAnimacao) {
    const m = medidas()
    if (s <= 1) { s = 1; x = 0; y = 0 }
    else {
      x = limitar(x, s, m.w, m.cx, window.innerWidth)
      y = limitar(y, s, m.h, m.cy, window.innerHeight)
    }
    vistaRef.current = { s, x, y }
    setVista(vistaRef.current)
    setAnimar(comAnimacao)
  }

  // Muda o zoom levando o ponto da imagem que estava em "de" para "para" (iguais = ponto fixo)
  function zoomEntrePontos(novaEscala, deX, deY, paraX, paraY, comAnimacao) {
    const ns = Math.min(ZOOM_MAX, Math.max(1, novaEscala))
    const m = medidas()
    const { s, x, y } = vistaRef.current
    const qx = (deX - m.cx - x) / s
    const qy = (deY - m.cy - y) / s
    aplicar(ns, paraX - m.cx - ns * qx, paraY - m.cy - ns * qy, comAnimacao)
  }

  function zoomNoPonto(novaEscala, px, py, comAnimacao) {
    zoomEntrePontos(novaEscala, px, py, px, py, comAnimacao)
  }

  // Rodinha do mouse: precisa de listener nativo para poder cancelar a rolagem
  useEffect(() => {
    const el = imgRef.current
    if (!el) return
    function aoRolar(e) {
      e.preventDefault()
      zoomNoPonto(vistaRef.current.s * Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY, false)
    }
    el.addEventListener("wheel", aoRolar, { passive: false })
    return () => el.removeEventListener("wheel", aoRolar)
  }, [])

  function aoApertar(e) {
    if (e.pointerType === "mouse" && e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    ponteiros.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const total = ponteiros.current.size
    if (total === 1) {
      gesto.current = { tipo: "arrastar", inicioX: e.clientX, inicioY: e.clientY, x0: vistaRef.current.x, y0: vistaRef.current.y, moveu: false }
    } else {
      gesto.current = { tipo: "pinca", moveu: true }
      setArrastando(true)
    }
  }

  function aoMover(e) {
    if (!ponteiros.current.has(e.pointerId)) return
    const antes = [...ponteiros.current.values()]
    ponteiros.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const depois = [...ponteiros.current.values()]
    const g = gesto.current
    if (!g) return

    if (depois.length >= 2) {
      const [a0, b0] = antes
      const [a1, b1] = depois
      const d0 = Math.hypot(a0.x - b0.x, a0.y - b0.y) || 1
      const d1 = Math.hypot(a1.x - b1.x, a1.y - b1.y)
      zoomEntrePontos(
        vistaRef.current.s * (d1 / d0),
        (a0.x + b0.x) / 2, (a0.y + b0.y) / 2,
        (a1.x + b1.x) / 2, (a1.y + b1.y) / 2,
        false
      )
      return
    }

    if (g.tipo === "arrastar") {
      const dx = e.clientX - g.inicioX
      const dy = e.clientY - g.inicioY
      if (!g.moveu && Math.hypot(dx, dy) > 5) { g.moveu = true; setArrastando(true) }
      if (g.moveu && vistaRef.current.s > 1) aplicar(vistaRef.current.s, g.x0 + dx, g.y0 + dy, false)
    }
  }

  function aoSoltar(e) {
    if (!ponteiros.current.has(e.pointerId)) return
    ponteiros.current.delete(e.pointerId)
    const g = gesto.current
    const restantes = [...ponteiros.current.values()]

    // Saiu da pinça para um dedo só: continua arrastando, sem contar como toque
    if (restantes.length === 1) {
      const p = restantes[0]
      gesto.current = { tipo: "arrastar", inicioX: p.x, inicioY: p.y, x0: vistaRef.current.x, y0: vistaRef.current.y, moveu: true }
      return
    }
    if (restantes.length > 1) return

    gesto.current = null
    setArrastando(false)
    if (g && g.tipo === "arrastar" && !g.moveu && e.type === "pointerup") {
      if (vistaRef.current.s > 1.01) aplicar(1, 0, 0, true)
      else zoomNoPonto(ZOOM_CLIQUE, e.clientX, e.clientY, true)
    } else if (vistaRef.current.s < 1.05) {
      aplicar(1, 0, 0, true)
    }
  }

  return (
    <>
      <img
        ref={imgRef}
        src={srcAtual}
        alt={alt}
        draggable={false}
        onDragStart={e => e.preventDefault()}
        onPointerDown={aoApertar}
        onPointerMove={aoMover}
        onPointerUp={aoSoltar}
        onPointerCancel={aoSoltar}
        style={{
          maxWidth: "100%", maxHeight: "80vh", borderRadius: "8px", boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
          transform: `translate(${vista.x}px, ${vista.y}px) scale(${vista.s})`,
          transformOrigin: "center center",
          transition: animar ? "transform 0.25s ease" : "none",
          cursor: ampliado ? (arrastando ? "grabbing" : "grab") : "zoom-in",
          touchAction: "none", userSelect: "none", WebkitUserSelect: "none",
          position: "relative", zIndex: 1,
        }}
      />
      {credito && (
        <p style={{ color: "#ccc", fontSize: "13px", marginTop: "10px", textAlign: "center" }}>{credito}</p>
      )}
      {!ampliado && (
        <p style={{ color: "#888", fontSize: "13px", marginTop: credito ? "2px" : "10px", textAlign: "center" }}>
          {telaDeToque ? "Toque para ampliar ou use dois dedos" : "Clique para ampliar ou use a rodinha do mouse"}
        </p>
      )}
    </>
  )
}

function Estrelas({ votoAtual, onVotar }) {
  const [hover, setHover] = useState(0)

  function calcularValor(e, estrela) {
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left
    return x < rect.width / 2 ? estrela - 0.5 : estrela
  }

  const valorAtivo = hover || votoAtual || 0

  return (
    <div style={{ marginBottom: "16px" }}>
      <div style={{ display: "flex", gap: "2px", marginBottom: "8px" }}>
        {[1, 2, 3, 4, 5].map(estrela => {
          const cheia = valorAtivo >= estrela
          const meia = valorAtivo >= estrela - 0.5 && valorAtivo < estrela
          return (
            <span
              key={estrela}
              onClick={e => onVotar(calcularValor(e, estrela))}
              onMouseMove={e => setHover(calcularValor(e, estrela))}
              onMouseLeave={() => setHover(0)}
              style={{
                position: "relative", display: "inline-flex", alignItems: "center",
                justifyContent: "center", width: "48px", height: "48px", fontSize: "40px",
                userSelect: "none", lineHeight: 1, cursor: "pointer",
                transition: "transform 0.1s ease",
                transform: valorAtivo >= estrela - 0.5 ? "scale(1.1)" : "scale(1)"
              }}
            >
              {meia ? (
                <span style={{ position: "relative", display: "inline-block" }}>
                  <span style={{ color: "#ddd" }}>★</span>
                  <span style={{ position: "absolute", left: 0, top: 0, width: "50%", overflow: "hidden", color: "#F5C518" }}>★</span>
                </span>
              ) : (
                <span style={{ color: cheia ? "#F5C518" : "#ddd", transition: "color 0.1s ease" }}>★</span>
              )}
            </span>
          )
        })}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: "12px", minHeight: "28px" }}>
        {hover ? (
          <>
            <span style={{ fontSize: "22px", fontWeight: "700", color: "#F5C518", lineHeight: 1 }}>{hover}</span>
            <span style={{ fontSize: "15px", color: "#444", fontWeight: "500" }}>{LABELS[hover]}</span>
          </>
        ) : votoAtual ? (
          <>
            <span style={{ fontSize: "22px", fontWeight: "700", color: "#F5C518", lineHeight: 1 }}>{votoAtual}</span>
            <span style={{ fontSize: "15px", color: "#888" }}>{LABELS[votoAtual]}</span>
          </>
        ) : (
          <span style={{ fontSize: "14px", color: "#bbb" }}>Passe o mouse para avaliar</span>
        )}
      </div>
    </div>
  )
}

function Musical() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [musical, setMusical] = useState(null)
  const [usuario, setUsuario] = useState(null)
  const [authResolved, setAuthResolved] = useState(false)
  const [votoAtual, setVotoAtual] = useState(null)
  const [queroVer, setQueroVer] = useState(false)
  const [jaVi, setJaVi] = useState(false)
  const [editandoMusical, setEditandoMusical] = useState(false)
  const [formEdicao, setFormEdicao] = useState({})
  const [equipeEdicao, setEquipeEdicao] = useState([])
  const [teatrosAdicionais, setTeatrosAdicionais] = useState([])
  const [musicosEdicao, setMusicosEdicao] = useState([])
  const [fontesEdicao, setFontesEdicao] = useState([])
  const [premiosEdicao, setPremiosEdicao] = useState([])
  const [curiosidadesEdicao, setCuriosidadesEdicao] = useState([])
  const [temporadasEdicao, setTemporadasEdicao] = useState([])
  const [gerando, setGerando] = useState(false)
  const [enviandoCapa, setEnviandoCapa] = useState(false)
  const [toast, setToast] = useState(null)
  const [confirmandoRemocao, setConfirmandoRemocao] = useState(false)
  const [marcoContribuir, setMarcoContribuir] = useState(null)
  const [fotoAberta, setFotoAberta] = useState(null)
  const [videoAberto, setVideoAberto] = useState(null)
  const cartaoRef = useRef(null)
  const avaliacaoRef = useRef(null)

  const [minhaReacao, setMinhaReacao] = useState(null)
  const [totalGostei, setTotalGostei] = useState(0)
  const [totalNaoGostei, setTotalNaoGostei] = useState(0)

  const [sessoes, setSessoes] = useState([])
  const [mostrarFormSessao, setMostrarFormSessao] = useState(false)
  const [novaData, setNovaData] = useState("")
  const [novoHorario, setNovoHorario] = useState("")
  const [novoAssento, setNovoAssento] = useState("")
  const [novoTeatro, setNovoTeatro] = useState("")
  const [novaSessaoPublica, setNovaSessaoPublica] = useState(true)
  const [salvandoSessao, setSalvandoSessao] = useState(false)
  const [mostrarTodosIngressos, setMostrarTodosIngressos] = useState(false)

  useEffect(() => {
    onAuthStateChanged(auth, (user) => { setUsuario(user); setAuthResolved(true) })
  }, [])

  useEffect(() => {
    if (!musical) return
    document.title = `${musical.titulo} | MCDb`
    return () => { document.title = "MCDb" }
  }, [musical])

  useEffect(() => {
    async function buscarMusical() {
      const docSnap = await getDoc(doc(db, "musicais", id))
      if (docSnap.exists()) setMusical({ id: docSnap.id, ...docSnap.data() })
    }
    buscarMusical()
  }, [id])

  // Contador de visitas (aparece só na aba "Visitas" do /admin).
  // Admins não contam. O ref impede contar duas vezes a mesma abertura da página.
  const visitaContadaRef = useRef(null)
  useEffect(() => {
    if (!authResolved || !musical || musical.id !== id) return
    if (musical.arquivado === true || ehAdmin(usuario)) return
    if (visitaContadaRef.current === id) return
    visitaContadaRef.current = id
    setDoc(doc(db, "visitas", id), { total: increment(1) }, { merge: true })
      .catch(e => console.error("visitas", e))
  }, [authResolved, musical, id, usuario])

  useEffect(() => {
    async function buscarEstados() {
      if (!usuario) return
      const votoSnap = await getDoc(doc(db, "musicais", id, "votos", usuario.uid))
      if (votoSnap.exists()) setVotoAtual(votoSnap.data().estrelas)
      const queroVerSnap = await getDoc(doc(db, "usuarios", usuario.uid, "queroVer", id))
      setQueroVer(queroVerSnap.exists())
      const jaViSnap = await getDoc(doc(db, "usuarios", usuario.uid, "jaVi", id))
      setJaVi(jaViSnap.exists())
    }
    buscarEstados()
  }, [usuario, id])

  // Totais de reações vêm dos contadores já gravados no documento do musical
  // (totalLikes / totalDislikes) — evita ler a subcoleção inteira a cada visita.
  useEffect(() => {
    if (!musical) return
    setTotalGostei(Number(musical.totalLikes) || 0)
    setTotalNaoGostei(Number(musical.totalDislikes) || 0)
  }, [musical])

  // Lê apenas a reação do próprio usuário (1 leitura) para destacar o botão ativo.
  useEffect(() => {
    async function buscarMinhaReacao() {
      if (!usuario) { setMinhaReacao(null); return }
      const snap = await getDoc(doc(db, "musicais", id, "reacoes", usuario.uid))
      setMinhaReacao(snap.exists() ? snap.data().reacao : null)
    }
    buscarMinhaReacao()
  }, [id, usuario])

  useEffect(() => {
    async function buscarSessoes() {
      if (!usuario) return
      const snap = await getDocs(collection(db, "usuarios", usuario.uid, "sessoesAssistidas"))
      const lista = snap.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .filter(s => s.musicalId === id)
        .sort((a, b) => {
          const da = a.data + (a.horario || "")
          const db2 = b.data + (b.horario || "")
          return da > db2 ? -1 : 1
        })
      setSessoes(lista)
      setMostrarTodosIngressos(false)
    }
    buscarSessoes()
  }, [usuario, id])

  function mostrarToast(msg) {
    setToast(msg)
    setTimeout(() => setToast(null), 2500)
  }

  async function toggleReacao(tipo) {
    if (!usuario) return mostrarToast("Faça login para reagir.")
    const refMusical = doc(db, "musicais", id, "reacoes", usuario.uid)
    const refUsuario = doc(db, "usuarios", usuario.uid, "reacoes", id)
    const refContador = doc(db, "musicais", id)

    if (minhaReacao === tipo) {
      // Remove reação
      await Promise.all([deleteDoc(refMusical), deleteDoc(refUsuario)])
      await updateDoc(refContador, {
        [tipo === "gostei" ? "totalLikes" : "totalDislikes"]: increment(-1)
      })
      setMinhaReacao(null)
      if (tipo === "gostei") setTotalGostei(p => Math.max(0, p - 1))
      else setTotalNaoGostei(p => Math.max(0, p - 1))
    } else {
      const anterior = minhaReacao
      const dadosReacao = { reacao: tipo, uid: usuario.uid, musicalId: id, titulo: musical?.titulo || "", capa: musical?.capa || "" }
      const campoNovo = tipo === "gostei" ? "totalLikes" : "totalDislikes"
      const campoAnterior = anterior === "gostei" ? "totalLikes" : anterior === "nao_gostei" ? "totalDislikes" : null

      const atualizacaoContador = { [campoNovo]: increment(1) }
      if (campoAnterior) atualizacaoContador[campoAnterior] = increment(-1)

      await Promise.all([
        setDoc(refMusical, { reacao: tipo, uid: usuario.uid }),
        setDoc(refUsuario, dadosReacao),
        updateDoc(refContador, atualizacaoContador)
      ])
      setMinhaReacao(tipo)
      if (tipo === "gostei") {
        setTotalGostei(p => p + 1)
        if (anterior === "nao_gostei") setTotalNaoGostei(p => Math.max(0, p - 1))
      } else {
        setTotalNaoGostei(p => p + 1)
        if (anterior === "gostei") setTotalGostei(p => Math.max(0, p - 1))
      }
    }
  }
async function fazerUploadCapa(arquivo) {
    if (!arquivo) return
    if (!arquivo.type.startsWith("image/")) {
      mostrarToast("Selecione um arquivo de imagem.")
      return
    }
    setEnviandoCapa(true)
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
      // Guardamos a versão grande (-800) no campo capa; a pequena é derivada na exibição
      setFormEdicao(prev => ({ ...prev, capa: dados.urlGrande }))
      mostrarToast("Capa enviada com sucesso!")
    } catch (e) {
      mostrarToast("Erro ao enviar a capa. Tente novamente.")
    }
    setEnviandoCapa(false)
  }
  function abrirEdicao() {
    setFormEdicao({
      titulo: musical.titulo || "", sinopse: musical.sinopse || "",
      elenco: musical.elenco || "", elencoAdicional: musical.elencoAdicional || "",
      personagens: musical.personagens || "",
      fraseMuseu: musical.fraseMuseu || "",
      ano: musical.ano || "", teatro: musical.teatro || "",
      duracao: musical.duracao || 0, duracaoIntervalo: musical.duracaoIntervalo === true,
      capa: musical.capa || "", programaDigital: musical.programaDigital || "",
      linkAlbum: musical.linkAlbum || "",
      musicas: musical.musicas || "",
      tituloOriginal: musical.tituloOriginal || "",
      tipoObra: musical.tipoObra || "Musical",
      galeria: (musical.galeria || []).map(foto => {
        const url = urlDaFoto(foto)
        const credito = creditoDaFoto(foto)
        return credito ? `${url} | ${credito}` : url
      }).join("\n"),
      videos: (musical.videos || []).map(v => {
        const link = `https://youtu.be/${v.id}`
        return v.titulo ? `${link} | ${v.titulo}` : link
      }).join("\n")
    })
    setEquipeEdicao(equipeParaEditor(musical))
    let listaTeatros = musical.teatros || []
    if (listaTeatros.length === 0 && musical.teatro) {
      listaTeatros = [{ ano: musical.ano || "", teatros: [musical.teatro] }]
      if (musical.teatrosAdicionais) {
        musical.teatrosAdicionais.forEach(item => listaTeatros.push({ ano: item.ano, teatros: item.teatros }))
      }
    }
    setTeatrosAdicionais(listaTeatros.map(item => ({ ...item, teatrosTexto: item.teatros.join(", ") })))
    // Carrega músicos existentes ou começa vazio
    const musicosExistentes = Array.isArray(musical.musicos) ? musical.musicos : []
    setMusicosEdicao(musicosExistentes.map(item => ({ local: item.local || "", nomesTexto: (item.nomes || []).join(", ") })))
    const fontesExistentes = Array.isArray(musical.fontes) ? musical.fontes : []
    setFontesEdicao(fontesExistentes.map(f => ({ descricao: f.descricao || "", link: f.link || "" })))
    setPremiosEdicao(premiosDeDocumento(musical))
    setCuriosidadesEdicao(Array.isArray(musical.curiosidades) ? musical.curiosidades : [])
    setTemporadasEdicao((Array.isArray(musical.temporadasCartaz) ? musical.temporadasCartaz : []).map(t => ({
      teatro: t.teatro || "", inicio: t.inicio || "", fim: t.fim || "",
      horarios: t.horarios || "", linkIngressos: t.linkIngressos || ""
    })))
    setEditandoMusical(true)
  }

  function adicionarCargoLivre() {
    setEquipeEdicao([...equipeEdicao, { funcao: "", nomesTexto: "", livre: true, cargoTexto: "" }])
  }

  function mudarNomes(index, texto) {
    const novo = [...equipeEdicao]
    novo[index] = { ...novo[index], nomesTexto: texto }
    setEquipeEdicao(novo)
  }

  function mudarCargoLivre(index, texto) {
    const novo = [...equipeEdicao]
    novo[index] = { ...novo[index], cargoTexto: texto }
    setEquipeEdicao(novo)
  }

  function removerLinhaEquipe(index) {
    setEquipeEdicao(equipeEdicao.filter((_, i) => i !== index))
  }

  async function salvarEdicaoMusical() {
    const teatrosLimpos = teatrosAdicionais
      .map(item => ({ ano: item.ano.trim(), teatros: item.teatrosTexto.split(",").map(t => t.trim()).filter(Boolean) }))
      .filter(item => item.ano && item.teatros.length > 0)

    // Essenciais → campos planos
    const planos = {}
    ESSENCIAIS.forEach(funcao => {
      const row = equipeEdicao.find(r => r.essencial && r.funcao === funcao)
      const nomes = row ? row.nomesTexto.split(",").map(n => n.trim()).filter(Boolean) : []
      planos[ESSENCIAL_CAMPO[funcao]] = nomes.join(", ")
    })

    // Complementares + cargos livres → equipeCriativa
    const equipeCriativa = equipeEdicao
      .filter(r => !r.essencial)
      .map(r => ({
        funcao: r.livre ? (r.cargoTexto || "").trim() : r.funcao,
        nomes: r.nomesTexto.split(",").map(n => n.trim()).filter(Boolean)
      }))
      .filter(e => e.funcao && e.nomes.length > 0)

    const musicosLimpos = musicosEdicao
      .map(item => ({ local: item.local.trim(), nomes: item.nomesTexto.split(",").map(n => n.trim()).filter(Boolean) }))
      .filter(item => item.local && item.nomes.length > 0)

    const fontesLimpas = fontesEdicao
      .map(item => ({ descricao: item.descricao.trim(), link: item.link.trim() }))
      .filter(item => item.descricao)

    const premiosLimpos = premiosEdicao
      .map(item => ({ nome: (item.nome || "").trim(), ano: (item.ano || "").trim(), categoria: (item.categoria || "").trim() }))
      .filter(item => item.nome)

    const curiosidadesLimpas = curiosidadesEdicao
      .map(texto => texto.trim())
      .filter(Boolean)

    const galeriaLimpa = (formEdicao.galeria || "")
      .split("\n")
      .map(linha => linha.trim())
      .filter(Boolean)
      .map(linha => {
        const [url, ...resto] = linha.split("|")
        return { url: url.trim(), credito: resto.join("|").trim() }
      })

    const videosLimpos = (formEdicao.videos || "")
      .split("\n")
      .map(linha => linha.trim())
      .filter(Boolean)
      .map(linha => {
        const [link, ...resto] = linha.split("|")
        return { id: extrairIdYoutube(link.trim()), titulo: resto.join("|").trim() }
      })
      .filter(v => v.id)

    // Em cartaz: a data de conferência muda quando as temporadas mudam.
    const temporadasLimpas = limparTemporadas(temporadasEdicao)
    const temporadasMudaram = JSON.stringify(temporadasLimpas) !== JSON.stringify(limparTemporadas(musical.temporadasCartaz))
    const cartazConferidoEm = temporadasLimpas.length === 0
      ? ""
      : temporadasMudaram ? dataDeHojeSP() : (musical.cartazConferidoEm || dataDeHojeSP())

    const dadosFinais = {
      ...formEdicao,
      temporadasCartaz: temporadasLimpas,
      cartazConferidoEm,
      // Com temporada cadastrada, quem decide o "em cartaz" são as datas: a estrela manual desliga.
      ...(temporadasLimpas.length > 0 ? { destaque: false } : {}),
      duracao: lerDuracao(formEdicao.duracao),
      duracaoIntervalo: lerDuracao(formEdicao.duracao) > 0 && formEdicao.duracaoIntervalo === true,
      musicas: (formEdicao.musicas || "").trim(),
      personagens: (formEdicao.personagens || "").trim(),
      fraseMuseu: (formEdicao.fraseMuseu || "").trim(),
      galeria: galeriaLimpa,
      videos: videosLimpos,
      direcao: planos.direcao,
      direcaoMusical: planos.direcaoMusical,
      versionista: planos.versionista,
      textoOriginal: planos.textoOriginal,
      musicaOriginal: planos.musicaOriginal,
      cancoesExistentes: equipeEdicao.some(r => r.essencial && r.funcao === "Música Original" && r.cancoes === true),
      producao: planos.producao,
      equipeCriativa,
      teatro: teatrosLimpos[0]?.teatros[0] || "",
      teatros: teatrosLimpos,
      teatrosAdicionais: [],
      musicos: musicosLimpos,
      fontes: fontesLimpas,
      premios: premiosLimpos,
      curiosidades: curiosidadesLimpas,
    }
    await updateDoc(doc(db, "musicais", id), dadosFinais)
    setMusical(prev => ({ ...prev, ...dadosFinais }))
    setEditandoMusical(false)
  }

  function moverTeatro(index, direcao) {
    const destino = index + direcao
    if (destino < 0 || destino >= teatrosAdicionais.length) return
    const novo = [...teatrosAdicionais]
    ;[novo[index], novo[destino]] = [novo[destino], novo[index]]
    setTeatrosAdicionais(novo)
  }

  function moverCuriosidade(index, direcao) {
    const destino = index + direcao
    if (destino < 0 || destino >= curiosidadesEdicao.length) return
    const novo = [...curiosidadesEdicao]
    ;[novo[index], novo[destino]] = [novo[destino], novo[index]]
    setCuriosidadesEdicao(novo)
  }

  async function toggleDestaque() {
    const novoValor = !musical.destaque
    await updateDoc(doc(db, "musicais", id), { destaque: novoValor })
    setMusical(prev => ({ ...prev, destaque: novoValor }))
    mostrarToast(novoValor ? "Musical adicionado ao destaque!" : "Musical removido do destaque.")
  }

  async function toggleMuseu() {
    const novoValor = !musical.museu
    await updateDoc(doc(db, "musicais", id), { museu: novoValor })
    setMusical(prev => ({ ...prev, museu: novoValor }))
    mostrarToast(novoValor ? "Musical adicionado ao Museu!" : "Musical removido do Museu.")
  }

  async function toggleRecomendadoMC() {
    const novoValor = !musical.recomendadoMC
    await updateDoc(doc(db, "musicais", id), { recomendadoMC: novoValor })
    setMusical(prev => ({ ...prev, recomendadoMC: novoValor }))
    mostrarToast(novoValor ? "Marcado como recomendado pelo Musical Cast!" : "Recomendação do Musical Cast removida.")
  }

  async function votar(estrelas) {
    if (!usuario) return mostrarToast("Faça login para votar.")
    const entrandoNaContagem = !jaVi
    const votoNovo = votoAtual === null

    const votoRef = doc(db, "musicais", id, "votos", usuario.uid)
    const musicalRef = doc(db, "musicais", id)

    await runTransaction(db, async (transaction) => {
      const [votoSnap, musicalSnap] = await Promise.all([
        transaction.get(votoRef),
        transaction.get(musicalRef),
      ])
      const dadosMusical = musicalSnap.data() || {}
      let totalVotos = Number(dadosMusical.totalVotos) || 0
      let somaEstrelas = Number(dadosMusical.somaEstrelas) || 0
      const distribuicao = {
        "0.5": 0, "1": 0, "1.5": 0, "2": 0, "2.5": 0,
        "3": 0, "3.5": 0, "4": 0, "4.5": 0, "5": 0,
        ...(dadosMusical.distribuicao || {}),
      }

      if (votoSnap.exists()) {
        const notaAnterior = Number(votoSnap.data().estrelas)
        totalVotos = Math.max(0, totalVotos - 1)
        somaEstrelas -= notaAnterior
        const chaveAntiga = String(notaAnterior)
        if (distribuicao[chaveAntiga] !== undefined) distribuicao[chaveAntiga] = Math.max(0, distribuicao[chaveAntiga] - 1)
      }

      totalVotos += 1
      somaEstrelas += estrelas
      const chaveNova = String(estrelas)
      distribuicao[chaveNova] = (distribuicao[chaveNova] || 0) + 1

      transaction.set(votoRef, { estrelas, data: serverTimestamp(), musicalId: id, titulo: musical.titulo, capa: musical.capa || null })
      transaction.update(musicalRef, { totalVotos, somaEstrelas, distribuicao })
    })

    await setDoc(doc(db, "usuarios", usuario.uid, "jaVi", id), {
      musicalId: id, titulo: musical.titulo, capa: musical.capa || null, direcao: musical.direcao || ""
    })
    await deleteDoc(doc(db, "usuarios", usuario.uid, "queroVer", id))
    if (entrandoNaContagem) {
      try { await updateDoc(doc(db, "musicais", id), { popularidade: increment(1) }) }
      catch (e) { console.error("popularidade", e) }
    }
    // Se a pessoa publicou impressões, a nota que aparece no perfil acompanha a mudança.
    try { await sincronizarNota(usuario.uid, id, estrelas) }
    catch (e) { console.error("nota da impressão", e) }
    setVotoAtual(estrelas)
    setJaVi(true)
    setQueroVer(false)
    mostrarToast("Avaliação salva!")

    // Só conta avaliação nova (mudar a nota de um voto existente não conta).
    // O modal aparece com atraso para o toast de confirmação passar antes.
    if (votoNovo) {
      const marco = registrarAvaliacao()
      if (marco) setTimeout(() => setMarcoContribuir(marco), 1500)
    }
  }

  async function removerVoto() {
    const votoRef = doc(db, "musicais", id, "votos", usuario.uid)
    const musicalRef = doc(db, "musicais", id)

    await runTransaction(db, async (transaction) => {
      const [votoSnap, musicalSnap] = await Promise.all([
        transaction.get(votoRef),
        transaction.get(musicalRef),
      ])
      if (!votoSnap.exists()) return
      const notaAnterior = Number(votoSnap.data().estrelas)
      const dadosMusical = musicalSnap.data() || {}
      const totalVotos = Math.max(0, (Number(dadosMusical.totalVotos) || 0) - 1)
      const somaEstrelas = (Number(dadosMusical.somaEstrelas) || 0) - notaAnterior
      const distribuicao = { ...(dadosMusical.distribuicao || {}) }
      const chave = String(notaAnterior)
      if (distribuicao[chave] !== undefined) distribuicao[chave] = Math.max(0, distribuicao[chave] - 1)

      transaction.delete(votoRef)
      transaction.update(musicalRef, { totalVotos, somaEstrelas, distribuicao })
    })

    let notaPublicaFalhou = false
    try { await sincronizarNota(usuario.uid, id, null) }
    catch (e) { console.error("nota da impressão", e); notaPublicaFalhou = true }
    setVotoAtual(null)
    setConfirmandoRemocao(false)
    mostrarToast(notaPublicaFalhou ? "Avaliação removida, mas a nota ainda aparece nas suas impressões. Edite e salve o texto." : "Avaliação removida.")
  }

  async function toggleQueroVer() {
    if (!usuario) return mostrarToast("Faça login para usar esta função.")
    const refQueroVer = doc(db, "usuarios", usuario.uid, "queroVer", id)
    const refJaVi = doc(db, "usuarios", usuario.uid, "jaVi", id)
    const mRef = doc(db, "musicais", id)
    if (queroVer) {
      await deleteDoc(refQueroVer)
      setQueroVer(false)
    } else {
      const saindoDoJaVi = jaVi
      await setDoc(refQueroVer, { musicalId: id, titulo: musical.titulo, capa: musical.capa || null, direcao: musical.direcao || "" })
      await deleteDoc(refJaVi)
      if (saindoDoJaVi) {
        try { await updateDoc(mRef, { popularidade: increment(-1) }) } catch (e) { console.error("popularidade", e) }
      }
      setQueroVer(true)
      setJaVi(false)
    }
  }

  async function toggleJaVi() {
    if (!usuario) return mostrarToast("Faça login para usar esta função.")
    const refJaVi = doc(db, "usuarios", usuario.uid, "jaVi", id)
    const refQueroVer = doc(db, "usuarios", usuario.uid, "queroVer", id)
    const mRef = doc(db, "musicais", id)
    if (jaVi) {
      await deleteDoc(refJaVi)
      try { await updateDoc(mRef, { popularidade: increment(-1) }) } catch (e) { console.error("popularidade", e) }
      setJaVi(false)
    } else {
      await setDoc(refJaVi, { musicalId: id, titulo: musical.titulo, capa: musical.capa || null, direcao: musical.direcao || "" })
      await deleteDoc(refQueroVer)
      try { await updateDoc(mRef, { popularidade: increment(1) }) } catch (e) { console.error("popularidade", e) }
      setJaVi(true)
      setQueroVer(false)
      setTimeout(() => { avaliacaoRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }) }, 100)
    }
  }

  async function salvarSessao() {
    if (!usuario) return
    if (!novaData) return mostrarToast("Informe a data da sessão.")
    setSalvandoSessao(true)
    const novaSessao = {
      musicalId: id, titulo: musical.titulo, capa: musical.capa || null,
      direcao: musical.direcao || "", data: novaData, horario: novoHorario.trim(),
      assento: novoAssento.trim(), teatro: novoTeatro.trim(), publico: novaSessaoPublica,
    }
    const docRef = await addDoc(collection(db, "usuarios", usuario.uid, "sessoesAssistidas"), novaSessao)
    setSessoes(prev =>
      [{ id: docRef.id, ...novaSessao }, ...prev].sort((a, b) => {
        const da = a.data + (a.horario || "")
        const db2 = b.data + (b.horario || "")
        return da > db2 ? -1 : 1
      })
    )
    fecharFormSessao()
    setMostrarTodosIngressos(true)
    setSalvandoSessao(false)
    mostrarToast(novaSessao.data > hojeSP() ? "Ingresso guardado! Bom espetáculo." : "Sessão registrada!")
  }

  // Abre o formulário já com o teatro preenchido quando o musical só passou por um teatro.
  function abrirFormSessao() {
    const lista = teatrosDoMusical(musical)
    setNovoTeatro(lista.length === 1 ? lista[0] : "")
    setMostrarFormSessao(true)
  }

  function fecharFormSessao() {
    setMostrarFormSessao(false)
    setNovaData(""); setNovoHorario(""); setNovoAssento(""); setNovoTeatro(""); setNovaSessaoPublica(true)
  }

  async function deletarSessao(sessaoId) {
    if (!window.confirm("Remover este registro de sessão?")) return // confirmação mantida — ação destrutiva
    await deleteDoc(doc(db, "usuarios", usuario.uid, "sessoesAssistidas", sessaoId))
    setSessoes(prev => prev.filter(s => s.id !== sessaoId))
    mostrarToast("Sessão removida.")
  }

  async function gerarImagem() {
    if (!cartaoRef.current) return
    setGerando(true)
    try {
      // Espera as imagens do cartão carregarem antes de capturar (a capa -400.webp
      // só começa a baixar quando o cartão monta, então pode não estar pronta no clique)
      const imagensCartao = Array.from(cartaoRef.current.querySelectorAll("img"))
      await Promise.all(imagensCartao.map(img =>
        img.complete
          ? Promise.resolve()
          : new Promise(resolve => {
              img.onload = resolve
              img.onerror = resolve
              setTimeout(resolve, 3000) // trava de segurança: nunca espera mais que 3s
            })
      ))
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))

      // Embute a capa como data URL antes de capturar. No iOS o html2canvas não puxa
      // a imagem remota a tempo; baixando via fetch e "colando" no cartão, ela sempre entra.
      const capaImg = cartaoRef.current.querySelector("img[data-capa]")
      if (capaImg && musical.capa) {
        try {
          const resp = await fetch(otimizarImagem(musical.capa, 320), { mode: "cors", cache: "reload" })
          const blob = await resp.blob()
          const dataUrl = await new Promise((resolve, reject) => {
            const leitor = new FileReader()
            leitor.onload = () => resolve(leitor.result)
            leitor.onerror = reject
            leitor.readAsDataURL(blob)
          })
          capaImg.src = dataUrl
          await new Promise(resolve => { capaImg.onload = resolve; setTimeout(resolve, 3000) })
        } catch (e) { /* se falhar, gera o cartão sem a capa em vez de travar */ }
      }

      const canvas = await html2canvas(cartaoRef.current, { useCORS: true, scale: 2, backgroundColor: null })

      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/png")
      )
      if (!blob) { setGerando(false); return }

      const arquivo = new File([blob], `${musical.titulo}-mcdb.png`, {
        type: "image/png",
      })

      let compartilhou = false

      // tenta o compartilhamento nativo (folha do iOS com Instagram, etc.)
      if (navigator.canShare && navigator.canShare({ files: [arquivo] })) {
        try {
          await navigator.share({ files: [arquivo] })
          compartilhou = true
        } catch (err) {
          if (err.name === "AbortError") {
            compartilhou = true // usuário cancelou de propósito → não baixa
          }
          // qualquer outro erro: cai pro download abaixo
        }
      }

      // se não conseguiu compartilhar, baixa a imagem (fallback)
      if (!compartilhou) {
        const link = document.createElement("a")
        link.download = `${musical.titulo}-mcdb.png`
        link.href = canvas.toDataURL("image/png")
        link.click()
      }
    } catch (e) { mostrarToast("Erro ao gerar imagem. Tente novamente.") }
    setGerando(false)
  }

if (!musical) return (
    <main>
      <div style={{ height: "40px", width: "100px", marginBottom: "24px", borderRadius: "6px", background: "linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%)", backgroundSize: "200% 100%", animation: "shimmer 1.2s infinite" }} />
      <div className="musical-header">
        <div className="musical-poster">
          <div style={{ width: "100%", aspectRatio: "3/4", borderRadius: "8px", background: "linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%)", backgroundSize: "200% 100%", animation: "shimmer 1.2s infinite" }} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ height: "38px", width: "70%", marginBottom: "16px", borderRadius: "6px", background: "linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%)", backgroundSize: "200% 100%", animation: "shimmer 1.2s infinite" }} />
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} style={{ height: "16px", width: i % 3 === 0 ? "55%" : "80%", marginBottom: "12px", borderRadius: "4px", background: "linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%)", backgroundSize: "200% 100%", animation: "shimmer 1.2s infinite" }} />
          ))}
        </div>
      </div>
      <div style={{ height: "200px", marginTop: "40px", borderRadius: "8px", background: "linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%)", backgroundSize: "200% 100%", animation: "shimmer 1.2s infinite" }} />
    </main>
  )

  if (musical.arquivado === true) {
    if (!authResolved) return <main><p>Carregando...</p></main>
    if (!ehAdmin(usuario)) {
      return (
        <main>
          <button className="voltar" onClick={() => navigate("/")}>← Voltar</button>
          <p style={{ fontSize: "18px", color: "#888", marginTop: "40px", textAlign: "center" }}>Musical não encontrado.</p>
        </main>
      )
    }
  }

  const equipeSecundaria = equipeSecundariaOrdenada(musical.equipeCriativa)
  const musicosExibicao = Array.isArray(musical.musicos) ? musical.musicos.filter(m => m.local && m.nomes && m.nomes.length > 0) : []
  const temBlocoEquipe = equipeSecundaria.length > 0 || musicosExibicao.length > 0
  const atosMusicas = lerMusicas(musical.musicas)
  const teatrosSessao = teatrosDoMusical(musical)
  const teatroUnico = teatrosSessao.length === 1 ? teatrosSessao[0] : ""

  const estrelasSVG = (nota) => {
    return [1, 2, 3, 4, 5].map(i => {
      const cheia = nota >= i
      const meia = nota >= i - 0.5 && nota < i
      if (meia) {
        return (
          <span key={i} style={{ position: "relative", display: "inline-block", fontSize: "24px", lineHeight: 1 }}>
            <span style={{ color: "rgba(255,255,255,0.15)" }}>★</span>
            <span style={{ position: "absolute", left: 0, top: 0, width: "50%", overflow: "hidden", color: "#F5C518" }}>★</span>
          </span>
        )
      }
      return <span key={i} style={{ color: cheia ? "#F5C518" : "rgba(255,255,255,0.15)", fontSize: "24px", lineHeight: 1 }}>★</span>
    })
  }

  const campo = (label, chave, multiline = false) => (
    <div style={{ marginBottom: "16px" }}>
      <label style={{ display: "block", fontSize: "13px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "6px" }}>
        {label}
      </label>
      {multiline ? (
        <textarea value={formEdicao[chave] || ""} onChange={e => setFormEdicao(prev => ({ ...prev, [chave]: e.target.value }))}
          style={{ width: "100%", height: "100px", padding: "10px 14px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", outline: "none", resize: "vertical" }} />
      ) : (
        <input type="text" value={formEdicao[chave] || ""} onChange={e => setFormEdicao(prev => ({ ...prev, [chave]: e.target.value }))}
          style={{ width: "100%", padding: "10px 14px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", outline: "none" }} />
      )}
    </div>
  )

  const equipeBase = (musical.equipeCriativa && musical.equipeCriativa.length > 0)
    ? musical.equipeCriativa
    : montarEquipeDeStrings(musical.direcao, musical.direcaoMusical)
  const itemDirecao = equipeBase.find(e => e.funcao === "Direção")
  const itemDirecaoMusical = equipeBase.find(e => e.funcao === "Direção Musical")
  const itemCoreografia = equipeBase.find(e => e.funcao === "Coreografia" && e.nomes && e.nomes.length > 0)

  const inputEquipeStyle = { flex: 1, padding: "10px 14px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", outline: "none" }
  const cargoLivreStyle = { width: "150px", padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", flexShrink: 0 }

  return (
    <main>
      <Helmet>
        <title>{musical.titulo} — MCDb</title>
        <meta name="description" content={musical.sinopse || `Veja informações sobre ${musical.titulo} no MCDb.`} />
        <meta property="og:title" content={musical.titulo} />
        <meta property="og:description" content={musical.sinopse || `Veja informações sobre ${musical.titulo} no MCDb.`} />
        {musical.capa && <meta property="og:image" content={musical.capa} />}
        <meta property="og:url" content={`https://mcdb.musicalcast.com.br/musical/${id}`} />
        <meta property="og:type" content="website" />
        <meta name="twitter:card" content="summary_large_image" />
      </Helmet>

      {toast && (
        <div style={{ position: "fixed", bottom: "24px", left: "50%", transform: "translateX(-50%)", background: "#1a1a1a", color: "#F5C518", padding: "12px 24px", borderRadius: "8px", fontSize: "14px", fontWeight: "500", zIndex: 999, boxShadow: "0 4px 12px rgba(0,0,0,0.2)" }}>
          {toast}
        </div>
      )}

      <ModalContribuir marco={marcoContribuir} onFechar={() => setMarcoContribuir(null)} />

      <button className="voltar" onClick={() => navigate(-1)}>← Voltar</button>

      {musical.arquivado === true && (
        <div style={{ background: "#fff3e0", border: "1px solid #ffcc80", borderRadius: "8px", padding: "12px 16px", marginBottom: "16px", fontSize: "14px", color: "#8a5a00" }}>
          📦 Este musical está <strong>arquivado</strong>. Ele não aparece na Home, na busca nem no ranking, e só admins conseguem abrir esta página. Para reexibi-lo, use o botão "Desarquivar" no Admin.
        </div>
      )}

      {editandoMusical ? (
        <div style={{ background: "#fff", border: "1px solid #e8e8e4", borderRadius: "12px", padding: "24px", marginBottom: "32px" }}>
          <h2 style={{ fontFamily: "var(--fonte-titulo)", fontSize: "22px", marginBottom: "24px" }}>Editar musical</h2>
          {campo("Título", "titulo")}
          {campo("Título original", "tituloOriginal")}

          <div style={{ marginBottom: "16px" }}>
            <label style={{ display: "block", fontSize: "13px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "6px" }}>
              Tipo de obra
            </label>
            <select value={formEdicao.tipoObra || "Musical"} onChange={e => setFormEdicao(prev => ({ ...prev, tipoObra: e.target.value }))}
              style={{ width: "100%", padding: "10px 14px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", outline: "none", background: "#fff" }}>
              {TIPOS_OBRA.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>

          {campo("Sinopse", "sinopse", true)}

          {/* Editor de equipe (essenciais + complementares + cargos livres) */}
          <div style={{ marginBottom: "16px" }}>
            <label style={{ display: "block", fontSize: "13px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "6px" }}>Equipe</label>
            {equipeEdicao.map((item, i) => {
              const mostrarDivisor = i === ESSENCIAIS.length
              if (item.livre) {
                return (
                  <div key={i}>
                    <div style={{ display: "flex", gap: "8px", marginBottom: "8px", alignItems: "center" }}>
                      <input type="text" placeholder="Cargo" value={item.cargoTexto || ""} onChange={e => mudarCargoLivre(i, e.target.value)} style={cargoLivreStyle} />
                      <input type="text" placeholder="Nomes (separados por vírgula)" value={item.nomesTexto} onChange={e => mudarNomes(i, e.target.value)} style={inputEquipeStyle} />
                      <button onClick={() => { const nova = [...equipeEdicao]; [nova[i - 1], nova[i]] = [nova[i], nova[i - 1]]; setEquipeEdicao(nova) }} disabled={!equipeEdicao[i - 1]?.livre} style={{ background: "none", border: "none", color: equipeEdicao[i - 1]?.livre ? "#888" : "#ddd", cursor: equipeEdicao[i - 1]?.livre ? "pointer" : "default", fontSize: "12px", padding: "10px 2px" }} title="Mover para cima">▲</button><button onClick={() => { const nova = [...equipeEdicao]; [nova[i], nova[i + 1]] = [nova[i + 1], nova[i]]; setEquipeEdicao(nova) }} disabled={!equipeEdicao[i + 1]?.livre} style={{ background: "none", border: "none", color: equipeEdicao[i + 1]?.livre ? "#888" : "#ddd", cursor: equipeEdicao[i + 1]?.livre ? "pointer" : "default", fontSize: "12px", padding: "10px 2px" }} title="Mover para baixo">▼</button><button onClick={() => removerLinhaEquipe(i)} style={{ background: "none", border: "none", color: "#cc0000", cursor: "pointer", fontSize: "16px", padding: "10px 4px" }} title="Remover">✕</button>
                    </div>
                  </div>
                )
              }
              return (
                <div key={i}>
                  {mostrarDivisor && (() => {
                    const iMusica = equipeEdicao.findIndex(r => r.essencial && r.funcao === "Música Original")
                    if (iMusica < 0) return null
                    return (
                      <label style={{ display: "flex", alignItems: "center", gap: "8px", margin: "2px 0 0 158px", fontSize: "14px", color: "#444", cursor: "pointer" }}>
                        <input type="checkbox" checked={equipeEdicao[iMusica].cancoes === true}
                          onChange={e => { const nova = [...equipeEdicao]; nova[iMusica] = { ...nova[iMusica], cancoes: e.target.checked }; setEquipeEdicao(nova) }} />
                        Música Original: são canções que já existiam (aparece como "Canções")
                      </label>
                    )
                  })()}
                  {mostrarDivisor && <div style={{ borderTop: "1px solid #eee", margin: "14px 0 12px" }} />}
                  <div style={{ display: "flex", gap: "8px", marginBottom: "8px", alignItems: "center" }}>
                    <span style={{ width: "150px", fontSize: "14px", fontWeight: item.essencial ? "600" : "400", color: item.essencial ? "#1a1a1a" : "#444", flexShrink: 0 }}>{item.funcao}</span>
                    <input type="text" placeholder="Nomes (separados por vírgula)" value={item.nomesTexto} onChange={e => mudarNomes(i, e.target.value)} style={inputEquipeStyle} />
                  </div>
                </div>
              )
            })}
            <button onClick={adicionarCargoLivre} style={{ background: "none", border: "1px dashed #ccc", borderRadius: "6px", padding: "8px 16px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", color: "#888", cursor: "pointer", marginTop: "4px" }}>
              + Adicionar cargo
            </button>
          </div>

          {campo("Elenco de estreia", "elenco", true)}
          {campo("Elenco adicional", "elencoAdicional", true)}
          <CampoPersonagens form={formEdicao} setForm={setFormEdicao} />

          {/* Editor de músicos por local */}
          <div style={{ marginBottom: "20px" }}>
            <label style={{ display: "block", fontSize: "13px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "10px" }}>
              Músicos (por local)
            </label>
            {musicosEdicao.map((item, i) => (
              <div key={i} style={{ display: "flex", gap: "8px", marginBottom: "8px", alignItems: "flex-start" }}>
                <input type="text" placeholder="Local (ex: São Paulo)" value={item.local}
                  onChange={e => { const novo = [...musicosEdicao]; novo[i] = { ...novo[i], local: e.target.value }; setMusicosEdicao(novo) }}
                  style={{ width: "160px", padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", flexShrink: 0 }} />
                <textarea placeholder="Nomes (separados por vírgula)" value={item.nomesTexto} rows={3}
                  onChange={e => { const novo = [...musicosEdicao]; novo[i] = { ...novo[i], nomesTexto: e.target.value }; setMusicosEdicao(novo) }}
                  style={{ flex: 1, padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", resize: "vertical", lineHeight: 1.5 }} />
                <button onClick={() => setMusicosEdicao(musicosEdicao.filter((_, idx) => idx !== i))}
                  style={{ background: "none", border: "none", color: "#cc0000", cursor: "pointer", fontSize: "16px", padding: "10px 4px" }} title="Remover">✕</button>
              </div>
            ))}
            <button onClick={() => setMusicosEdicao([...musicosEdicao, { local: "", nomesTexto: "" }])}
              style={{ background: "none", border: "1px dashed #ccc", borderRadius: "6px", padding: "8px 16px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", color: "#888", cursor: "pointer" }}>
              + Adicionar local
            </button>
          </div>

          {campo("Ano", "ano")}
          <CampoDuracao form={formEdicao} setForm={setFormEdicao} />
          {campo("Teatro de estreia", "teatro")}

          {/* Editor de teatros */}
          <div style={{ marginBottom: "20px" }}>
            <label style={{ display: "block", fontSize: "13px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "10px" }}>
              Teatros (o primeiro da lista é considerado a estreia)
            </label>
            {teatrosAdicionais.map((item, i) => (
              <div key={i} style={{ display: "flex", gap: "8px", marginBottom: "8px", alignItems: "flex-start" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                  <button onClick={() => moverTeatro(i, -1)} disabled={i === 0}
                    style={{ background: "none", border: "1px solid #e8e8e4", borderRadius: "4px", padding: "2px 6px", cursor: i === 0 ? "default" : "pointer", color: i === 0 ? "#ddd" : "#888", fontSize: "12px" }} title="Mover para cima">▲</button>
                  <button onClick={() => moverTeatro(i, 1)} disabled={i === teatrosAdicionais.length - 1}
                    style={{ background: "none", border: "1px solid #e8e8e4", borderRadius: "4px", padding: "2px 6px", cursor: i === teatrosAdicionais.length - 1 ? "default" : "pointer", color: i === teatrosAdicionais.length - 1 ? "#ddd" : "#888", fontSize: "12px" }} title="Mover para baixo">▼</button>
                </div>
                <input type="text" placeholder="Ano" value={item.ano}
                  onChange={e => { const novo = [...teatrosAdicionais]; novo[i] = { ...novo[i], ano: e.target.value }; setTeatrosAdicionais(novo) }}
                  style={{ width: "90px", padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none" }} />
                <input type="text" placeholder="Teatros (separados por vírgula)" value={item.teatrosTexto}
                  onChange={e => { const novo = [...teatrosAdicionais]; novo[i] = { ...novo[i], teatrosTexto: e.target.value }; setTeatrosAdicionais(novo) }}
                  style={{ flex: 1, padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none" }} />
                <button onClick={() => setTeatrosAdicionais(teatrosAdicionais.filter((_, idx) => idx !== i))}
                  style={{ background: "none", border: "none", color: "#cc0000", cursor: "pointer", fontSize: "16px", padding: "10px 4px" }} title="Remover">✕</button>
              </div>
            ))}
            <button onClick={() => setTeatrosAdicionais([...teatrosAdicionais, { ano: "", teatrosTexto: "" }])}
              style={{ background: "none", border: "1px dashed #ccc", borderRadius: "6px", padding: "8px 16px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", color: "#888", cursor: "pointer" }}>
              + Adicionar teatro
            </button>
          </div>

          {/* Editor do Em cartaz (temporadas com datas, horários e ingressos) */}
          <div style={{ marginBottom: "20px", background: "#fafaf7", border: "1px solid #e8e8e4", borderRadius: "10px", padding: "16px" }}>
            <label style={{ display: "block", fontSize: "13px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "6px" }}>
              Em cartaz (temporadas)
            </label>
            <p style={{ fontSize: "13px", color: "#888", marginTop: 0, marginBottom: "12px", lineHeight: 1.5 }}>
              O musical entra no carrossel EM CARTAZ 30 dias antes do início (com "Estreia") e sai sozinho depois do fim. Sem início, conta como já estreado. Sem fim, fica até você preencher. Depois de salvar, clique em "Atualizar índice da Home" no /admin.
            </p>
            <datalist id="teatros-cadastrados">
              {TEATROS_CADASTRADOS.map(t => <option key={t.id} value={t.nomeOficial} />)}
            </datalist>
            {temporadasEdicao.map((item, i) => {
              const mudar = (chave, valor) => { const novo = [...temporadasEdicao]; novo[i] = { ...novo[i], [chave]: valor }; setTemporadasEdicao(novo) }
              const teatroAchado = item.teatro.trim() ? encontrarTeatroPorNome(item.teatro) : null
              const estiloCampo = { width: "100%", minWidth: 0, maxWidth: "100%", display: "block", boxSizing: "border-box", padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", background: "#fff" }
              const rotulo = { display: "block", fontSize: "13px", color: "#666", marginBottom: "4px" }
              return (
                <div key={i} style={{ background: "#fff", border: "1px solid #e8e8e4", borderRadius: "8px", padding: "12px", marginBottom: "10px" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: "10px" }}>
                    <div style={{ gridColumn: "1 / -1" }}>
                      <label style={rotulo}>Teatro</label>
                      <input type="text" list="teatros-cadastrados" value={item.teatro} onChange={e => mudar("teatro", e.target.value)} placeholder="ex: Teatro Santander" style={estiloCampo} />
                      {item.teatro.trim() && (
                        teatroAchado
                          ? <p style={{ fontSize: "13px", color: "#888", margin: "4px 0 0" }}>{teatroAchado.cidade}</p>
                          : <p style={{ fontSize: "13px", color: "#cc7a00", margin: "4px 0 0" }}>Este teatro não está cadastrado: a cidade e o endereço não vão aparecer.</p>
                      )}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <label style={rotulo}>Início (opcional)</label>
                      <input type="date" value={item.inicio} onChange={e => mudar("inicio", e.target.value)} style={estiloCampo} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <label style={rotulo}>Fim (opcional)</label>
                      <input type="date" value={item.fim} onChange={e => mudar("fim", e.target.value)} style={estiloCampo} />
                    </div>
                    <div style={{ gridColumn: "1 / -1" }}>
                      <label style={rotulo}>Horários</label>
                      <input type="text" value={item.horarios} onChange={e => mudar("horarios", e.target.value)} placeholder="ex: Qui e sex 20h · Sáb 16h e 20h · Dom 15h e 19h" style={estiloCampo} />
                    </div>
                    <div style={{ gridColumn: "1 / -1" }}>
                      <label style={rotulo}>Link de ingressos</label>
                      <input type="text" value={item.linkIngressos} onChange={e => mudar("linkIngressos", e.target.value)} placeholder="https://..." style={estiloCampo} />
                    </div>
                  </div>
                  {item.teatro.trim() && !item.inicio && !item.fim && (
                    <p style={{ fontSize: "13px", color: "#cc7a00", margin: "8px 0 0" }}>Sem início e sem fim, o musical fica no carrossel até você preencher o fim ou remover a temporada.</p>
                  )}
                  {item.inicio && item.fim && item.fim < item.inicio && (
                    <p style={{ fontSize: "13px", color: "#cc0000", margin: "8px 0 0" }}>O fim está antes do início.</p>
                  )}
                  <button onClick={() => setTemporadasEdicao(temporadasEdicao.filter((_, idx) => idx !== i))}
                    style={{ background: "none", border: "none", padding: "8px 0 0", fontFamily: "var(--fonte-corpo)", fontSize: "13px", color: "#cc0000", cursor: "pointer" }}>
                    Remover temporada
                  </button>
                </div>
              )
            })}
            <button onClick={() => setTemporadasEdicao([...temporadasEdicao, { teatro: "", inicio: "", fim: "", horarios: "", linkIngressos: "" }])}
              style={{ background: "none", border: "1px dashed #ccc", borderRadius: "6px", padding: "8px 16px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", color: "#888", cursor: "pointer" }}>
              + Adicionar temporada
            </button>
          </div>

          {/* Editor de músicas */}
          <div style={{ marginBottom: "20px" }}>
            <label style={{ display: "block", fontSize: "13px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "6px" }}>
              Músicas
            </label>
            <p style={{ fontSize: "13px", color: "#aaa", marginTop: 0, marginBottom: "8px", lineHeight: 1.5 }}>
              Uma por linha, com o título em português da montagem. Em musicais de dois atos, uma linha só com --- separa o primeiro do segundo.
            </p>
            <textarea value={formEdicao.musicas || ""} onChange={e => setFormEdicao(prev => ({ ...prev, musicas: e.target.value }))} rows={12}
              placeholder={"Abertura\nPrimeira música\n---\nEntreato\nSegunda música"}
              style={{ width: "100%", padding: "10px 14px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", outline: "none", resize: "vertical", lineHeight: 1.5 }} />
          </div>

<div style={{ marginBottom: "16px" }}>
            <label style={{ display: "block", fontSize: "13px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "6px" }}>
              Capa
            </label>
            <div style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: "8px" }}>
              <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", background: enviandoCapa ? "#ccc" : "#1a1a1a", color: "#F5C518", borderRadius: "8px", padding: "10px 18px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", fontWeight: "600", cursor: enviandoCapa ? "wait" : "pointer" }}>
                {enviandoCapa ? "Enviando..." : "📤 Enviar imagem"}
                <input
                  type="file"
                  accept="image/*"
                  disabled={enviandoCapa}
                  onChange={e => { fazerUploadCapa(e.target.files[0]); e.target.value = "" }}
                  style={{ display: "none" }}
                />
              </label>
              <span style={{ fontSize: "13px", color: "#aaa" }}>ou cole uma URL abaixo</span>
            </div>
            <input
              type="text"
              value={formEdicao.capa || ""}
              onChange={e => setFormEdicao(prev => ({ ...prev, capa: e.target.value }))}
              placeholder="https://..."
              style={{ width: "100%", padding: "10px 14px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", outline: "none" }}
            />
          </div>
          {campo("Galeria de fotos (uma URL por linha — opcional: url | crédito)", "galeria", true)}
          {campo("Vídeos do YouTube (um link por linha — opcional: link | título)", "videos", true)}
          {campo("Link do programa digital (Google Drive)", "programaDigital")}
          {campo("Links do álbum gravado (um por linha — só gravação da montagem brasileira)", "linkAlbum", true)}

          {/* Editor de prêmios (só vitórias) */}
          <div style={{ marginBottom: "20px" }}>
            <label style={{ display: "block", fontSize: "13px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "10px" }}>
              Prêmios (só vitórias)
            </label>
            {premiosEdicao.map((item, i) => (
              <div key={i} style={{ display: "flex", gap: "8px", marginBottom: "8px", alignItems: "center" }}>
                <input type="text" placeholder="Nome do prêmio" value={item.nome}
                  onChange={e => { const novo = [...premiosEdicao]; novo[i] = { ...novo[i], nome: e.target.value }; setPremiosEdicao(novo) }}
                  style={{ flex: 2, padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none" }} />
                <input type="text" placeholder="Ano" value={item.ano}
                  onChange={e => { const novo = [...premiosEdicao]; novo[i] = { ...novo[i], ano: e.target.value }; setPremiosEdicao(novo) }}
                  style={{ width: "90px", padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", flexShrink: 0 }} />
                <input type="text" placeholder="Categoria" value={item.categoria}
                  onChange={e => { const novo = [...premiosEdicao]; novo[i] = { ...novo[i], categoria: e.target.value }; setPremiosEdicao(novo) }}
                  style={{ flex: 2, padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none" }} />
                <button onClick={() => setPremiosEdicao(premiosEdicao.filter((_, idx) => idx !== i))}
                  style={{ background: "none", border: "none", color: "#cc0000", cursor: "pointer", fontSize: "16px", padding: "10px 4px" }} title="Remover">✕</button>
              </div>
            ))}
            <button onClick={() => setPremiosEdicao([...premiosEdicao, { nome: "", ano: "", categoria: "" }])}
              style={{ background: "none", border: "1px dashed #ccc", borderRadius: "6px", padding: "8px 16px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", color: "#888", cursor: "pointer" }}>
              + Adicionar prêmio
            </button>
          </div>

          {/* Editor de fontes */}
          <div style={{ marginBottom: "20px" }}>
            <label style={{ display: "block", fontSize: "13px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "10px" }}>
              Fontes (de onde a informação foi tirada)
            </label>
            {fontesEdicao.map((item, i) => (
              <div key={i} style={{ display: "flex", gap: "8px", marginBottom: "8px", alignItems: "center" }}>
                <input type="text" placeholder="Descrição (ex: Folha de S.Paulo, 12/03/1998)" value={item.descricao}
                  onChange={e => { const novo = [...fontesEdicao]; novo[i] = { ...novo[i], descricao: e.target.value }; setFontesEdicao(novo) }}
                  style={{ flex: 1, padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none" }} />
                <input type="text" placeholder="Link (opcional)" value={item.link}
                  onChange={e => { const novo = [...fontesEdicao]; novo[i] = { ...novo[i], link: e.target.value }; setFontesEdicao(novo) }}
                  style={{ width: "200px", padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", flexShrink: 0 }} />
                <button onClick={() => setFontesEdicao(fontesEdicao.filter((_, idx) => idx !== i))}
                  style={{ background: "none", border: "none", color: "#cc0000", cursor: "pointer", fontSize: "16px", padding: "10px 4px" }} title="Remover">✕</button>
              </div>
            ))}
            <button onClick={() => setFontesEdicao([...fontesEdicao, { descricao: "", link: "" }])}
              style={{ background: "none", border: "1px dashed #ccc", borderRadius: "6px", padding: "8px 16px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", color: "#888", cursor: "pointer" }}>
              + Adicionar fonte
            </button>
          </div>

          {/* Editor de curiosidades */}
          <div style={{ marginBottom: "20px" }}>
            <label style={{ display: "block", fontSize: "13px", fontWeight: "500", color: "#888", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "10px" }}>
              Curiosidades
            </label>
            {curiosidadesEdicao.map((texto, i) => (
              <div key={i} style={{ display: "flex", gap: "8px", marginBottom: "8px", alignItems: "flex-start" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                  <button onClick={() => moverCuriosidade(i, -1)} disabled={i === 0}
                    style={{ background: "none", border: "1px solid #e8e8e4", borderRadius: "4px", padding: "2px 6px", cursor: i === 0 ? "default" : "pointer", color: i === 0 ? "#ddd" : "#888", fontSize: "12px" }} title="Mover para cima">▲</button>
                  <button onClick={() => moverCuriosidade(i, 1)} disabled={i === curiosidadesEdicao.length - 1}
                    style={{ background: "none", border: "1px solid #e8e8e4", borderRadius: "4px", padding: "2px 6px", cursor: i === curiosidadesEdicao.length - 1 ? "default" : "pointer", color: i === curiosidadesEdicao.length - 1 ? "#ddd" : "#888", fontSize: "12px" }} title="Mover para baixo">▼</button>
                </div>
                <textarea placeholder="Curiosidade" value={texto} rows={2}
                  onChange={e => { const novo = [...curiosidadesEdicao]; novo[i] = e.target.value; setCuriosidadesEdicao(novo) }}
                  style={{ flex: 1, padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", outline: "none", resize: "vertical", lineHeight: 1.5 }} />
                <button onClick={() => setCuriosidadesEdicao(curiosidadesEdicao.filter((_, idx) => idx !== i))}
                  style={{ background: "none", border: "none", color: "#cc0000", cursor: "pointer", fontSize: "16px", padding: "10px 4px" }} title="Remover">✕</button>
              </div>
            ))}
            <button onClick={() => setCuriosidadesEdicao([...curiosidadesEdicao, ""])}
              style={{ background: "none", border: "1px dashed #ccc", borderRadius: "6px", padding: "8px 16px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", color: "#888", cursor: "pointer" }}>
              + Adicionar curiosidade
            </button>
          </div>

          {/* Frase do Museu: só aparece em musicais marcados como "No Museu" */}
          {musical.museu === true && (
            <div style={{ marginBottom: "20px", background: "#fafaf7", border: "1px solid #e8e8e4", borderRadius: "10px", padding: "16px" }}>
              <label htmlFor="frase-museu" style={{ display: "block", fontSize: "15px", fontWeight: "600", color: "#1a1a1a", marginBottom: "4px" }}>
                Frase do Museu
              </label>
              <p style={{ fontSize: "14px", color: "#666", marginTop: 0, marginBottom: "10px", lineHeight: 1.5 }}>
                Aparece embaixo do cartaz na linha do tempo. O ideal é uma frase de até 130 caracteres. Depois de salvar, clique em "Atualizar índice da Home" no /admin.
              </p>
              <textarea id="frase-museu" value={formEdicao.fraseMuseu || ""} rows={3} maxLength={180}
                onChange={e => setFormEdicao(prev => ({ ...prev, fraseMuseu: e.target.value }))}
                style={{ width: "100%", boxSizing: "border-box", padding: "10px 14px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", outline: "none", resize: "vertical", lineHeight: 1.5, background: "#fff" }} />
              <p style={{ fontSize: "14px", color: (formEdicao.fraseMuseu || "").length > 130 ? "#b04600" : "#888", margin: "4px 0 0" }}>
                {(formEdicao.fraseMuseu || "").length} de 130
              </p>
            </div>
          )}

          {formEdicao.capa && (
            <img src={otimizarImagem(formEdicao.capa, 160)} alt="Preview" style={{ width: "80px", height: "110px", objectFit: "cover", borderRadius: "6px", border: "1px solid #e8e8e4", marginBottom: "16px" }} />
          )}
          <div style={{ display: "flex", gap: "12px" }}>
            <button className="btn-comentar" onClick={salvarEdicaoMusical}>Salvar alterações</button>
            <button className="btn-sair" onClick={() => setEditandoMusical(false)}>Cancelar</button>
          </div>
        </div>
      ) : (
        <>
          {/* ── BLOCO PRINCIPAL: pôster + ficha técnica ── */}
          <div className="musical-header">
            <div className="musical-poster">
              {musical.capa
                ? <img src={otimizarImagem(musical.capa, 500)} alt={musical.titulo} style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "8px" }} />
                : musical.titulo}
            </div>
            <div>
              <h1 className="musical-titulo">{musical.titulo}</h1>

              {musical.tituloOriginal && (
                <p style={{ fontSize: "16px", color: "#888", fontStyle: "italic", marginBottom: "12px", marginTop: "-4px" }}>
                  {musical.tituloOriginal}
                </p>
              )}

              {(musical.tipoObra || "Musical") !== "Musical" && (
                <div style={{ marginBottom: "14px" }}>
                  <span
                    title="Peça de teatro com música incorporada, sem estrutura de musical."
                    style={{
                      display: "inline-flex", alignItems: "center", gap: "6px",
                      background: "#0a2c59", color: "#F5C518",
                      fontSize: "12px", fontWeight: "600", letterSpacing: "0.3px",
                      padding: "4px 12px", borderRadius: "999px", cursor: "help"
                    }}>
                    🎭 {musical.tipoObra}
                  </span>
                </div>
              )}


              {musical.recomendadoMC && (
                <div style={{ marginBottom: "16px" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", background: "#2e2e2e", borderRadius: "999px", padding: "5px 20px 5px 5px" }}>
                    <span style={{ width: "38px", height: "38px", borderRadius: "50%", background: "#0a2c59", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: "18px", marginRight: "12px", flexShrink: 0 }}>👍</span>
                    <span>
                      <span style={{ display: "block", fontSize: "13px", fontWeight: "700", color: "#ffffff", letterSpacing: "0.4px", lineHeight: 1.2 }}>RECOMENDADO</span>
                      <span style={{ display: "block", fontSize: "10px", fontWeight: "700", color: "#F5C518", letterSpacing: "0.4px", lineHeight: 1.2 }}>POR MUSICAL CAST</span>
                    </span>
                  </span>
                </div>
              )}

              <p style={{ fontSize: "15px", color: "#444", marginBottom: "6px" }}>
                <strong style={{ color: "#1a1a1a" }}>Direção:</strong>{" "}
                {itemDirecao ? nomesClicaveis(itemDirecao.nomes.join(", ")) : (nomesClicaveis(musical.direcao) || "—")}
              </p>
              {(itemDirecaoMusical || musical.direcaoMusical) && (
                <p style={{ fontSize: "15px", color: "#444", marginBottom: "6px" }}>
                  <strong style={{ color: "#1a1a1a" }}>Direção musical:</strong>{" "}
                  {itemDirecaoMusical ? nomesClicaveis(itemDirecaoMusical.nomes.join(", ")) : nomesClicaveis(musical.direcaoMusical)}
                </p>
              )}
              {itemCoreografia && (
                <p style={{ fontSize: "15px", color: "#444", marginBottom: "6px" }}>
                  <strong style={{ color: "#1a1a1a" }}>Coreografia:</strong>{" "}{nomesClicaveis(itemCoreografia.nomes.join(", "))}
                </p>
              )}
              {musical.textoOriginal && (
                <p style={{ fontSize: "15px", color: "#444", marginBottom: "6px" }}>
                  <strong style={{ color: "#1a1a1a" }}>Texto original:</strong>{" "}{nomesClicaveis(musical.textoOriginal)}
                </p>
              )}
              {musical.musicaOriginal && (
                <p style={{ fontSize: "15px", color: "#444", marginBottom: "6px" }}>
                  <strong style={{ color: "#1a1a1a" }}>{rotuloMusica(musical)}:</strong>{" "}{nomesClicaveis(musical.musicaOriginal)}
                </p>
              )}
              {musical.versionista && (
                <p style={{ fontSize: "15px", color: "#444", marginBottom: "6px" }}>
                  <strong style={{ color: "#1a1a1a" }}>Versionista:</strong>{" "}{nomesClicaveis(musical.versionista)}
                </p>
              )}
              {musical.producao && (
                <p style={{ fontSize: "15px", color: "#444", marginBottom: "6px" }}>
                  <strong style={{ color: "#1a1a1a" }}>Produção:</strong>{" "}{nomesClicaveis(musical.producao)}
                </p>
              )}

              {formatarDuracao(musical) && (
                <p style={{ fontSize: "15px", color: "#444", marginBottom: "6px" }}>
                  <strong style={{ color: "#1a1a1a" }}>Duração:</strong>{" "}{formatarDuracao(musical)}
                </p>
              )}

              {/* Teatros */}
              {(musical.teatros?.length > 0 || musical.teatro) && (() => {
                const listaBase = musical.teatros && musical.teatros.length > 0
                  ? musical.teatros
                  : musical.teatro ? [{ ano: musical.ano || "", teatros: [musical.teatro] }, ...(musical.teatrosAdicionais || [])] : []
                const linhas = listaBase.map((item, i) => ({ ...item, estreia: i === 0 }))
                return (
                  <div style={{ marginTop: "10px" }}>
                    <p style={{ fontSize: "15px", color: "#444", marginBottom: "6px" }}><strong style={{ color: "#1a1a1a" }}>Teatros:</strong></p>
                    <div style={{ display: "flex", flexDirection: "column", gap: "4px", paddingLeft: "4px" }}>
                      {linhas.map((item, i) => {
                        const porCidade = {}
                        item.teatros.forEach(nomeTeatro => {
                          const t = encontrarTeatroPorNome(nomeTeatro)
                          const cidade = t ? t.cidade.split(" – ")[0] : null
                          const chave = cidade || "?"
                          if (!porCidade[chave]) porCidade[chave] = []
                          porCidade[chave].push({ nome: nomeTeatro, id: t?.id })
                        })
                        return (
                          <div key={i} style={{ display: "flex", gap: "14px", alignItems: "baseline", fontSize: "14px" }}>
                            <span style={{ fontWeight: "500", color: "#1a1a1a", minWidth: "40px" }}>{item.ano}</span>
                            <span style={{ color: "#666" }}>
                              {Object.entries(porCidade).map(([cidade, lista], j) => (
                                <span key={cidade}>
                                  {j > 0 && " / "}
                                  {lista.map((t, k) => (
                                    <span key={k}>
                                      {k > 0 && ", "}
                                      {t.id ? <Link to={`/teatro/${t.id}`} style={{ color: "#b8960a", textDecoration: "none" }}>{t.nome}</Link> : t.nome}
                                    </span>
                                  ))}
                                  {cidade !== "?" && <span style={{ color: "#999" }}> — {cidade}</span>}
                                </span>
                              ))}
                              {item.estreia && <span style={{ fontSize: "12px", color: "#999" }}> (estreia)</span>}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })()}

              {totalGostei > 0 && (
                <p style={{ fontSize: "14px", color: "#666", marginTop: "16px", paddingTop: "12px", borderTop: "1px solid #e8e8e4", display: "flex", alignItems: "center", gap: "6px" }}>
                  <span style={{ fontSize: "15px" }}>👍</span>
                  <span><strong style={{ color: "#1a1a1a", fontWeight: "600" }}>{totalGostei} {totalGostei === 1 ? "pessoa" : "pessoas"}</strong> {totalGostei === 1 ? "recomenda" : "recomendam"}</span>
                </p>
              )}

              {ehAdmin(usuario) && (
                <div style={{ display: "flex", gap: "8px", marginTop: "16px", flexWrap: "wrap" }}>
                  <button onClick={abrirEdicao} style={{ background: "none", border: "1px solid #ddd", borderRadius: "6px", padding: "5px 12px", fontFamily: "var(--fonte-corpo)", fontSize: "12px", color: "#aaa", cursor: "pointer" }}>✏️ Editar</button>
                  <button onClick={toggleDestaque} style={{ background: musical.destaque ? "#F5C518" : "none", border: "1px solid #ddd", borderRadius: "6px", padding: "5px 12px", fontFamily: "var(--fonte-corpo)", fontSize: "12px", color: musical.destaque ? "#1a1a1a" : "#aaa", cursor: "pointer" }}>
                    {musical.destaque ? "★ Em destaque" : "☆ Destaque"}
                  </button>
                  <button onClick={toggleMuseu} style={{ background: musical.museu ? "#F5C518" : "none", border: "1px solid #ddd", borderRadius: "6px", padding: "5px 12px", fontFamily: "var(--fonte-corpo)", fontSize: "12px", color: musical.museu ? "#1a1a1a" : "#aaa", cursor: "pointer" }}>
                    {musical.museu ? "✓ No Museu" : "Museu"}
                  </button>
                  <button onClick={toggleRecomendadoMC} style={{ background: musical.recomendadoMC ? "#F5C518" : "none", border: "1px solid #ddd", borderRadius: "6px", padding: "5px 12px", fontFamily: "var(--fonte-corpo)", fontSize: "12px", color: musical.recomendadoMC ? "#1a1a1a" : "#aaa", cursor: "pointer" }}>
                    {musical.recomendadoMC ? "✓ Recomendado MC" : "Recomendar (MC)"}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* ── BOTÕES DE AÇÃO ── */}
          <div style={{ display: "flex", gap: "12px", marginBottom: "20px", flexWrap: "wrap" }}>
            <button onClick={toggleJaVi}
              style={{ display: "inline-flex", alignItems: "center", gap: "8px", background: jaVi ? "#1a1a1a" : "transparent", color: jaVi ? "#F5C518" : "#888", border: "1px solid", borderColor: jaVi ? "#1a1a1a" : "#ccc", borderRadius: "6px", padding: "8px 16px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", cursor: "pointer" }}>
              {jaVi ? "✓ Já vi" : "Já vi"}
            </button>
            <button onClick={toggleQueroVer}
              style={{ display: "inline-flex", alignItems: "center", gap: "8px", background: queroVer ? "#F5C518" : "transparent", color: queroVer ? "#1a1a1a" : "#888", border: "1px solid", borderColor: queroVer ? "#F5C518" : "#ccc", borderRadius: "6px", padding: "8px 16px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", cursor: "pointer" }}>
              {queroVer ? "✓ Não vi" : "+ Não vi"}
            </button>
            <button onClick={() => { navigator.clipboard.writeText(window.location.href); mostrarToast("Link copiado!") }}
              style={{ display: "inline-flex", alignItems: "center", gap: "8px", background: "transparent", color: "#888", border: "1px solid #ccc", borderRadius: "6px", padding: "8px 16px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", cursor: "pointer" }}>
              🔗 Copiar link
            </button>
            {musical.programaDigital && (
              <a href={musical.programaDigital} target="_blank" rel="noopener noreferrer"
                style={{ display: "inline-flex", alignItems: "center", gap: "8px", background: "#F5C518", color: "#1a1a1a", border: "1px solid #F5C518", borderRadius: "6px", padding: "8px 16px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", textDecoration: "none", fontWeight: "500" }}>
                📄 Programa digital
              </a>
            )}
          </div>

          {/* ── SESSÕES (ingressos) ── */}
          {/* Aparece depois do "Já vi" (avaliar também marca "Já vi").
              Fica recolhida num botão; os ingressos só aparecem ao clicar. */}
          {usuario && jaVi && (() => {
            const hoje = hojeSP()
            const numeros = numerarSessoes(sessoes, hoje)
            const total = sessoes.length
            const resumo = total === 0
              ? "Guarde aqui o ingresso da sessão que você viu."
              : `${total} ${total === 1 ? "sessão registrada" : "sessões registradas"} · última em ${formatarDataIngresso(sessoes[0].data)}`
            const clicarBotao = () => {
              if (total === 0) { mostrarFormSessao ? fecharFormSessao() : abrirFormSessao(); return }
              setMostrarTodosIngressos(prev => !prev)
            }
            const rotuloCampo = { display: "block", fontSize: "14px", color: "#555", marginBottom: "4px" }
            const estiloCampoSessao = { width: "100%", boxSizing: "border-box", padding: "9px 10px", border: "1px solid #d9d4c8", borderRadius: "6px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", outline: "none", background: "#fff" }
            return (
              <div style={{ marginBottom: "32px" }}>
                <BotaoIngressos total={total} resumo={resumo} aberto={mostrarTodosIngressos || (total === 0 && mostrarFormSessao)} onClick={clicarBotao} />

                {mostrarTodosIngressos && total > 0 && (
                  <div style={{ marginTop: "18px" }}>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 340px), 1fr))", gap: "18px", marginBottom: "14px" }}>
                      {sessoes.map(s => (
                        <div key={s.id}>
                          <Ingresso
                            titulo={musical.titulo}
                            teatro={s.teatro || teatroUnico}
                            data={s.data}
                            horario={s.horario}
                            assento={s.assento}
                            vez={numeros[s.id]}
                            emBreve={s.data > hoje}
                            privado={!s.publico}
                          />
                          <button onClick={() => deletarSessao(s.id)}
                            style={{ background: "none", border: "none", padding: "6px 0 0", fontFamily: "var(--fonte-corpo)", fontSize: "13px", color: "#999", cursor: "pointer", textDecoration: "underline" }}>
                            Remover
                          </button>
                        </div>
                      ))}
                    </div>
                    {!mostrarFormSessao && (
                      <button onClick={abrirFormSessao}
                        style={{ display: "inline-flex", alignItems: "center", gap: "8px", background: "transparent", color: "#0a2c59", border: "1.5px solid #0a2c59", borderRadius: "8px", padding: "10px 18px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", fontWeight: 600, cursor: "pointer" }}>
                        + Registrar outra sessão
                      </button>
                    )}
                  </div>
                )}

                {mostrarFormSessao && (
                  <div style={{ background: "#fff", border: "1px solid #e2ddd2", borderRadius: "10px", padding: "16px", maxWidth: "560px", boxSizing: "border-box", marginTop: "14px" }}>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "12px" }}>
                      <div>
                        <label style={rotuloCampo}>Data</label>
                        <input type="date" value={novaData} onChange={e => setNovaData(e.target.value)} style={estiloCampoSessao} />
                      </div>
                      <div>
                        <label style={rotuloCampo}>Horário (opcional)</label>
                        <input type="time" value={novoHorario} onChange={e => setNovoHorario(e.target.value)} style={estiloCampoSessao} />
                      </div>
                      <div style={{ gridColumn: "1 / -1" }}>
                        <label style={rotuloCampo}>Teatro (opcional)</label>
                        <input type="text" list="teatros-do-musical" value={novoTeatro} onChange={e => setNovoTeatro(e.target.value)} placeholder="ex: Teatro Santander" style={estiloCampoSessao} />
                        <datalist id="teatros-do-musical">
                          {teatrosSessao.map(t => <option key={t} value={t} />)}
                        </datalist>
                      </div>
                      <div style={{ gridColumn: "1 / -1" }}>
                        <label style={rotuloCampo}>Assento (opcional)</label>
                        <input type="text" value={novoAssento} onChange={e => setNovoAssento(e.target.value)} placeholder="ex: Plateia A, fileira 10, cadeira 5" style={estiloCampoSessao} />
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "14px" }}>
                      <span style={{ fontSize: "14px", color: "#555" }}>{novaSessaoPublica ? "Público: aparece no seu perfil" : "Privado: só você vê"}</span>
                      <div onClick={() => setNovaSessaoPublica(prev => !prev)}
                        style={{ width: "40px", height: "22px", borderRadius: "11px", cursor: "pointer", backgroundColor: novaSessaoPublica ? "#F5C518" : "#ccc", position: "relative", transition: "background 0.2s", flexShrink: 0 }}>
                        <div style={{ width: "16px", height: "16px", borderRadius: "50%", backgroundColor: "#fff", position: "absolute", top: "3px", left: novaSessaoPublica ? "21px" : "3px", transition: "left 0.2s" }} />
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "10px" }}>
                      <button onClick={salvarSessao} disabled={salvandoSessao} className="btn-comentar" style={{ fontSize: "14px", padding: "8px 18px" }}>{salvandoSessao ? "Salvando..." : "Salvar"}</button>
                      <button onClick={fecharFormSessao} className="btn-sair" style={{ fontSize: "14px", padding: "8px 18px" }}>Cancelar</button>
                    </div>
                  </div>
                )}
              </div>
            )
          })()}

          {/* ── SINOPSE ── */}
          {musical.sinopse && (
            <div style={{ marginBottom: "24px" }}>
              <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "21px", fontWeight: "500", color: "var(--cor-titulo)", lineHeight: 1.3, marginBottom: "8px" }}>Sinopse</p>
              <p className="sinopse" style={{ fontSize: "16px", marginBottom: 0 }}>{musical.sinopse}</p>
            </div>
          )}

          <hr className="divider" />

          {/* ── ELENCO (chips) ── */}
          {temPersonagens(musical) && <ElencoComPersonagens musical={musical} />}
          {!temPersonagens(musical) && musical.elenco && (
            <div style={{ marginBottom: "24px" }}>
              <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "21px", fontWeight: "500", color: "var(--cor-titulo)", lineHeight: 1.3, marginBottom: "8px" }}>Elenco de estreia</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                {musical.elenco.split(",").map(nome => {
                  const n = nome.trim()
                  return <Link key={n} to={"/pessoa/" + encodeURIComponent(n)} style={{ display: "inline-flex", alignItems: "center", padding: "5px 12px", borderRadius: "999px", fontSize: "13px", border: "1px solid #F5C518", background: "#FFF8E1", color: "#7a5f00", textDecoration: "none" }}>{n}</Link>
                })}
              </div>
            </div>
          )}

          {!temPersonagens(musical) && musical.elencoAdicional && (
            <div style={{ marginBottom: "24px" }}>
              <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "21px", fontWeight: "500", color: "var(--cor-titulo)", lineHeight: 1.3, marginBottom: "8px" }}>Elenco adicional</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                {musical.elencoAdicional.split(",").map(nome => {
                  const n = nome.trim()
                  return <Link key={n} to={"/pessoa/" + encodeURIComponent(n)} style={{ display: "inline-flex", alignItems: "center", padding: "5px 12px", borderRadius: "999px", fontSize: "13px", border: "1px solid #F5C518", background: "#FFF8E1", color: "#7a5f00", textDecoration: "none" }}>{n}</Link>
                })}
              </div>
            </div>
          )}

          {/* ── EQUIPE (complementares + músicos) ── */}
          {temBlocoEquipe && (
            <div style={{ marginBottom: "24px" }}>
              <hr className="divider" />
              <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "21px", fontWeight: "500", color: "var(--cor-titulo)", lineHeight: 1.3, marginBottom: "10px" }}>Equipe</p>
              <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
                {equipeSecundaria.map((item, i) => (
                  <p key={i} style={{ fontSize: "14px", color: "#444", marginBottom: 0 }}>
                    <strong style={{ color: "#1a1a1a" }}>{item.funcao}:</strong>{" "}{nomesClicaveis(item.nomes.join(", "))}
                  </p>
                ))}
                {musicosExibicao.length > 0 && (
                  <div style={{ marginTop: equipeSecundaria.length > 0 ? "8px" : "0" }}>
                    <p style={{ fontSize: "14px", fontWeight: "700", color: "#1a1a1a", marginBottom: "4px" }}>Músicos:</p>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px", paddingLeft: "4px" }}>
                      {musicosExibicao.map((item, i) => (
                        <div key={i} style={{ fontSize: "14px", color: "#444" }}>
                          <span style={{ fontWeight: "700", color: "#1a1a1a" }}>{item.local}:</span>{" "}{nomesClicaveis(item.nomes.join(", "))}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── MÚSICAS ── */}
          {/* Um ato: lista única, sem título de ato. Dois ou mais: um bloco por ato,
              lado a lado no computador e empilhados no celular (o auto-fit decide). */}
          {atosMusicas.length > 0 && (
            <div style={{ marginBottom: "24px" }}>
              <hr className="divider" />
              <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "21px", fontWeight: "500", color: "var(--cor-titulo)", lineHeight: 1.3, marginBottom: "12px" }}>Músicas</p>
              <div style={{ display: "grid", gridTemplateColumns: atosMusicas.length > 1 ? "repeat(auto-fit, minmax(240px, 1fr))" : "1fr", gap: "24px 40px" }}>
                {atosMusicas.map((ato, i) => (
                  <div key={i}>
                    {atosMusicas.length > 1 && (
                      <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "18px", fontWeight: "700", color: "#1a1a1a", margin: "0 0 4px", paddingBottom: "6px", borderBottom: "2px solid #F5C518" }}>
                        {NOMES_ATOS[i] || `Ato ${i + 1}`}
                      </p>
                    )}
                    <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                      {ato.map((tituloMusica, j) => (
                        <li key={j} style={{ fontSize: "14px", color: "#444", lineHeight: 1.15, padding: "4px 0", borderBottom: j < ato.length - 1 ? "1px solid #f0f0ec" : "none" }}>
                          {tituloMusica}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}

          {Array.isArray(musical.curiosidades) && musical.curiosidades.filter(Boolean).length > 0 && (
            <div style={{ marginBottom: "24px" }}>
              <hr className="divider" />
              <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "21px", fontWeight: "500", color: "var(--cor-titulo)", lineHeight: 1.3, marginBottom: "10px" }}>Curiosidades</p>
              <ul style={{ listStyle: "disc", paddingLeft: "20px", margin: 0, display: "flex", flexDirection: "column", gap: "8px" }}>
                {musical.curiosidades.filter(Boolean).map((c, i) => (
                  <li key={i} style={{ fontSize: "16px", color: "#444", lineHeight: 1.5 }}>{c}</li>
                ))}
              </ul>
            </div>
          )}

          {musical.galeria && musical.galeria.length > 0 && (
            <div style={{ marginBottom: "24px" }}>
              <hr className="divider" />
              <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "21px", fontWeight: "500", color: "var(--cor-titulo)", lineHeight: 1.3, marginBottom: "10px" }}>Galeria</p>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(100px, 1fr))", gap: "8px" }}>
                {musical.galeria.map((foto, i) => (
                  <img
                    key={i}
                    src={cloudinaryThumb(urlDaFoto(foto), 300)}
                    alt={`${musical.titulo} — foto ${i + 1}`}
                    loading="lazy"
                    onClick={() => setFotoAberta(i)}
                    style={{ width: "100%", height: "100px", objectFit: "cover", borderRadius: "6px", cursor: "pointer", border: "1px solid #e8e8e4" }}
                  />
                ))}
              </div>
            </div>
          )}

          {/* ── VÍDEOS ── */}
          {Array.isArray(musical.videos) && musical.videos.length > 0 && (
            <div style={{ marginBottom: "24px" }}>
              <hr className="divider" />
              <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "21px", fontWeight: "500", color: "var(--cor-titulo)", lineHeight: 1.3, marginBottom: "10px" }}>Vídeos</p>
              <div style={{ display: "flex", gap: "12px", overflowX: "auto", paddingBottom: "8px" }}>
                {musical.videos.map((v, i) => (
                  <div key={i} onClick={() => setVideoAberto(i)} style={{ flex: "0 0 240px", cursor: "pointer" }}>
                    <div style={{ position: "relative", width: "100%", aspectRatio: "16 / 9", borderRadius: "6px", overflow: "hidden", border: "1px solid #e8e8e4", background: "#000" }}>
                      <img src={`https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`} alt={v.titulo || `Vídeo ${i + 1}`} loading="lazy"
                        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                      <div style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <div style={{ width: "52px", height: "36px", borderRadius: "8px", background: "rgba(0,0,0,0.7)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                          <span style={{ color: "#fff", fontSize: "15px", lineHeight: 1, marginLeft: "3px" }}>▶</span>
                        </div>
                      </div>
                    </div>
                    <p style={{ fontSize: "13px", color: "#444", marginTop: "6px", marginBottom: 0, lineHeight: 1.35 }}>{v.titulo || `Vídeo ${i + 1}`}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── ÁLBUM ── */}
          {musical.linkAlbum && (() => {
            const links = musical.linkAlbum.split("\n").map(l => l.trim()).filter(Boolean)
            if (links.length === 0) return null
            return (
              <div style={{ marginBottom: "24px" }}>
                <hr className="divider" />
                <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "21px", fontWeight: "500", color: "var(--cor-titulo)", lineHeight: 1.3, marginBottom: "10px" }}>Álbum</p>
                <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                  {links.map((link, i) => (
                    <a key={i} href={link} target="_blank" rel="noopener noreferrer"
                      style={{ display: "inline-flex", alignItems: "center", gap: "8px", background: "#1a1a1a", color: "#F5C518", border: "1px solid #1a1a1a", borderRadius: "6px", padding: "10px 20px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", fontWeight: "600", textDecoration: "none" }}>
                      🎧 {rotuloAlbum(link)}
                    </a>
                  ))}
                </div>
                <p style={{ fontSize: "12px", color: "#999", marginTop: "8px", marginBottom: 0 }}>Gravação desta montagem.</p>
              </div>
            )
          })()}

          {/* ── PRÊMIOS ── */}
          {Array.isArray(musical.premios) && musical.premios.filter(p => p && p.nome).length > 0 && (
            <div style={{ marginBottom: "24px" }}>
              <hr className="divider" />
              <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "21px", fontWeight: "500", color: "var(--cor-titulo)", lineHeight: 1.3, marginBottom: "10px" }}>Prêmios</p>
              <div style={{ columns: "2 320px", columnGap: "40px" }}>
                {musical.premios.filter(p => p && p.nome).map((p, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: "12px", breakInside: "avoid", marginBottom: "16px" }}>
                    <span style={{ width: "36px", height: "36px", borderRadius: "50%", background: "#0a2c59", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "16px", flexShrink: 0 }}>🏆</span>
                    <div>
                      <p style={{ margin: 0, fontSize: "14px", fontWeight: "500", color: "#1a1a1a" }}>{p.nome}</p>
                      <p style={{ margin: "2px 0 0", fontSize: "13px", color: "#666" }}>{[p.ano, p.categoria].filter(Boolean).join(" · ")}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {videoAberto !== null && musical.videos && musical.videos[videoAberto] && (
            <div onClick={() => setVideoAberto(null)}
              style={{ position: "fixed", top: 0, left: 0, width: "100%", height: "100%", background: "rgba(0,0,0,0.9)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: "24px", boxSizing: "border-box" }}>
              <button onClick={() => setVideoAberto(null)}
                style={{ position: "absolute", top: "20px", right: "24px", background: "none", border: "none", color: "#fff", fontSize: "28px", cursor: "pointer", lineHeight: 1, zIndex: 2 }}>✕</button>
              <div onClick={e => e.stopPropagation()} style={{ width: "100%", maxWidth: "880px" }}>
                <div style={{ position: "relative", width: "100%", aspectRatio: "16 / 9", background: "#000", borderRadius: "8px", overflow: "hidden", boxShadow: "0 8px 32px rgba(0,0,0,0.5)" }}>
                  <iframe
                    key={musical.videos[videoAberto].id}
                    src={`https://www.youtube-nocookie.com/embed/${musical.videos[videoAberto].id}?autoplay=1&rel=0`}
                    title={musical.videos[videoAberto].titulo || musical.titulo}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", border: "none" }}
                  />
                </div>
                {musical.videos[videoAberto].titulo && (
                  <p style={{ color: "#ccc", fontSize: "13px", marginTop: "10px", textAlign: "center" }}>{musical.videos[videoAberto].titulo}</p>
                )}
              </div>
            </div>
          )}

          {fotoAberta !== null && (
            <div
              onClick={() => setFotoAberta(null)}
              style={{ position: "fixed", top: 0, left: 0, width: "100%", height: "100%", background: "rgba(0,0,0,0.9)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: "24px", boxSizing: "border-box", overflow: "hidden" }}
            >
              <button
                onClick={() => setFotoAberta(null)}
                style={{ position: "absolute", top: "20px", right: "24px", background: "none", border: "none", color: "#fff", fontSize: "28px", cursor: "pointer", lineHeight: 1, zIndex: 3, textShadow: "0 1px 4px rgba(0,0,0,0.8)" }}
              >✕</button>
              {musical.galeria.length > 1 && (
                <button
                  onClick={e => { e.stopPropagation(); setFotoAberta(p => (p - 1 + musical.galeria.length) % musical.galeria.length) }}
                  style={{ position: "absolute", left: "16px", background: "none", border: "none", color: "#fff", fontSize: "36px", cursor: "pointer", padding: "8px", zIndex: 3, textShadow: "0 1px 4px rgba(0,0,0,0.8)" }}
                >‹</button>
              )}
              <div onClick={e => e.stopPropagation()} style={{ display: "flex", flexDirection: "column", alignItems: "center", maxWidth: "100%", maxHeight: "100%" }}>
                <FotoZoom
                  key={fotoAberta}
                  src={cloudinaryThumb(urlDaFoto(musical.galeria[fotoAberta]), 1000)}
                  srcAlta={cloudinaryThumb(urlDaFoto(musical.galeria[fotoAberta]), 2400)}
                  alt={`${musical.titulo} — foto ${fotoAberta + 1}`}
                  credito={creditoDaFoto(musical.galeria[fotoAberta])}
                />
              </div>
              {musical.galeria.length > 1 && (
                <button
                  onClick={e => { e.stopPropagation(); setFotoAberta(p => (p + 1) % musical.galeria.length) }}
                  style={{ position: "absolute", right: "16px", background: "none", border: "none", color: "#fff", fontSize: "36px", cursor: "pointer", padding: "8px", zIndex: 3, textShadow: "0 1px 4px rgba(0,0,0,0.8)" }}
                >›</button>
              )}
            </div>
          )}

          <hr className="divider" />

          {/* ── AVALIAÇÃO ── */}
          <div ref={avaliacaoRef}>
            <p className="avaliacao-titulo">{votoAtual ? `Sua avaliação: ${votoAtual} ★ (clique para mudar)` : "Avalie este musical"}</p>
            <p style={{ fontSize: "13px", color: "#999", marginTop: "-4px", marginBottom: "12px" }}>Sua nota é privada. Os outros só veem se você publicar suas impressões no seu perfil.</p>
            <Estrelas votoAtual={votoAtual} onVotar={votar} />
          </div>

          {votoAtual && (
            <div style={{ marginBottom: "8px" }}>
              {confirmandoRemocao ? (
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <span style={{ fontSize: "13px", color: "#888" }}>Remover sua avaliação?</span>
                  <button onClick={removerVoto} style={{ background: "none", border: "none", fontSize: "13px", color: "#cc0000", cursor: "pointer", padding: 0, fontWeight: "600" }}>Sim, remover</button>
                  <button onClick={() => setConfirmandoRemocao(false)} style={{ background: "none", border: "none", fontSize: "13px", color: "#888", cursor: "pointer", padding: 0 }}>Cancelar</button>
                </div>
              ) : (
                <button onClick={() => setConfirmandoRemocao(true)} style={{ background: "none", border: "none", fontSize: "12px", color: "#bbb", cursor: "pointer", padding: 0, textDecoration: "underline" }}>Remover avaliação</button>
              )}
            </div>
          )}

          {/* ── MINHAS IMPRESSÕES (cada um só vê a própria aqui) ── */}
          <MinhasImpressoes musical={musical} usuario={usuario} jaVi={jaVi} votoAtual={votoAtual} mostrarToast={mostrarToast} />

          {/* ── RECOMENDAÇÃO ── */}
          <div style={{ marginTop: "24px", marginBottom: "8px" }}>
            <button onClick={() => toggleReacao("gostei")} disabled={!jaVi}
              style={{ display: "inline-flex", alignItems: "center", gap: "8px", background: minhaReacao === "gostei" ? "#1a1a1a" : "transparent", color: minhaReacao === "gostei" ? "#F5C518" : "#888", border: "1px solid", borderColor: minhaReacao === "gostei" ? "#1a1a1a" : "#ccc", borderRadius: "6px", padding: "8px 18px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", cursor: jaVi ? "pointer" : "not-allowed", opacity: jaVi ? 1 : 0.5, transition: "all 0.15s" }}>
              {minhaReacao === "gostei" ? "✓ Recomendado" : "👍 Recomendar"}
            </button>
            {!usuario && (
              <p style={{ fontSize: "12px", color: "#bbb", marginTop: "8px" }}>Faça login para recomendar.</p>
            )}
            {usuario && !jaVi && (
              <p style={{ fontSize: "13px", color: "#a59200", marginTop: "8px" }}>Marque "Já vi" para recomendar este musical.</p>
            )}
          </div>

          {/* ── CARTÃO PARA COMPARTILHAR ── */}
          {(jaVi || votoAtual) && (
            <div style={{ marginTop: "16px", marginBottom: "8px" }}>
              <div ref={cartaoRef} style={{ position: "absolute", left: "-9999px", top: "-9999px", background: "linear-gradient(160deg, #2f2f2f 0%, #1c1c1c 100%)", width: "270px", height: "480px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", paddingTop: "50px", paddingBottom: "56px", paddingLeft: "28px", paddingRight: "28px", boxSizing: "border-box" }}>
                {musical.capa ? (
                  <img data-capa="1" src={otimizarImagem(musical.capa, 320) + "?card"} alt={musical.titulo} crossOrigin="anonymous" style={{ width: "158px", height: "221px", objectFit: "cover", borderRadius: "10px", marginBottom: "16px", boxShadow: "0 12px 32px rgba(0,0,0,0.55)" }} />
                ) : (
                  <div style={{ width: "158px", height: "221px", background: "#1a1a1a", borderRadius: "10px", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "16px" }}>
                    <span style={{ color: "#F5C518", fontSize: "13px", textAlign: "center", padding: "12px" }}>{musical.titulo}</span>
                  </div>
                )}
                <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "17px", fontWeight: "700", color: "#ffffff", textAlign: "center", marginBottom: "4px", lineHeight: 1.2 }}>{musical.titulo}</p>
                <p style={{ fontSize: "11px", color: "#999999", textAlign: "center", marginBottom: "10px", letterSpacing: "0.3px" }}>Dir. {musical.direcao || "—"}</p>
                {votoAtual ? (
                  <div style={{ display: "flex", gap: "4px", marginBottom: "14px" }}>{estrelasSVG(votoAtual)}</div>
                ) : (
                  <p style={{ fontSize: "13px", color: "#F5C518", fontWeight: "600", letterSpacing: "0.5px", marginBottom: "14px" }}>✓ Já vi</p>
                )}
                <div style={{ width: "50px", height: "1px", background: "#ffffff", opacity: 0.12, marginBottom: "10px" }} />
                <img src={logoCartao} alt="MCDb" style={{ width: "76px", height: "auto", marginBottom: "5px", opacity: 0.95 }} />
                <p style={{ fontSize: "10px", color: "#999999", textAlign: "center", letterSpacing: "0.2px" }}>mcdb.musicalcast.com.br</p>
              </div>
              <div style={{ marginTop: "12px" }}>
                <button onClick={gerarImagem} disabled={gerando} style={{ background: "#F5C518", color: "#1a1a1a", border: "none", borderRadius: "6px", padding: "10px 20px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", fontWeight: "500", cursor: gerando ? "wait" : "pointer" }}>
                  {gerando ? "Gerando..." : "📤 Compartilhar imagem"}
                </button>
              </div>
            </div>
          )}

          {/* ── ONDE VER (em cartaz) ── */}
          {(() => {
            const hojeCartaz = dataDeHojeSP()
            const lista = temporadasVisiveis(musical.temporadasCartaz, hojeCartaz)
            if (lista.length === 0) return null
            return (
              <div style={{ marginBottom: "24px" }}>
                <hr className="divider" />
                <h2 style={{ fontFamily: "var(--fonte-titulo)", fontSize: "24px", fontWeight: 700, color: "var(--cor-titulo)", margin: "0 0 14px", lineHeight: 1.2 }}>Onde ver</h2>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 320px), 1fr))", gap: "14px" }}>
                  {lista.map((t, i) => {
                    const teatro = encontrarTeatroPorNome(t.teatro)
                    const situacao = situacaoTemporada(t, hojeCartaz)
                    const ultimas = ehUltimasSessoes(t, hojeCartaz)
                    const periodo = situacao === "em-cartaz"
                      ? (t.fim ? `Em cartaz até ${dataCurta(t.fim)}` : "Em cartaz")
                      : (t.fim ? `Estreia ${dataCurta(t.inicio)} · até ${dataCurta(t.fim)}` : `Estreia ${dataCurta(t.inicio)}`)
                    const endereco = teatro ? [teatro.endereco, teatro.bairro, teatro.cidade].map(x => (x || "").trim()).filter(Boolean).join(" · ") : ""
                    return (
                      <div key={i} style={{ background: "#fff", border: "1px solid #e8e8e4", borderRadius: "12px", padding: "18px" }}>
                        {ultimas && (
                          <span style={{ display: "inline-block", background: "#0a2c59", color: "#F5C518", fontSize: "13px", fontWeight: 700, borderRadius: "4px", padding: "3px 10px", marginBottom: "10px" }}>Últimas sessões</span>
                        )}
                        <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "20px", fontWeight: 700, color: "#1a1a1a", margin: "0 0 4px", lineHeight: 1.2 }}>
                          {teatro ? <Link to={`/teatro/${teatro.id}`} style={{ color: "inherit", textDecoration: "none" }}>{t.teatro}</Link> : t.teatro}
                        </p>
                        {endereco && <p style={{ fontSize: "14px", color: "#888", margin: "0 0 12px", lineHeight: 1.4 }}>{endereco}</p>}
                        <p style={{ fontSize: "15px", fontWeight: 600, color: situacao === "em-cartaz" ? "#1a1a1a" : "#b8960a", margin: "0 0 6px" }}>{periodo}</p>
                        {t.horarios && <p style={{ fontSize: "15px", color: "#444", margin: "0 0 14px", lineHeight: 1.5 }}>{t.horarios}</p>}
                        {t.linkIngressos && (
                          <a href={t.linkIngressos} target="_blank" rel="noopener noreferrer"
                            style={{ display: "inline-flex", alignItems: "center", background: "#1a1a1a", color: "#F5C518", borderRadius: "8px", padding: "10px 18px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", fontWeight: 600, textDecoration: "none" }}>
                            Comprar ingressos
                          </a>
                        )}
                      </div>
                    )
                  })}
                </div>
                <p style={{ fontSize: "13px", color: "#999", margin: "10px 0 0", lineHeight: 1.5 }}>
                  {musical.cartazConferidoEm ? `Informações conferidas em ${musical.cartazConferidoEm.split("-").reverse().join("/")}. ` : ""}Datas e horários podem mudar: confirme na bilheteria.
                </p>
              </div>
            )
          })()}

          {/* ── FONTES ── */}
          {Array.isArray(musical.fontes) && musical.fontes.some(f => f && f.descricao) && (
            <div style={{ marginBottom: "24px" }}>
              <hr className="divider" />
              <p style={{ fontFamily: "var(--fonte-titulo)", fontSize: "21px", fontWeight: "500", color: "var(--cor-titulo)", lineHeight: 1.3, marginBottom: "10px" }}>Fontes</p>
              <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "6px" }}>
                {musical.fontes.filter(f => f && f.descricao).map((f, i) => (
                  <li key={i} style={{ fontSize: "13px", color: "#666", lineHeight: 1.4 }}>
                    {f.link ? (
                      <a href={f.link} target="_blank" rel="noopener noreferrer" style={{ color: "#b8960a", textDecoration: "none", borderBottom: "1px dotted #b8960a" }}>
                        {f.descricao}
                      </a>
                    ) : (
                      f.descricao
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <hr className="divider" />
          <ReportarErro musicalId={id} musicalTitulo={musical.titulo} usuario={usuario} />
          <PainelDebugAdmin musical={musical} usuario={usuario} />
        </>
      )}
    </main>
  )
}

export default Musical
