import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { lerIndiceHome } from "../indiceHome"

// Constantes do ranking bayesiano no escopo do módulo: o texto explicativo
// no fim da página usa TETO_VOTOS, então os dois nunca saem de sincronia.
const PESO = 10 // quantos votos um musical precisa pra "soltar" da média geral
const TETO_VOTOS = 60 // a partir daqui, votos extras não aumentam mais o peso do musical na fórmula — evita que fandom grande domine só por volume

// Quantas posições cada lista mostra
const TAMANHO_RANKING = 20

// As duas listas da página. A cor é a do palco: use cores escuras, o texto por cima é branco.
const LISTAS = {
  avaliados: {
    nome: "Mais bem avaliados",
    cor: "#7d1024",
    texto: "As melhores notas dadas pelo público no MCDb. A ordem vem dos votos de quem usa o site e não é uma escolha do Musical Cast.",
    vazio: "Nenhuma avaliação ainda.",
  },
  assistidos: {
    nome: "Mais assistidos",
    cor: "#0b3f78",
    texto: "Os musicais que mais gente marcou como \"Já vi\" no MCDb. A ordem vem de quem usa o site e não é uma escolha do Musical Cast.",
    vazio: "Nenhum musical ainda.",
  },
}

// Quantos cartazes carregar de cada lado do que está no centro
const VIZINHOS = 5

const CHAVE_POSICAO = "ranking-posicao"

function lerPosicao() {
  try { return JSON.parse(sessionStorage.getItem(CHAVE_POSICAO)) || {} } catch { return {} }
}

function guardarPosicao(dados) {
  try { sessionStorage.setItem(CHAVE_POSICAO, JSON.stringify(dados)) } catch { /* sem armazenamento, começa do 1º lugar */ }
}

// "Rei Leão, O (2023)" vira "O Rei Leão (2023)". Só muda o que aparece nesta página.
function tituloNatural(titulo) {
  return (titulo || "").replace(/^(.+), (Os|As|O|A|Uma|Um)( \([^)]*\))?$/, (_, nome, artigo, ano) => `${artigo} ${nome}${ano || ""}`)
}

// "Fulano, Beltrana" vira "Direção de Fulano e Beltrana"
function textoDirecao(direcao) {
  const nomes = String(direcao || "").split(",").map(n => n.trim()).filter(Boolean)
  if (nomes.length === 0) return ""
  const ultimo = nomes.pop()
  return `Direção de ${nomes.length ? `${nomes.join(", ")} e ${ultimo}` : ultimo}`
}

const ESTILOS = `
.top-sala, .top-sala *, .top-lista, .top-lista * { box-sizing: border-box; }
.top-sala {
  position: relative; display: flex; flex-direction: column; overflow: hidden;
  --tela: 100vh;
  /* 40px a menos que a tela, para o começo da lista aparecer embaixo */
  --altura: max(620px, min(980px, var(--tela) - var(--topo, 70px) - 40px));
  --cabeca: 112px; --legenda: 116px; --regua: 62px;
  /* O cartaz cresce até onde cabe, deixando espaço para o número em cima */
  --p: min(290px, 60vw, (var(--altura) - var(--cabeca) - var(--legenda) - var(--regua)) * .52);
  height: var(--altura); color: #fff; font-family: var(--fonte-corpo); transition: background-color .6s;
}
@supports (height: 100svh) { .top-sala { --tela: 100svh; } }
.top-sala::before {
  content: ""; position: absolute; inset: 0; pointer-events: none;
  background: radial-gradient(ellipse 460px 46% at 50% 45%, rgba(255,255,255,.22), rgba(255,255,255,0) 100%);
}
.top-sala button { font-family: var(--fonte-corpo); color: #fff; background: none; border: 0; cursor: pointer; margin: 0; }
.top-sala :focus-visible, .top-lista :focus-visible { outline: 3px solid #F5C518; outline-offset: 3px; }
.top-cabeca { position: relative; z-index: 3; flex: none; height: var(--cabeca); display: flex; flex-direction: column; justify-content: flex-end; gap: 8px; padding: 0 20px; }
.top-cabeca h1 { font-family: var(--fonte-titulo); font-size: 28px; font-weight: 600; line-height: 1.1; margin: 0; color: #fff; }
.top-abas { display: flex; background: rgba(0,0,0,.27); border-radius: 8px; padding: 4px; }
.top-sala .top-abas button { flex: 1; min-height: 44px; padding: 0 6px; border-radius: 6px; font-size: 17px; font-weight: 600; white-space: nowrap; }
.top-sala .top-abas button[aria-pressed="true"] { background: #fff; color: #1a1a1a; }
.top-palco { position: relative; flex: 1; min-height: 0; display: flex; }
.top-numero {
  position: absolute; left: 0; right: 0; bottom: calc(var(--p) * 1.07); text-align: center; pointer-events: none;
  font-family: var(--fonte-titulo); font-size: calc(var(--p) * .86); font-weight: 700; line-height: 1; color: rgba(255,255,255,.85); transition: color .4s;
}
.top-numero.lugar-1 { color: #F5C518; }
.top-numero.lugar-2 { color: #dfe3ea; }
.top-numero.lugar-3 { color: #dba56c; }
.top-fita {
  position: relative; flex: 1; min-width: 0; display: flex; align-items: flex-end;
  overflow-x: auto; overflow-y: hidden; scroll-snap-type: x mandatory; scrollbar-width: none;
  padding: 0 calc(50% - var(--p) / 2) 8px; cursor: grab;
}
.top-fita::-webkit-scrollbar { display: none; }
.top-fita.arrastando { cursor: grabbing; scroll-snap-type: none; }
.top-item {
  flex: none; width: var(--p); margin-right: -8px; scroll-snap-align: center; color: #fff; text-decoration: none;
  transform: scale(.74); transform-origin: 50% 100%; opacity: .6; transition: transform .35s, opacity .35s;
}
.top-item:last-child { margin-right: 0; }
.top-item.foco { transform: none; opacity: 1; }
.top-cartaz {
  display: flex; align-items: center; justify-content: center; width: 100%; aspect-ratio: 3 / 4; overflow: hidden;
  background: #1a1a1a; border-radius: 10px; box-shadow: 0 12px 26px rgba(0,0,0,.45);
  font-family: var(--fonte-titulo); font-size: 24px; line-height: 1.2; text-align: center;
}
.top-cartaz img, .top-mini img { display: block; width: 100%; height: 100%; object-fit: cover; user-select: none; -webkit-user-drag: none; }
.top-cartaz span { padding: 16px; }
.top-sala .top-seta { position: absolute; z-index: 3; top: 62%; width: 50px; height: 50px; border-radius: 50%; background: rgba(0,0,0,.45); font-size: 26px; line-height: 1; padding: 0; }
.top-sala .top-seta:hover { background: rgba(0,0,0,.7); }
.top-legenda { position: relative; z-index: 2; flex: none; height: var(--legenda); padding: 14px 20px 4px; text-align: center; overflow-y: auto; }
.top-legenda h2 { font-family: var(--fonte-titulo); font-size: clamp(25px, 3.2vw, 34px); font-weight: 600; line-height: 1.1; margin: 0; color: #fff; text-wrap: balance; }
.top-legenda p { font-size: 17px; line-height: 1.42; margin: 6px 0 0; color: #fff; }
.top-regua { position: relative; z-index: 2; flex: none; height: var(--regua); background: rgba(0,0,0,.27); padding: 0 20px; touch-action: none; cursor: ew-resize; user-select: none; -webkit-user-select: none; }
.top-barra { display: flex; height: 100%; max-width: 900px; margin: 0 auto; }
.top-barra span { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 5px; padding-bottom: 8px; color: rgba(255,255,255,.8); }
.top-barra i { width: 5px; height: 14px; border-radius: 3px; background: rgba(255,255,255,.56); transition: height .2s; }
.top-barra b { height: 19px; font-family: var(--fonte-titulo); font-size: 19px; font-weight: 500; line-height: 1; white-space: nowrap; }
.top-barra .foco { color: #F5C518; }
.top-barra .foco i { height: 26px; background: #F5C518; }
@media (max-width: 699px) { .top-barra span:not(.marco) b { visibility: hidden; } }
@media (min-width: 700px) {
  .top-sala { --cabeca: 66px; }
  .top-cabeca { flex-direction: row; align-items: flex-end; justify-content: space-between; }
  .top-cabeca h1 { font-size: 32px; align-self: center; padding-top: 14px; }
  .top-sala .top-abas button { padding: 0 16px; }
}
.top-lista { max-width: 1100px; margin: 0 auto; padding: 30px 20px 56px; font-family: var(--fonte-corpo); }
.top-lista h2 { font-family: var(--fonte-titulo); font-size: 32px; font-weight: 600; line-height: 1.1; margin: 0; color: var(--cor-titulo); }
.top-intro { font-size: 18px; line-height: 1.5; color: #333; max-width: 640px; margin: 8px 0 22px; }
.top-lista ol { list-style: none; margin: 0; padding: 0; }
.top-lista li { margin: 0; padding: 0; }
.top-linha { display: grid; grid-template-columns: 46px 52px minmax(0, 1fr); gap: 14px; align-items: center; padding: 10px 0; border-bottom: 1px solid #d9d2c8; color: #1a1a1a; text-decoration: none; }
.top-linha strong { font-family: var(--fonte-titulo); font-size: 32px; font-weight: 700; line-height: 1; text-align: center; }
.top-mini { width: 52px; aspect-ratio: 3 / 4; overflow: hidden; border-radius: 4px; background: #1a1a1a; }
.top-nome { display: block; font-family: var(--fonte-titulo); font-size: 20px; font-weight: 500; line-height: 1.15; }
.top-linha:hover .top-nome { text-decoration: underline; }
.top-direcao { display: block; font-size: 16px; line-height: 1.35; color: #5d5750; margin-top: 2px; }
.top-lista details { margin-top: 28px; max-width: 680px; }
.top-lista summary { font-size: 17px; font-weight: 600; padding: 10px 0; cursor: pointer; }
@media (min-width: 761px) {
  .top-lista ol { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: repeat(var(--linhas), auto); grid-auto-flow: column; column-gap: 40px; }
}
@media (prefers-reduced-motion: reduce) {
  .top-sala, .top-sala * { transition: none; }
}
`

// Se a capa não existir ou não carregar, mostra o título no lugar
function Cartaz({ musical, pequeno = false }) {
  const [falhou, setFalhou] = useState(false)
  const capa = (musical.capa || "").replace("https://pub-c2de81da01f44e4aa685a9b28614c01d.r2.dev", "https://img.musicalcast.com.br")
  if (!capa || falhou) return pequeno ? null : <span>{tituloNatural(musical.titulo)}</span>
  // Capas do R2 têm duas versões: no palco, o navegador escolhe conforme a tela
  const duasVersoes = /-(800|400)\.webp$/.test(capa)
  const p400 = capa.replace("-800.webp", "-400.webp")
  const p800 = capa.replace("-400.webp", "-800.webp")
  return (
    <img
      loading={pequeno ? "lazy" : undefined}
      sizes={duasVersoes && !pequeno ? "290px" : undefined}
      srcSet={duasVersoes && !pequeno ? `${p400} 400w, ${p800} 800w` : undefined}
      src={duasVersoes ? p400 : capa}
      alt={pequeno ? "" : `Cartaz de ${tituloNatural(musical.titulo)}`}
      draggable={false}
      onError={() => setFalhou(true)}
    />
  )
}

function Abas({ lista, onTrocar }) {
  return (
    <div className="top-abas">
      {Object.keys(LISTAS).map(chave => (
        <button type="button" key={chave} aria-pressed={chave === lista} onClick={() => onTrocar(chave)}>
          {LISTAS[chave].nome}
        </button>
      ))}
    </div>
  )
}

function Palco({ musicais, lista }) {
  const palcoRef = useRef(null)
  const fitaRef = useRef(null)
  const barraRef = useRef(null)
  const arrasto = useRef(null)
  const ignorarClique = useRef(false)
  const naRegua = useRef(false)

  // Volta ao cartaz em que a pessoa estava (ex.: abriu um musical e voltou)
  const [atual, setAtual] = useState(() => {
    const salvo = lerPosicao()
    return salvo.lista === lista ? Math.max(0, musicais.findIndex(m => m.id === salvo.id)) : 0
  })
  const atualRef = useRef(atual)
  const musical = musicais[atual]

  const irPara = useCallback((indice, suave = true) => {
    const fita = fitaRef.current
    if (!fita) return
    const el = fita.children[Math.max(0, Math.min(fita.children.length - 1, indice))]
    if (!el) return
    const semMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    fita.scrollTo({
      left: el.offsetLeft + el.offsetWidth / 2 - fita.clientWidth / 2,
      behavior: suave && !semMovimento ? "smooth" : "instant",
    })
  }, [])

  useEffect(() => {
    guardarPosicao({ lista, id: musicais[atual].id })
  }, [atual, lista, musicais])

  // Altura do cabeçalho do site + posição inicial (e de novo se a janela mudar)
  useLayoutEffect(() => {
    function ajustar() {
      const sala = palcoRef.current?.closest(".top-sala")
      if (!sala) return
      sala.style.setProperty("--topo", `${Math.round(sala.getBoundingClientRect().top + window.scrollY)}px`)
      irPara(atualRef.current, false)
    }
    ajustar()
    window.addEventListener("resize", ajustar)
    return () => window.removeEventListener("resize", ajustar)
  }, [irPara])

  // O cartaz mais perto do centro é o que fica em foco
  useEffect(() => {
    const fita = fitaRef.current
    let quadro = 0
    function medir() {
      const centro = fita.scrollLeft + fita.clientWidth / 2
      let melhor = 0
      let menor = Infinity
      for (let i = 0; i < fita.children.length; i++) {
        const el = fita.children[i]
        const distancia = Math.abs(el.offsetLeft + el.offsetWidth / 2 - centro)
        if (distancia < menor) { menor = distancia; melhor = i }
      }
      atualRef.current = melhor
      setAtual(melhor)
    }
    function aoRolar() {
      cancelAnimationFrame(quadro)
      quadro = requestAnimationFrame(medir)
    }
    fita.addEventListener("scroll", aoRolar, { passive: true })
    return () => { fita.removeEventListener("scroll", aoRolar); cancelAnimationFrame(quadro) }
  }, [])

  // Setas do teclado
  useEffect(() => {
    function aoTeclar(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || "")) return
      const passo = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
      if (!passo) return
      e.preventDefault()
      irPara(atualRef.current + passo)
    }
    window.addEventListener("keydown", aoTeclar)
    return () => window.removeEventListener("keydown", aoTeclar)
  }, [irPara])

  // Arrastar com o mouse (no celular, o deslize é o do próprio navegador)
  useEffect(() => {
    function mover(e) {
      const a = arrasto.current
      if (!a) return
      const dx = e.clientX - a.x
      if (!a.moveu && Math.abs(dx) > 5) { a.moveu = true; fitaRef.current.classList.add("arrastando") }
      if (a.moveu) fitaRef.current.scrollLeft = a.rolagem - dx
    }
    function soltar() {
      const a = arrasto.current
      arrasto.current = null
      if (!a || !a.moveu) return
      // O navegador dispara um clique ao soltar: ele não pode abrir o musical
      ignorarClique.current = true
      setTimeout(() => { ignorarClique.current = false }, 0)
      irPara(atualRef.current)
      setTimeout(() => fitaRef.current?.classList.remove("arrastando"), 420)
    }
    window.addEventListener("pointermove", mover)
    window.addEventListener("pointerup", soltar)
    window.addEventListener("pointercancel", soltar)
    return () => {
      window.removeEventListener("pointermove", mover)
      window.removeEventListener("pointerup", soltar)
      window.removeEventListener("pointercancel", soltar)
    }
  }, [irPara])

  function clicarItem(e, i) {
    if (ignorarClique.current) { e.preventDefault(); return }
    if (e.ctrlKey || e.metaKey || e.shiftKey) return // abrir em nova aba ou janela
    // Cartaz do lado vem para o centro; o do centro abre a página do musical
    if (i !== atualRef.current) { e.preventDefault(); irPara(i) }
  }

  function saltarNaRegua(e) {
    const r = barraRef.current.getBoundingClientRect()
    irPara(Math.floor(((e.clientX - r.left) / r.width) * musicais.length), false)
  }

  return (
    <>
      <div ref={palcoRef} className="top-palco">
        <div className={`top-numero lugar-${atual + 1}`} aria-hidden="true">{atual + 1}</div>

        <div ref={fitaRef} className="top-fita"
          onPointerDown={e => {
            if (e.pointerType === "mouse" && e.button === 0) {
              arrasto.current = { x: e.clientX, rolagem: fitaRef.current.scrollLeft, moveu: false }
            }
          }}>
          {musicais.map((m, i) => (
            <Link key={m.id} to={`/musical/${m.id}`} draggable={false}
              className={`top-item${i === atual ? " foco" : ""}`}
              aria-label={`${i + 1}º lugar: ${tituloNatural(m.titulo)}`}
              onClick={e => clicarItem(e, i)}>
              <div className="top-cartaz">
                {Math.abs(i - atual) <= VIZINHOS && <Cartaz musical={m} />}
              </div>
            </Link>
          ))}
        </div>

        {atual > 0 && (
          <button type="button" className="top-seta" style={{ left: "max(12px, calc(50% - 600px))" }} aria-label="Posição anterior" onClick={() => irPara(atualRef.current - 1)}>‹</button>
        )}
        {atual < musicais.length - 1 && (
          <button type="button" className="top-seta" style={{ right: "max(12px, calc(50% - 600px))" }} aria-label="Próxima posição" onClick={() => irPara(atualRef.current + 1)}>›</button>
        )}
      </div>

      <div className="top-legenda" aria-live="polite">
        <h2>{tituloNatural(musical.titulo)}</h2>
        {musical.direcao && <p>{textoDirecao(musical.direcao)}</p>}
      </div>

      <div className="top-regua" aria-hidden="true"
        onPointerDown={e => {
          naRegua.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
          saltarNaRegua(e)
        }}
        onPointerMove={e => { if (naRegua.current) saltarNaRegua(e) }}
        onPointerUp={() => { naRegua.current = false }}
        onPointerCancel={() => { naRegua.current = false }}>
        <div ref={barraRef} className="top-barra">
          {musicais.map((m, i) => (
            // No celular só aparecem os números 1, 5, 10, 15 e 20
            <span key={m.id} className={`${i === 0 || (i + 1) % 5 === 0 ? "marco" : ""}${i === atual ? " foco" : ""}`}>
              <i /><b>{i + 1}</b>
            </span>
          ))}
        </div>
      </div>
    </>
  )
}

function ListaCompleta({ musicais, cor }) {
  return (
    <ol style={{ "--linhas": Math.ceil(musicais.length / 2) }}>
      {musicais.map((m, i) => (
        <li key={m.id}>
          <Link to={`/musical/${m.id}`} className="top-linha">
            <strong style={{ color: cor }}>{i + 1}</strong>
            <div className="top-mini"><Cartaz musical={m} pequeno /></div>
            <div>
              <span className="top-nome">{tituloNatural(m.titulo)}</span>
              {m.direcao && <span className="top-direcao">{textoDirecao(m.direcao)}</span>}
            </div>
          </Link>
        </li>
      ))}
    </ol>
  )
}

function Ranking() {
  const [populares, setPopulares] = useState([])
  const [avaliados, setAvaliados] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(false)
  const [lista, setLista] = useState(() => LISTAS[lerPosicao().lista] ? lerPosicao().lista : "avaliados")

  useEffect(() => {
    async function buscarRanking() {
      try {
        const indice = await lerIndiceHome()
        if (indice) {
          const itens = indice.itens

          // ── Mais assistidos (só "já vi"; "quero ver" nunca incrementa popularidade) ──
          const listaPopulares = itens
            .filter(m => (m.popularidade || 0) > 0)
            .sort((a, b) => (b.popularidade || 0) - (a.popularidade || 0))
            .slice(0, TAMANHO_RANKING)

          // ── Mais bem avaliados (média bayesiana — só a ordem) ──
          // Âncora = média geral da plataforma, calculada em memória a partir do índice (custo zero)
          let somaGlobal = 0
          let votosGlobal = 0
          itens.forEach(m => {
            somaGlobal += Number(m.somaEstrelas) || 0
            votosGlobal += Number(m.totalVotos) || 0
          })
          const mediaGlobal = votosGlobal > 0 ? somaGlobal / votosGlobal : 0

          const listaAvaliados = itens
            .filter(m => (Number(m.totalVotos) || 0) > 0)
            .map(m => {
              const votos = Number(m.totalVotos) || 0
              const media = (Number(m.somaEstrelas) || 0) / votos
              const votosEfetivos = Math.min(votos, TETO_VOTOS)
              const score = (votosEfetivos / (votosEfetivos + PESO)) * media + (PESO / (votosEfetivos + PESO)) * mediaGlobal
              return { ...m, _score: score }
            })
            .sort((a, b) => b._score - a._score)
            .slice(0, TAMANHO_RANKING)

          setPopulares(listaPopulares)
          setAvaliados(listaAvaliados)
        }
      } catch (e) {
        console.error("Erro ao carregar ranking:", e)
        setErro(true)
      }
      setCarregando(false)
    }
    buscarRanking()
  }, [])

  const tema = LISTAS[lista]
  const musicais = useMemo(() => (lista === "avaliados" ? avaliados : populares), [lista, avaliados, populares])

  return (
    <main style={{ maxWidth: "none", width: "100%", margin: 0, padding: 0, minHeight: "60vh" }}>
      <style>{ESTILOS}</style>

      <section className="top-sala" aria-label="Top 20 do público" style={{ backgroundColor: tema.cor }}>
        <div className="top-cabeca">
          <h1>Top 20 do público</h1>
          <Abas lista={lista} onTrocar={setLista} />
        </div>
        {musicais.length > 0 ? (
          <Palco key={lista} musicais={musicais} lista={lista} />
        ) : (
          <p style={{ margin: "auto", padding: "0 20px", fontSize: "18px", color: "#fff", textAlign: "center" }}>
            {carregando
              ? "Carregando o ranking..."
              : erro
                ? "Não foi possível carregar o ranking. Recarregue a página para tentar de novo."
                : tema.vazio}
          </p>
        )}
      </section>

      {musicais.length > 0 && (
        <section className="top-lista">
          <h2>{tema.nome}</h2>
          <p className="top-intro">{tema.texto}</p>
          <ListaCompleta key={lista} musicais={musicais} cor={tema.cor} />

          {lista === "avaliados" && (
            <details>
              <summary>Como é calculado o ranking dos mais bem avaliados?</summary>
              <div style={{ marginTop: "8px" }}>
                <p style={{ fontSize: "16px", color: "#444", lineHeight: "1.7", marginBottom: "12px" }}>O ranking não usa a média simples das estrelas. Se usasse, um musical com uma única avaliação de 5 estrelas apareceria à frente de um musical com dezenas de avaliações e média 4,7 — o que não reflete a realidade.</p>
                <p style={{ fontSize: "16px", color: "#444", lineHeight: "1.7", marginBottom: "12px" }}>Para evitar isso, o MCDb usa uma média ponderada bayesiana. Na prática, isso significa que um título só alcança sua posição "real" no ranking depois de receber um número razoável de avaliações. Enquanto tem poucos votos, sua nota fica puxada na direção da média geral da plataforma, e vai se firmando à medida que mais pessoas avaliam.</p>
                <p style={{ fontSize: "16px", color: "#444", lineHeight: "1.7", marginBottom: "12px" }}>Há ainda um limite no peso do volume: a partir de {TETO_VOTOS} avaliações, votos adicionais não aumentam mais a influência do título no cálculo. A média em si continua considerando todos os votos recebidos — o teto existe para que a posição no ranking reflita o quanto o público gostou, e não o tamanho do público.</p>
                <p style={{ fontSize: "16px", color: "#444", lineHeight: "1.7" }}>O resultado é um ranking mais justo: títulos muito bem avaliados por muita gente sobem de forma consistente, enquanto notas extremas baseadas em pouquíssimos votos não distorcem o topo da lista.</p>
              </div>
            </details>
          )}
        </section>
      )}
    </main>
  )
}

export default Ranking
