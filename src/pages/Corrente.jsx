// src/pages/Corrente.jsx
// Jogo Corrente dos Musicais: musical > artista > musical, ate o primeiro erro.
// Joga sem login. O recorde e o maior entre o deste aparelho e o do ranking da conta. Os musicais vem prontos da /api/corrente.
// O login so e pedido para entrar no ranking do mes, que quem grava e a /api/corrente.
// As regras (quem entra, como as opcoes sao sorteadas) estao em src/jogo/motorCorrente.js.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { onAuthStateChanged } from "firebase/auth"
import { auth } from "../firebase"
import { lerIndiceHome } from "../indiceHome"
import ALIASES from "../aliases.json"
import { criarMotor, prepararDados } from "../jogo/motorCorrente"
import { criarImagemDaCorrente } from "../jogo/imagemCorrente"
import logoCard from "../assets/mcdb-logo-card.png"
import {
  GERAL, MINIMO_RANKING, chamarRanking, dentroDeApp, gravarRecusa, guardarEspera, lerEspera,
  lerMinhaMarca, lerPosicao, lerRanking, lerRecusa, limparEspera, mesAtual, nomeDoMes,
} from "../jogo/rankingCorrente"

const TEMPO = 20 // segundos por pergunta, a partir da segunda
const CHAVE_RECORDE = "corrente-mcdb-recorde"
const ENDERECO = "https://mcdb.musicalcast.com.br/corrente"

const semMovimento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches
const miniatura = (url) => (url || "").replace("-800.webp", "-400.webp")
const acertosTexto = (n) => (n === 1 ? "acerto" : "acertos")
const lerRecorde = () => { try { return Number(localStorage.getItem(CHAVE_RECORDE)) || 0 } catch { return 0 } }
const gravarRecorde = (n) => { try { localStorage.setItem(CHAVE_RECORDE, String(n)) } catch { /* sem armazenamento, vale so nesta visita */ } }
// Quem apareceu nas ultimas partidas deste aparelho: o motor da menos chance a eles
const CHAVE_RECENTES = "corrente-mcdb-recentes", QUANTOS_RECENTES = 120
const lerRecentes = () => { try { const l = JSON.parse(localStorage.getItem(CHAVE_RECENTES)); return Array.isArray(l) ? l : [] } catch { return [] } }
const gravarRecentes = (nomes) => { try { localStorage.setItem(CHAVE_RECENTES, JSON.stringify([...nomes, ...lerRecentes()].slice(0, QUANTOS_RECENTES))) } catch { /* segue sem lembrar */ } }

// Dados do jogo pela /api/corrente, que e leve e fica guardada na Vercel.
// Se ela falhar (ou no localhost, onde a /api nao existe), usa o indice da Home.
async function carregarDados() {
  try {
    const resp = await fetch("/api/corrente", { signal: AbortSignal.timeout?.(8000) })
    const dados = await resp.json()
    if (!resp.ok || !dados.musicais?.length || !dados.pares) throw new Error("resposta inesperada")
    return dados
  } catch {
    const indice = await lerIndiceHome()
    return prepararDados(indice?.itens || [], ALIASES)
  }
}

function carregarFonte() {
  if (document.getElementById("fonte-anton")) return
  const link = document.createElement("link")
  link.id = "fonte-anton"
  link.rel = "stylesheet"
  link.href = "https://fonts.googleapis.com/css2?family=Anton&display=swap"
  document.head.append(link)
}

// Cartaz do musical; se a imagem faltar, fica o titulo escrito no lugar
function Cartaz({ musical, className = "", refCartaz }) {
  const [falhou, setFalhou] = useState(false)
  return (
    <span className={`cr-cartaz ${className}`} ref={refCartaz}>
      {falhou || !musical.capa
        ? musical.titulo
        : <img src={miniatura(musical.capa)} alt={`Cartaz de ${musical.titulo}`} onError={() => setFalhou(true)} />}
    </span>
  )
}

function Relogio({ prazo, aoAcabar }) {
  const [falta, setFalta] = useState(TEMPO * 1000)
  const acabar = useRef(aoAcabar)
  useEffect(() => { acabar.current = aoAcabar })
  useEffect(() => {
    const id = setInterval(() => {
      const f = Math.max(0, prazo - Date.now())
      setFalta(f)
      if (!f) { clearInterval(id); acabar.current() }
    }, 100)
    return () => clearInterval(id)
  }, [prazo])
  return (
    <div className={`cr-tempo ${falta <= 5000 ? "fim" : ""}`} role="timer" aria-label="Tempo para responder">
      <div><i style={{ width: `${falta / TEMPO / 10}%` }} /></div>
      <b>{Math.ceil(falta / 1000)}</b>
    </div>
  )
}

// O total sobe contando na tela final
function Contagem({ total }) {
  const [n, setN] = useState(() => (total < 2 || semMovimento() ? total : 0))
  useEffect(() => {
    if (total < 2 || semMovimento()) return
    const inicio = performance.now(), dura = Math.min(1100, 300 + total * 45)
    let quadro
    const passo = (t) => {
      const k = Math.max(0, Math.min(1, (t - inicio) / dura))
      setN(Math.round(total * (1 - (1 - k) ** 3)))
      if (k < 1) quadro = requestAnimationFrame(passo)
    }
    quadro = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(quadro)
  }, [total])
  return <b>{n}</b>
}

function Avatar({ nome, foto }) {
  const [falhou, setFalhou] = useState(false)
  return foto && !falhou
    ? <img src={foto} alt="" referrerPolicy="no-referrer" onError={() => setFalhou(true)} />
    : <span aria-hidden="true">{(nome || "?").charAt(0).toUpperCase()}</span>
}

// versao muda quando a pessoa registra uma marca ou sai, para reler as listas
function Ranking({ usuario, versao, aoSair }) {
  const [mes] = useState(mesAtual)
  const [quadro, setQuadro] = useState(mes)
  const [dados, setDados] = useState(null) // { quadro, lista, minha, posicao }
  const [falha, setFalha] = useState(false)
  const caixa = useRef(null)
  const uid = usuario?.uid
  useEffect(() => { caixa.current.scrollIntoView({ block: "start" }) }, [])
  useEffect(() => {
    let ativo = true
    async function carregar() {
      const lista = await lerRanking(quadro)
      const eu = lista.find((l) => l.uid === uid)
      const minha = eu ? eu.pontos : uid ? await lerMinhaMarca(uid, quadro) : 0
      const posicao = minha && !eu ? await lerPosicao(minha, quadro) : 0
      if (ativo) { setDados({ quadro, lista, minha, posicao }); setFalha(false) }
    }
    carregar().catch((e) => { console.error("Ranking da Corrente:", e); if (ativo) setFalha(true) })
    return () => { ativo = false }
  }, [quadro, uid, versao])

  const nomeMes = nomeDoMes()
  const pronto = dados?.quadro === quadro ? dados : null
  const vazio = quadro !== GERAL ? "Ninguém entrou neste mês ainda. O primeiro lugar está vago."
    : mes < "2027-01" ? "Os recordes começam a valer em 1º de janeiro."
    : "Nenhum recorde ainda. O primeiro lugar está vago."
  return (
    <div className="cr-ranking" ref={caixa}>
      <h2>Ranking</h2>
      <div className="cr-abas" role="group" aria-label="Escolha o ranking">
        <button aria-pressed={quadro === mes} onClick={() => setQuadro(mes)}>{nomeMes.charAt(0).toUpperCase() + nomeMes.slice(1)}</button>
        <button aria-pressed={quadro === GERAL} onClick={() => setQuadro(GERAL)}>Recordes</button>
      </div>
      {falha ? <p>Não consegui carregar o ranking agora.</p>
        : !pronto ? <p>Carregando o ranking...</p>
        : pronto.lista.length === 0 ? <p>{vazio}</p>
        : (
          <ol>
            {pronto.lista.map((l, i) => (
              <li key={l.uid} className={l.uid === uid ? "eu" : ""}>
                <b>{i + 1}</b>
                <Link to={`/perfil/${l.uid}`} target="_blank"><Avatar nome={l.nome} foto={l.foto} /><em>{l.nome}</em></Link>
                <b>{l.pontos}</b>
              </li>
            ))}
          </ol>
        )}
      {pronto?.posicao > 0 && <p>Você está em {pronto.posicao}º lugar, com {pronto.minha} acertos.</p>}
      {pronto?.minha > 0 && <button className="cr-discreto" onClick={aoSair}>Retirar meu nome do ranking</button>}
    </div>
  )
}

// Imagem do resultado para os Stories. Ela e preparada assim que a partida termina,
// porque o iPhone so deixa compartilhar logo depois do toque, sem espera no meio.
function BotaoStories({ acertos, musicais }) {
  const [imagem, setImagem] = useState(null)
  const [falhou, setFalhou] = useState(false)
  const [aberta, setAberta] = useState(false)
  useEffect(() => {
    let ativo = true
    criarImagemDaCorrente({ acertos, musicais, logo: logoCard })
      .then((i) => { if (ativo) setImagem(i) })
      .catch((e) => { console.error("Imagem da Corrente:", e); if (ativo) setFalhou(true) })
    return () => { ativo = false }
    // Uma imagem por partida: o componente e recriado a cada tela final
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  if (falhou) return null

  function compartilhar() {
    const dados = { files: [imagem.arquivo] }
    if (navigator.canShare?.(dados)) {
      navigator.share(dados).catch((e) => { if (e?.name !== "AbortError") setAberta(true) })
      return
    }
    if (dentroDeApp() || window.matchMedia("(pointer: coarse)").matches) { setAberta(true); return }
    const link = document.createElement("a")
    link.href = imagem.previa
    link.download = imagem.arquivo.name
    link.click()
  }
  return (
    <>
      <button disabled={!imagem} onClick={compartilhar}>{imagem ? "Compartilhar nos Stories" : "Preparando a imagem..."}</button>
      {aberta && (
        <div className="cr-previa" role="dialog" aria-label="Imagem para os Stories">
          <p>Segure o dedo na imagem para salvar e depois poste nos seus Stories.</p>
          <img src={imagem.previa} alt={`Resultado: ${acertos} ${acertosTexto(acertos)} na Corrente dos Musicais`} />
          <button className="cr-principal" onClick={() => setAberta(false)}>Fechar</button>
        </div>
      )}
    </>
  )
}

const meio = (r) => [r.left + r.width / 2, r.top + r.height / 2]
function rumo(de, para) {
  const a = meio(de), b = meio(para)
  return `translate(${a[0] - b[0]}px,${a[1] - b[1]}px)`
}
// A copia fica dentro do jogo (absolute), que corta o que passa dos lados. Com fixed, a pagina alargava no iPhone.
function copiaSolta(el) {
  const base = el.closest(".cr").getBoundingClientRect()
  const r = el.getBoundingClientRect(), estilo = getComputedStyle(el), copia = el.cloneNode(true)
  copia.setAttribute("aria-hidden", "true")
  Object.assign(copia.style, {
    position: "absolute", left: `${r.left - base.left}px`, top: `${r.top - base.top}px`, width: `${r.width}px`, height: `${r.height}px`,
    margin: 0, zIndex: 5, pointerEvents: "none", font: estilo.font, color: estilo.color, textAlign: estilo.textAlign,
  })
  return { copia, r }
}

function Corrente() {
  const [motor, setMotor] = useState(null)
  const [falha, setFalha] = useState(false)
  const [tentativa, setTentativa] = useState(0)
  // fase: "perguntando" | "acertou" | "errou" | "fim"
  const [jogo, setJogo] = useState(null)
  const [recordeAparelho, setRecordeAparelho] = useState(lerRecorde)
  const [copiado, setCopiado] = useState("")
  // Ranking: marca = meus acertos registrados neste mes (null enquanto confere)
  const [usuario, setUsuario] = useState(null)
  const [marca, setMarca] = useState(0)
  const [marcaGeral, setMarcaGeral] = useState(0) // a dos recordes de todos os tempos
  const recorde = Math.max(recordeAparelho, marca || 0, marcaGeral)
  const [recusa, setRecusa] = useState(lerRecusa)
  const [enviando, setEnviando] = useState(false)
  const [erroRanking, setErroRanking] = useState("")
  const [verRanking, setVerRanking] = useState(false)
  const [versaoRanking, setVersaoRanking] = useState(0)
  const querEntrar = useRef(false) // clicou em "Entrar no ranking" e esta fazendo login
  const raiz = useRef(null), nomeRef = useRef(null), capaRef = useRef(null), trilhaRef = useRef(null), opcoesRef = useRef(null), placarRef = useRef(null)
  const salto = useRef(null)

  const comecar = useCallback((m) => {
    m.lembrar(lerRecentes())
    const corrente = [m.inicio()]
    querEntrar.current = false
    limparEspera()
    setCopiado(""); setErroRanking(""); setVerRanking(false)
    setJogo({ corrente, atual: m.pergunta(corrente), fase: "perguntando", escolha: null, erro: null, prazo: 0, novo: false })
  }, [])

  useEffect(() => {
    carregarFonte()
    document.title = "Corrente dos Musicais | MCDb"
    return () => { document.title = "MCDb" }
  }, [])

  useEffect(() => {
    let ativo = true
    carregarDados().then((dados) => {
      if (!ativo) return
      const m = criarMotor(dados)
      if (m.musicais.length < 10) throw new Error("Indice sem musicais suficientes para o jogo")
      setMotor(m)
      // Voltou do login do Google com uma corrente esperando: reabre a tela final
      const corrente = lerEspera()?.map((e, k) => (k % 2
        ? { t: "a", i: m.artistas.indexOf(e) }
        : { t: "m", i: m.musicais.findIndex((x) => x.id === e) }))
      if (corrente?.length && corrente.every((e) => e.i >= 0)) {
        querEntrar.current = true
        setJogo({ corrente, atual: null, fase: "fim", escolha: null, erro: { texto: "" }, prazo: 0, novo: false })
      } else comecar(m)
    }).catch((e) => { console.error("Corrente:", e); if (ativo) setFalha(true) })
    return () => { ativo = false }
  }, [comecar, tentativa])

  const encerrar = useCallback((j) => {
    const n = j.corrente.length - 1, novo = n > recorde
    if (n > recordeAparelho) { setRecordeAparelho(n); gravarRecorde(n) }
    gravarRecentes(j.corrente.map((e) => (e.t === "m" ? motor.musicais[e.i].id : motor.artistas[e.i])))
    setJogo({ ...j, fase: "fim", novo })
    window.scrollTo(0, 0)
  }, [recorde, recordeAparelho, motor])

  useEffect(() => onAuthStateChanged(auth, (u) => {
    setUsuario(u)
    setMarca(u ? null : 0); setMarcaGeral(0)
    if (u) lerMinhaMarca(u.uid).then(setMarca).catch((e) => { console.error("Ranking da Corrente:", e); setMarca(0) })
    if (u) lerMinhaMarca(u.uid, GERAL).then(setMarcaGeral).catch((e) => console.error("Recorde da Corrente:", e))
  }), [])

  const elosDoJogo = useCallback(
    () => jogo.corrente.map((e) => (e.t === "m" ? motor.musicais[e.i].id : motor.artistas[e.i])),
    [jogo, motor],
  )

  const registrar = useCallback(async () => {
    querEntrar.current = false
    setEnviando(true); setErroRanking("")
    try {
      const { pontos } = await chamarRanking(usuario, { acao: "registrar", elos: elosDoJogo() })
      limparEspera()
      setMarca(pontos)
      setVersaoRanking((v) => v + 1)
      setVerRanking(true)
    } catch (e) { setErroRanking(e.message) }
    setEnviando(false)
  }, [usuario, elosDoJogo])

  // Terminou o login pedido pelo convite: registra sem a pessoa precisar clicar de novo
  useEffect(() => {
    if (usuario && motor && jogo?.fase === "fim" && querEntrar.current) registrar()
  }, [usuario, motor, jogo, registrar])

  function entrarNoRanking() {
    if (usuario) { registrar(); return }
    querEntrar.current = true
    guardarEspera(elosDoJogo())
    window.dispatchEvent(new Event("mcdb:entrar")) // o Header.jsx abre o login do Google
  }

  function naoConvidarAte(n) {
    querEntrar.current = false
    limparEspera()
    setRecusa(n); gravarRecusa(n); setErroRanking("")
  }

  async function sairDoRanking() {
    if (!window.confirm("Retirar seu nome do ranking? Seu nome e suas marcas deixam de aparecer, no mês e nos recordes.")) return
    try {
      await chamarRanking(usuario, { acao: "apagarMinhas" })
      naoConvidarAte(Math.max(recusa, marca || 0, jogo.corrente.length - 1))
      setMarca(0); setMarcaGeral(0)
      setVersaoRanking((v) => v + 1)
    } catch (e) { setErroRanking(e.message) }
  }

  // Depois de um acerto: mostra a resposta por um instante e segue para a proxima pergunta
  useEffect(() => {
    if (jogo?.fase !== "acertou") return
    const id = setTimeout(() => {
      const corrente = [...jogo.corrente, { t: jogo.atual.t, i: jogo.atual.certa }]
      const atual = motor.pergunta(corrente)
      if (!atual) { encerrar({ ...jogo, corrente }); return }
      if (!semMovimento()) {
        salto.current = {
          botao: opcoesRef.current.querySelector(".certa").getBoundingClientRect(),
          nome: copiaSolta(nomeRef.current),
          capa: capaRef.current ? copiaSolta(capaRef.current) : null,
        }
      }
      setJogo({ ...jogo, corrente, atual, fase: "perguntando", escolha: null, prazo: Date.now() + TEMPO * 1000 })
    }, 700)
    return () => clearTimeout(id)
  }, [jogo, motor, encerrar])

  // A resposta certa sobe ate o titulo, e o titulo antigo vira um elo da trilha
  const passo = jogo?.fase === "fim" ? -1 : jogo?.corrente.length
  useLayoutEffect(() => {
    if (!passo || passo < 2) return // na primeira pergunta ainda nao ha trilha
    trilhaRef.current.scrollLeft = 1e6
    const s = salto.current
    salto.current = null
    if (!s) return
    const chip = trilhaRef.current.lastElementChild, c = chip.getBoundingClientRect()
    const sumir = ({ copia, r }, escala) => {
      raiz.current.append(copia)
      const some = () => copia.remove()
      copia.animate([{ transform: "none", opacity: 1 }, { transform: `${rumo(c, r)} scale(${escala})`, opacity: 0.2 }], { duration: 460, easing: "ease-in-out" }).finished.then(some, some)
    }
    const chegada = { duration: 560, easing: "cubic-bezier(.2,.8,.25,1)" }
    sumir(s.nome, 0.36)
    if (s.capa) sumir(s.capa, 0.2)
    chip.animate([{ opacity: 0 }, { opacity: 0, offset: 0.75 }, { opacity: 1 }], 520)
    nomeRef.current.animate([{ transform: `${rumo(s.botao, nomeRef.current.getBoundingClientRect())} scale(.42)`, color: "#ffcb3d" }, { transform: "none", color: "#fff" }], chegada)
    capaRef.current?.animate([{ transform: "translateY(40px) scale(.7)", opacity: 0 }, { transform: "none", opacity: 1 }], chegada)
  }, [passo])

  // Em tela baixa, garante que os tres botoes fiquem a vista com o relogio correndo
  useEffect(() => {
    if (!passo || passo < 2) return
    const sobra = opcoesRef.current.getBoundingClientRect().bottom + 14 - window.innerHeight
    if (sobra > 0) window.scrollBy({ top: sobra, behavior: semMovimento() ? "auto" : "smooth" })
  }, [passo])

  // Deixa prontos os cartazes das opcoes, para o proximo aparecer na hora
  useEffect(() => {
    if (jogo?.atual?.t === "m") jogo.atual.opcoes.forEach((o) => { new Image().src = miniatura(motor.musicais[o].capa) })
  }, [jogo?.atual, motor])

  const nomeDe = (t, i) => (t === "a" ? motor.artistas[i] : motor.musicais[i].titulo)
  const completo = (t, i) => (t === "a" ? motor.artistas[i] : `${motor.musicais[i].titulo} (${motor.musicais[i].ano})`)

  function responder(o) {
    if (jogo.fase !== "perguntando") return
    const { atual, corrente } = jogo
    if (o === atual.certa) {
      if (!semMovimento()) placarRef.current.animate([{ transform: "scale(1)" }, { transform: "scale(1.5)" }, { transform: "scale(1)" }], 380)
      setJogo({ ...jogo, fase: "acertou", escolha: o })
      return
    }
    const e = corrente.at(-1), certa = completo(atual.t, atual.certa)
    const erro = o === null
      ? { texto: `O tempo acabou. A resposta era ${certa}.` }
      : (() => {
          const artista = nomeDe("a", e.t === "a" ? e.i : o), musical = e.t === "m" ? e.i : o
          return { texto: `No MCDb, ${artista} não está no elenco de ${completo("m", musical)}. A resposta era ${certa}.`, musical: motor.musicais[musical].id }
        })()
    setJogo({ ...jogo, fase: "errou", escolha: o, erro })
  }

  async function copiar() {
    const n = jogo.corrente.length - 1, p = jogo.corrente[0], u = jogo.corrente.at(-1)
    const feito = n
      ? `Fiz ${n} ${acertosTexto(n)} na Corrente dos Musicais, o jogo do MCDb: comecei em ${nomeDe(p.t, p.i)} e cheguei até ${nomeDe(u.t, u.i)}.`
      : `Minha corrente no jogo do MCDb parou logo em ${nomeDe(p.t, p.i)}.`
    try {
      await navigator.clipboard.writeText(`${feito} Consegue ir mais longe? ${ENDERECO}`)
      setCopiado("Copiado")
    } catch { setCopiado("Não deu para copiar aqui") }
  }

  if (!jogo) {
    return (
      <main className="cr">
        <style>{ESTILOS}</style>
        <div className="cr-espera" role="status">
          <h1>Corrente dos Musicais</h1>
          {falha
            ? <><p>Não consegui carregar os musicais. Confira a conexão e tente de novo.</p>
                <button className="cr-principal" onClick={() => { setFalha(false); setTentativa((t) => t + 1) }}>Tentar de novo</button></>
            : <p>Preparando a sua corrente...</p>}
        </div>
      </main>
    )
  }

  const { corrente, atual, fase, escolha, erro, prazo, novo } = jogo
  const acertos = corrente.length - 1 + (fase === "acertou" ? 1 : 0)
  const convidar = fase === "fim" && marca !== null && acertos >= MINIMO_RANKING && acertos > marca && acertos > recusa
  const elo = corrente.at(-1)
  const musical = elo.t === "m" ? motor.musicais[elo.i] : null
  const [principal, ...sub] = musical ? musical.titulo.split(/ [-–] /) : [motor.artistas[elo.i]]

  return (
    <main className="cr" ref={raiz}>
      <style>{ESTILOS}</style>
      <div className="cr-dentro">
        <div className="cr-topo">
          <h1>Corrente dos Musicais</h1>
          <p aria-live="polite">
            <span><b ref={placarRef}>{acertos}</b> {acertosTexto(acertos)}</span>
            {recorde > 0 && <span>recorde {recorde}</span>}
          </p>
        </div>

        {fase !== "fim" && verRanking ? (
          <section className="cr-fim">
            <Ranking usuario={usuario} versao={versaoRanking} aoSair={sairDoRanking} />
            {erroRanking && <p className="cr-aviso" role="alert">{erroRanking}</p>}
            <button className="cr-principal" onClick={() => { setVerRanking(false); setErroRanking(""); window.scrollTo(0, 0) }}>Jogar</button>
          </section>
        ) : fase !== "fim" ? (
          <>
            {/* So na primeira pergunta, que nao tem relogio, da para parar e ver o ranking */}
            {corrente.length === 1 ? (
              <div className="cr-entrada">{fase === "perguntando" && <button onClick={() => setVerRanking(true)}>Ver ranking</button>}</div>
            ) : (
              <div className="cr-trilha" ref={trilhaRef} aria-label="Corrente até aqui">
                {corrente.slice(0, -1).map((e, k) => <span key={k} className={e.t}>{nomeDe(e.t, e.i)}</span>).slice(-12)}
              </div>
            )}
            <section className="cr-jogo">
              <div className={`cr-placa ${musical ? "com-capa" : ""}`}>
                {musical && <Cartaz key={elo.i} musical={musical} refCartaz={capaRef} className="cr-capa" />}
                <div>
                  <h2 key={passo} ref={nomeRef} className={principal.length > 22 ? "longo" : ""}>{principal}</h2>
                  {musical && <p>{[...sub, musical.ano].join(", ")}</p>}
                </div>
              </div>
              <p className="cr-pede">{musical ? `Quem ${musical.ano >= new Date().getFullYear() ? "está" : "esteve"} no elenco deste musical?` : "Qual destes musicais tem esse artista no elenco?"}</p>
              {prazo
                ? fase === "perguntando"
                  ? <Relogio key={prazo} prazo={prazo} aoAcabar={() => responder(null)} />
                  : null
                : <p className="cr-regra">Errou, acabou. A partir da próxima, você tem {TEMPO} segundos para responder.</p>}
              <div className="cr-opcoes" key={`o${passo}`} ref={opcoesRef}>
                {atual.opcoes.map((o) => (
                  <button
                    key={o}
                    disabled={fase !== "perguntando"}
                    className={fase === "perguntando" ? "" : o === atual.certa ? "certa" : o === escolha ? "errada" : "apagada"}
                    onClick={() => responder(o)}
                  >
                    {nomeDe(atual.t, o)}
                    {atual.t === "m" && <small>{motor.musicais[o].ano}</small>}
                  </button>
                ))}
              </div>
              <div role="status">
                {fase === "acertou" && <p className="cr-aviso">Acertou!</p>}
                {fase === "errou" && <p className="cr-aviso">{erro.texto}</p>}
              </div>
              {fase === "errou" && (
                <button className="cr-principal" ref={(b) => b?.scrollIntoView({ block: "nearest" })} onClick={() => encerrar(jogo)}>Ver minha corrente</button>
              )}
            </section>
          </>
        ) : (
          <section className="cr-fim">
            <div className="cr-total">
              <Contagem total={acertos} />
              <h2>{!erro ? "Você fechou a corrente!" : acertos === 0 ? "A corrente nem começou" : `${acertosTexto(acertos)} nesta corrente`}</h2>
              <p>{novo && acertos >= recorde ? "É o seu novo recorde." : recorde ? `Seu recorde é ${recorde}.` : ""}</p>
            </div>
            {convidar && (
              <div className="cr-convite">
                <h2>{marca ? `Quer atualizar sua marca no ranking para ${acertos} acertos?` : `Você fez ${acertos} acertos. Quer entrar no ranking?`}</h2>
                {!usuario && dentroDeApp() ? (
                  <p>O Google não deixa fazer login por dentro deste aplicativo. Para entrar no ranking, abra o jogo no seu navegador.</p>
                ) : (
                  <>
                    {!marca && <p>Seu nome e sua foto aparecem para todos.{usuario ? "" : " Você entra com a sua conta Google."} Dá para sair quando quiser.</p>}
                    <button className="cr-entrar" disabled={enviando} onClick={entrarNoRanking}>
                      {enviando ? "Registrando..." : marca ? "Atualizar minha marca" : "Entrar no ranking"}
                    </button>
                  </>
                )}
                <button className="cr-discreto" disabled={enviando} onClick={() => naoConvidarAte(acertos)}>Agora não</button>
              </div>
            )}
            {erroRanking && <p className="cr-aviso" role="alert">{erroRanking}</p>}
            <button className="cr-principal" onClick={() => { comecar(motor); window.scrollTo(0, 0) }}>Jogar de novo</button>
            <div className="cr-outros">
              {acertos > 0 && (
                <BotaoStories
                  acertos={acertos}
                  musicais={corrente.filter((e) => e.t === "m").map((e) => ({ titulo: motor.musicais[e.i].titulo, capa: miniatura(motor.musicais[e.i].capa) }))}
                />
              )}
              {!verRanking && <button onClick={() => setVerRanking(true)}>Ver ranking</button>}
              <button onClick={copiar}>{copiado || "Copiar resultado"}</button>
              {erro?.musical && <a href={`/musical/${erro.musical}`} target="_blank" rel="noopener">Acho que eu acertei: ver o elenco</a>}
            </div>
            {verRanking && <Ranking usuario={usuario} versao={versaoRanking} aoSair={sairDoRanking} />}
            {/* Cada linha: um cartaz e, do outro lado, o artista que leva ao proximo */}
            <ol className="cr-lista">
              {corrente.filter((e) => e.t === "m").map((e, k) => {
                const m = motor.musicais[e.i], ligacao = corrente[k * 2 + 1]
                return (
                  <li key={k} style={{ animationDelay: `${Math.min(k, 8) * 120}ms` }}>
                    <Link className="cr-musical" to={`/musical/${m.id}`} target="_blank"><Cartaz musical={m} />{completo("m", e.i)}</Link>
                    {ligacao && (
                      <div className="cr-elo">
                        <Link to={`/pessoa/${encodeURIComponent(motor.artistas[ligacao.i])}`} target="_blank">{motor.artistas[ligacao.i]}</Link>
                      </div>
                    )}
                  </li>
                )
              })}
            </ol>
          </section>
        )}
      </div>
    </main>
  )
}

const ESTILOS = `
main.cr { --escuro: #6f0b1b; --placa: #fff6e6; --tinta: #23090e; --luz: #ffcb3d;
  display: block; position: relative; width: 100%; max-width: none; margin: 0; padding: 0; min-height: calc(100dvh - 70px); overflow-x: clip;
  background: #640818; color: #fff; font: 18px/1.45 var(--fonte-corpo, sans-serif); }
main.cr ~ footer { margin-top: 0 !important; }
/* Celular: nada pode alargar a pagina, senao a tela desliza para os lados */
main.cr ~ footer div { flex-wrap: wrap !important; }
html, body, #root { overflow-x: clip; }
main.cr { touch-action: pan-y pinch-zoom; }
.cr::before { content: ""; position: absolute; inset: 0 0 auto; height: min(100%, 100dvh);
  background: radial-gradient(ellipse 95% 72% at 50% 34%, #dc2440 0%, #b9182f 42%, #8a0f22 74%, #640818 100%); }
.cr *, .cr *::before, .cr *::after { box-sizing: border-box; min-width: 0; }
.cr h1, .cr h2 { font-family: Anton, Impact, sans-serif; font-weight: 400; line-height: 1.12; margin: 0; color: #fff; text-wrap: balance; text-transform: none; letter-spacing: 0; }
.cr p { margin: 0; }
.cr button { font-family: inherit; border: 0; cursor: pointer; min-height: 48px; }
.cr a { color: inherit; text-decoration: none; }
.cr button:focus-visible, .cr a:focus-visible { outline: 4px solid var(--luz); outline-offset: 3px; }
.cr-dentro { position: relative; max-width: 680px; min-height: inherit; margin: 0 auto; padding: 16px 18px 26px; display: flex; flex-direction: column; }
.cr-espera { position: relative; min-height: inherit; padding: 24px 18px; display: grid; place-content: center; gap: 14px; text-align: center; }
.cr-espera h1 { font-size: 38px; }

.cr-topo { display: flex; justify-content: space-between; align-items: center; gap: 16px; }
.cr-topo h1 { font-size: clamp(22px, 6.4vw, 34px); white-space: nowrap; }
.cr-topo p { flex: none; text-align: right; font-weight: 600; line-height: 1.2; }
.cr-topo p span { display: block; }
.cr-topo b { display: inline-block; font: 400 30px/1 Anton, Impact, sans-serif; color: var(--luz); margin-right: 4px; }
.cr-trilha { touch-action: pan-x pan-y; display: flex; align-items: center; overflow-x: auto; scrollbar-width: none; margin: 12px -18px 0; padding: 4px 18px; min-height: 46px; }
.cr-trilha::-webkit-scrollbar { display: none; }
.cr-trilha span { flex: none; white-space: nowrap; padding: 5px 13px; border-radius: 99px; background: var(--escuro); font-size: 16px; }
.cr-trilha span.m { background: var(--placa); color: var(--tinta); border-radius: 5px; font-weight: 600; }
.cr-trilha span + span { margin-left: 20px; position: relative; }
.cr-trilha span + span::before { content: ""; position: absolute; right: 100%; top: 50%; width: 20px; height: 4px; margin-top: -2px; background: var(--luz); }

.cr-entrada { display: flex; justify-content: center; margin-top: 12px; min-height: 46px; }
.cr .cr-entrada button { min-height: 44px; padding: 6px 22px; border: 2px solid var(--luz); border-radius: 8px; background: none; color: #fff; font-size: 18px; font-weight: 700; }
.cr-jogo { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 20px; padding-top: 12px; }
.cr-placa { min-height: 176px; display: grid; align-items: center; justify-content: center; text-align: center; }
.cr-placa h2 { font-size: clamp(42px, 12.5vw, 72px); overflow-wrap: break-word; }
.cr-placa h2.longo { font-size: clamp(33px, 9vw, 54px); }
.cr-placa p { margin-top: 10px; font-size: 20px; line-height: 1.25; font-weight: 600; color: var(--luz); }
.cr-placa.com-capa { grid-template-columns: auto minmax(0, 1fr); gap: 20px; text-align: left; }
.com-capa h2 { font-size: clamp(31px, 9vw, 58px); line-height: 1.2; }
.com-capa h2.longo { font-size: clamp(25px, 6.7vw, 42px); }
.cr-cartaz { display: grid; place-items: center; aspect-ratio: 3/4; border-radius: 7px; overflow: hidden; background: var(--placa); color: var(--tinta); box-shadow: 0 10px 24px #3a020c99; text-align: center; font-weight: 700; font-size: 17px; line-height: 1.2; }
.cr-cartaz img { width: 100%; height: 100%; object-fit: cover; display: block; }
.cr-capa { width: clamp(126px, 35vw, 176px); }
.cr-pede { font-size: 21px; line-height: 1.3; font-weight: 600; text-align: center; }
.cr-regra { margin-top: -10px !important; text-align: center; }
.cr-aviso { text-align: center; }
.cr-tempo { display: flex; align-items: center; gap: 14px; margin-top: -6px; height: 28px; }
.cr-tempo div { flex: 1; height: 10px; border-radius: 9px; background: var(--escuro); overflow: hidden; }
.cr-tempo i { display: block; height: 100%; border-radius: 9px; background: var(--luz); }
.cr-tempo b { font: 400 26px/1 Anton, Impact, sans-serif; width: 30px; text-align: right; }
.cr-tempo.fim i { background: #fff; }
.cr-opcoes { display: grid; gap: 12px; }
.cr-opcoes button { background: var(--placa); color: var(--tinta); border-radius: 8px; min-height: 66px; padding: 8px 16px; font-weight: 700; font-size: 20px; line-height: 1.2; box-shadow: 0 5px 0 var(--escuro); transition: transform .1s; animation: cr-sobe .38s ease-out backwards; }
.cr-opcoes button:nth-child(2) { animation-delay: .07s; }
.cr-opcoes button:nth-child(3) { animation-delay: .14s; }
.cr-opcoes button:active { transform: translateY(4px); box-shadow: 0 1px 0 var(--escuro); }
.cr-opcoes button:disabled { cursor: default; }
.cr-opcoes small { display: block; font-size: 17px; font-weight: 400; margin-top: 2px; }
.cr-opcoes .certa { background: var(--luz); }
.cr-opcoes .errada { background: var(--tinta); color: #fff; }
.cr-opcoes .apagada { opacity: .45; }
.cr-principal { background: var(--luz); color: var(--tinta); border-radius: 8px; font-weight: 700; font-size: 20px; padding: 14px 20px; box-shadow: 0 5px 0 var(--escuro); width: 100%; }

.cr-fim { padding-top: 18px; display: grid; gap: 18px; }
.cr-total { text-align: center; }
.cr-total b { display: block; font: 400 112px/1 Anton, Impact, sans-serif; color: var(--luz); }
.cr-total h2 { font-size: 32px; }
.cr-total p { margin-top: 8px; }
.cr-outros { display: grid; gap: 10px; }
.cr-outros > * { display: grid; place-items: center; background: none; color: #fff !important; border: 2px solid #fff !important; border-radius: 8px; min-height: 48px; font-size: 18px; font-weight: 600; padding: 10px 16px; text-align: center; }
.cr .cr-previa { position: fixed; inset: 0; z-index: 1000; background: rgba(20, 2, 6, .94); border: 0 !important; border-radius: 0; padding: 18px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; }
.cr-previa img { max-width: 100%; min-height: 0; flex: 0 1 auto; max-height: 70dvh; border-radius: 8px; -webkit-touch-callout: default; }
.cr-previa .cr-principal { max-width: 360px; }
.cr-convite { background: var(--placa); color: var(--tinta); border-radius: 8px; padding: 20px 18px; display: grid; gap: 12px; text-align: center; }
.cr-convite h2 { font-size: 27px; color: var(--tinta); }
.cr-entrar { background: #a5142a; color: #fff; border-radius: 8px; font-weight: 700; font-size: 20px; }
.cr-discreto { background: none; color: inherit; font-size: 18px; font-weight: 600; text-decoration: underline; text-underline-offset: 4px; }
.cr-ranking { display: grid; gap: 12px; scroll-margin-top: 90px; }
.cr-ranking h2 { font-size: 32px; }
.cr-abas { display: grid; grid-template-columns: 1fr 1fr; background: var(--escuro); border-radius: 10px; padding: 4px; }
.cr-abas button { min-height: 46px; background: none; color: #fff; border-radius: 7px; font-size: 19px; font-weight: 700; }
.cr-abas button[aria-pressed="true"] { background: var(--placa); color: var(--tinta); }
.cr-ranking ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.cr-ranking li { display: grid; grid-template-columns: 34px 1fr auto; align-items: center; gap: 10px; background: var(--escuro); border-radius: 8px; padding: 8px 16px; }
.cr-ranking li b { font: 400 24px/1.2 Anton, Impact, sans-serif; color: var(--luz); }
.cr-ranking li a { display: flex; align-items: center; gap: 12px; font-size: 19px; font-weight: 600; line-height: 1.2; }
.cr-ranking li em { font-style: normal; overflow-wrap: anywhere; }
.cr-ranking li a > img, .cr-ranking li a > span { flex: none; width: 38px; height: 38px; border-radius: 50%; object-fit: cover; }
.cr-ranking li a > span { display: grid; place-items: center; background: var(--placa); color: var(--tinta); font-weight: 700; }
.cr-ranking li.eu { background: var(--luz); color: var(--tinta); }
.cr-ranking li.eu b { color: inherit; }
.cr-lista { --alto: 176px; list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 26px; }
.cr-lista li { display: grid; grid-template-columns: 1fr 1fr; position: relative; animation: cr-sobe .35s ease-out backwards; }
.cr-musical { display: grid; justify-items: center; align-content: start; gap: 8px; text-align: center; font-weight: 600; font-size: 17px; line-height: 1.25; z-index: 1; }
.cr-lista .cr-cartaz { height: var(--alto); }
.cr-elo { position: relative; height: var(--alto); display: grid; place-items: center; }
.cr-elo a { background: var(--placa); color: var(--tinta); border-radius: 99px; padding: 9px 16px; font-size: 18px; font-weight: 700; line-height: 1.15; text-align: center; z-index: 1; }
.cr-lista li:nth-child(even) .cr-musical { order: 2; }
.cr-elo::before { content: ""; position: absolute; top: 50%; height: 4px; margin-top: -2px; left: -50%; right: 50%; background: var(--luz); }
.cr-lista li:nth-child(even) .cr-elo::before { left: 50%; right: -50%; }
.cr-lista li:not(:last-child)::after { content: ""; position: absolute; width: 4px; margin-left: -2px; left: 75%; top: calc(var(--alto) / 2); bottom: -26px; background: var(--luz); }
.cr-lista li:nth-child(even):not(:last-child)::after { left: 25%; }

@keyframes cr-sobe { 0% { opacity: 0; transform: translateY(18px); } }
@media (min-width: 600px) { .cr-lista { --alto: 220px; } }
@media (max-width: 600px) {
  .cr-dentro { padding-top: 10px; padding-bottom: 18px; }
  .cr-trilha { margin-top: 4px; min-height: 42px; }
  .cr-entrada { margin-top: 8px; }
  .cr-jogo { gap: 13px; padding-top: 4px; }
  .cr-placa { min-height: 158px; }
  .cr-capa { width: 116px; }
  .cr-pede { font-size: 19px; }
  .cr-regra { margin-top: -6px !important; }
  .cr-opcoes { gap: 10px; }
  .cr-opcoes button { min-height: 58px; font-size: 19px; }
}
@media (prefers-reduced-motion: reduce) { .cr *, .cr *::before { animation: none !important; transition: none !important; } }
`

export default Corrente
