import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { lerIndiceHome } from "../indiceHome"
import CardMusical from "../components/CardMusical"

// Texto de abertura da página
const INTRODUCAO = "O acervo histórico do MCDb: montagens marcantes do teatro musical brasileiro, escolhidas pelo Musical Cast e organizadas por década. Muito do que está registrado aqui nunca tinha sido publicado na internet."

// Parágrafo de contexto de cada década (opcional).
// Para adicionar, escreva o texto entre as aspas. Década vazia não mostra parágrafo.
const TEXTOS_DECADAS = {
  1950: "",
  1960: "",
  1970: "",
  1980: "",
  1990: "",
  2000: "",
}

// Cor da parede em cada década. Use cores escuras: o texto por cima é branco.
const CORES_DECADAS = {
  1950: "#2b2b2b",
  1960: "#5e2a6b",
  1970: "#a01712",
  1980: "#0f4c7a",
  1990: "#0b5a30",
  2000: "#b04600",
}
const COR_PADRAO = "#2b2b2b"

// Quantos cartazes carregar de cada lado do que está no centro
const VIZINHOS = 8

const CHAVE_POSICAO = "museu-posicao"

// Pega o primeiro ano de 4 dígitos do campo (funciona com "1985", "1985-1987" etc.)
function extrairAno(ano) {
  const achado = String(ano || "").match(/\d{4}/)
  return achado ? Number(achado[0]) : null
}

function nomeDecada(decada) {
  if (decada === null) return "Sem ano definido"
  if (decada < 2000 && decada % 100 !== 0) return `Anos ${decada % 100}`
  return `Anos ${decada}`
}

function contarMusicais(n) {
  return `${n} ${n === 1 ? "musical" : "musicais"}`
}

// "Hair (1969)" vira "Hair", porque o ano já aparece no fundo
function tituloSemAno(titulo, ano) {
  return ano ? (titulo || "").replace(` (${ano})`, "") : (titulo || "")
}

function lerPosicao() {
  try { return JSON.parse(sessionStorage.getItem(CHAVE_POSICAO)) || {} } catch { return {} }
}

function guardarPosicao(dados) {
  try { sessionStorage.setItem(CHAVE_POSICAO, JSON.stringify({ ...lerPosicao(), ...dados })) } catch { /* sem armazenamento, começa do início */ }
}

// O card exige essas props; sem usuário, a barra de botões não aparece
const semUsuario = {
  usuario: null,
  jaViSet: new Set(),
  queroVerSet: new Set(),
  listas: [],
  musicaisNasListas: {},
  dropdownAberto: false,
  onToggleJaVi: () => {},
  onToggleQueroVer: () => {},
  onAbrirDropdown: () => {},
  onToggleNaLista: () => {},
  onCriarLista: () => {},
}

const ESTILOS = `
.museu-sala, .museu-sala * { box-sizing: border-box; }
.museu-sala {
  position: relative; display: flex; flex-direction: column; overflow: hidden;
  --tela: 100vh;
  --altura: max(600px, min(1000px, var(--tela) - var(--topo, 70px)));
  --legenda: 138px; --folga: 56px;
  /* O cartaz cresce até onde cabe entre o topo, a legenda e a régua */
  --p: min(290px, 64vw, (var(--altura) - var(--legenda) - var(--folga) - 178px) * .75);
  height: var(--altura);
  color: #fff; font-family: var(--fonte-corpo); transition: background-color .7s;
}
@supports (height: 100svh) { .museu-sala { --tela: 100svh; } }
.museu-sala::before {
  content: ""; position: absolute; inset: 0; pointer-events: none;
  background: radial-gradient(ellipse 340px 62% at 50% 40%, rgba(255,255,255,.25), rgba(255,255,255,0) 100%);
}
.museu-sala button { font-family: var(--fonte-corpo); color: #fff; background: none; border: 0; cursor: pointer; margin: 0; }
.museu-sala :focus-visible { outline: 3px solid #F5C518; outline-offset: 3px; }
.museu-topo { position: relative; z-index: 3; display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 20px 0; }
.museu-topo h1 { font-family: var(--fonte-titulo); font-size: 28px; font-weight: 600; line-height: 1.1; margin: 0; color: #fff; }
.museu-sala .museu-modo { min-height: 44px; padding: 0 14px; border: 2px solid rgba(255,255,255,.56); border-radius: 6px; font-size: 16px; font-weight: 600; }
.museu-ano {
  position: absolute; top: 50px; left: 0; right: 0; text-align: center; white-space: nowrap; pointer-events: none;
  font-family: var(--fonte-titulo); font-size: min(33vw, 34vh); font-weight: 700; line-height: 1; letter-spacing: .02em; color: rgba(255,255,255,.3);
}
.museu-fita {
  position: relative; flex: 1; min-height: 0; display: flex; align-items: center;
  overflow-x: auto; overflow-y: hidden; scroll-snap-type: x mandatory; scrollbar-width: none;
  padding: var(--folga) calc(50% - var(--p) / 2) 0; cursor: grab;
}
.museu-fita::-webkit-scrollbar { display: none; }
.museu-fita.arrastando { cursor: grabbing; scroll-snap-type: none; }
.museu-item {
  flex: none; width: var(--p); margin-right: 14px; scroll-snap-align: center;
  color: #fff; text-decoration: none; transform: scale(.78); opacity: .62; transition: transform .35s, opacity .35s;
}
.museu-item:last-child { margin-right: 0; }
.museu-item.foco { transform: none; opacity: 1; }
.museu-cartaz {
  display: flex; align-items: center; justify-content: center; width: 100%; aspect-ratio: 3 / 4; overflow: hidden;
  background: rgba(0,0,0,.35); box-shadow: 0 14px 26px rgba(0,0,0,.5);
  font-family: var(--fonte-titulo); font-size: 22px; line-height: 1.2; text-align: center;
}
.museu-cartaz img { display: block; width: 100%; height: 100%; object-fit: cover; user-select: none; -webkit-user-drag: none; }
.museu-cartaz span { padding: 16px; }
.museu-decada { text-align: center; }
.museu-decada h2 { font-family: var(--fonte-titulo); font-size: min(76px, 19vw); font-weight: 700; line-height: 1.08; margin: 0; color: #fff; }
.museu-decada p { font-size: 19px; margin: 10px 0 0; color: #fff; }
.museu-legenda { position: relative; z-index: 2; width: 100%; max-width: 760px; height: var(--legenda); margin: 0 auto; padding: 16px 66px 6px; text-align: center; overflow-y: auto; }
.museu-legenda h2 { font-family: var(--fonte-titulo); font-size: clamp(23px, 3.4vw, 34px); font-weight: 600; line-height: 1.1; margin: 0; color: #fff; }
.museu-legenda p { font-size: 17px; line-height: 1.42; margin: 7px auto 0; max-width: 52ch; color: #fff; }
.museu-sala .museu-seta { position: absolute; z-index: 3; bottom: 160px; width: 48px; height: 48px; border-radius: 50%; background: rgba(0,0,0,.4); font-size: 24px; line-height: 1; padding: 0; }
.museu-sala .museu-seta:hover { background: rgba(0,0,0,.65); }
.museu-regua { position: relative; z-index: 2; background: rgba(0,0,0,.33); padding: 14px 20px 4px; touch-action: none; cursor: ew-resize; user-select: none; -webkit-user-select: none; }
.museu-barra { position: relative; height: 46px; border-bottom: 2px solid rgba(255,255,255,.56); }
.museu-barra i { position: absolute; height: 9px; background: rgba(255,255,255,.63); }
.museu-barra i.foco { background: #F5C518; box-shadow: 0 0 0 2px #F5C518; }
.museu-decadas { position: relative; height: 46px; }
.museu-sala .museu-decadas button { position: absolute; min-height: 44px; padding: 0; font-family: var(--fonte-titulo); font-size: 20px; font-weight: 500; color: rgba(255,255,255,.8); }
.museu-sala .museu-decadas button.foco { color: #F5C518; }
@media (min-width: 700px) {
  .museu-ano { top: 34px; font-size: min(26vw, 25vh, 250px); color: rgba(255,255,255,.4); }
  .museu-sala { --legenda: 150px; --folga: min(12vh, 130px); }
}
@media (prefers-reduced-motion: reduce) {
  .museu-sala, .museu-item { transition: none; }
}
`

function Cartaz({ musical, titulo }) {
  const capa = (musical.capa || "").replace("https://pub-c2de81da01f44e4aa685a9b28614c01d.r2.dev", "https://img.musicalcast.com.br")
  if (!capa) return <span>{titulo}</span>
  // Capas do R2 têm duas versões: o navegador escolhe conforme a tela
  const duasVersoes = /-(800|400)\.webp$/.test(capa)
  const pequena = capa.replace("-800.webp", "-400.webp")
  const grande = capa.replace("-400.webp", "-800.webp")
  return (
    <img
      src={duasVersoes ? pequena : capa}
      srcSet={duasVersoes ? `${pequena} 400w, ${grande} 800w` : undefined}
      sizes={duasVersoes ? "290px" : undefined}
      alt={`Cartaz de ${musical.titulo}`}
      draggable={false}
    />
  )
}

function LinhaDoTempo({ grupos, onVerLista }) {
  const salaRef = useRef(null)
  const fitaRef = useRef(null)
  const barraRef = useRef(null)
  const atualRef = useRef(0)
  const arrasto = useRef(null)
  const ignorarClique = useRef(false)
  const naRegua = useRef(false)

  // Sequência da parede: painel da década, cartazes da década, próximo painel...
  const paradas = useMemo(() => grupos.flatMap(g => [
    { chave: `d-${g.decada}`, painel: true, decada: g.decada, total: g.musicais.length },
    ...g.musicais.map(m => ({ chave: m.id, decada: g.decada, musical: m, ano: m.anoNumero })),
  ]), [grupos])

  // Volta ao cartaz em que a pessoa estava (ex.: abriu um musical e voltou)
  const [atual, setAtual] = useState(() => {
    const salvo = paradas.findIndex(p => p.chave === lerPosicao().chave)
    return salvo >= 0 ? salvo : Math.min(1, paradas.length - 1)
  })
  const parada = paradas[atual] || paradas[0]

  // Régua: um bloquinho por musical, empilhados quando são do mesmo ano
  const regua = useMemo(() => {
    const comAno = paradas.map((p, i) => ({ ...p, i })).filter(p => p.musical && p.ano)
    if (comAno.length === 0) return null
    const inicio = Math.floor(comAno[0].ano / 10) * 10
    const anos = Math.max(...comAno.map(p => p.ano)) - inicio + 1
    const pilha = {}
    const marcas = comAno.map(p => {
      const nivel = pilha[p.ano] || 0
      pilha[p.ano] = nivel + 1
      return { ...p, nivel }
    })
    const altura = Math.max(...Object.values(pilha))
    return { inicio, anos, marcas, passo: Math.min(11, 44 / altura) }
  }, [paradas])

  const irPara = useCallback((indice, suave = true) => {
    const fita = fitaRef.current
    if (!fita) return
    const i = Math.max(0, Math.min(fita.children.length - 1, indice))
    const el = fita.children[i]
    if (!el) return
    const semMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    fita.scrollTo({
      left: el.offsetLeft + el.offsetWidth / 2 - fita.clientWidth / 2,
      behavior: suave && !semMovimento ? "smooth" : "instant",
    })
  }, [])

  useEffect(() => {
    atualRef.current = atual
    if (paradas[atual]) guardarPosicao({ chave: paradas[atual].chave })
  }, [atual, paradas])

  // Altura do cabeçalho do site + posição inicial (e de novo se a janela mudar)
  useLayoutEffect(() => {
    function ajustar() {
      const sala = salaRef.current
      if (!sala) return
      sala.style.setProperty("--topo", `${Math.round(sala.getBoundingClientRect().top + window.scrollY)}px`)
      irPara(atualRef.current, false)
    }
    atualRef.current = atual
    ajustar()
    window.addEventListener("resize", ajustar)
    return () => window.removeEventListener("resize", ajustar)
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    // Cartaz do lado vem para o centro; o do centro abre a página do musical
    if (i !== atualRef.current) { e.preventDefault(); irPara(i) }
  }

  function saltarNaRegua(e) {
    const r = barraRef.current.getBoundingClientRect()
    const ano = regua.inicio + ((e.clientX - r.left) / r.width) * regua.anos
    let alvo = regua.marcas[0]
    for (const m of regua.marcas) {
      if (Math.abs(m.ano + 0.5 - ano) < Math.abs(alvo.ano + 0.5 - ano)) alvo = m
    }
    irPara(alvo.i, false)
  }

  const posicao = (ano) => ((ano - regua.inicio) / regua.anos) * 100

  return (
    <section ref={salaRef} className="museu-sala" aria-label="Linha do tempo do Museu"
      style={{ backgroundColor: CORES_DECADAS[parada.decada] || COR_PADRAO }}>
      <div className="museu-topo">
        <h1>Museu MCDb</h1>
        <button type="button" className="museu-modo" onClick={onVerLista}>Ver em lista</button>
      </div>

      <div className="museu-ano" aria-hidden="true">{parada.painel ? "" : parada.ano}</div>

      <div ref={fitaRef} className="museu-fita"
        onPointerDown={e => {
          if (e.pointerType === "mouse" && e.button === 0) {
            arrasto.current = { x: e.clientX, rolagem: fitaRef.current.scrollLeft, moveu: false }
          }
        }}>
        {paradas.map((p, i) => p.painel ? (
          <div key={p.chave} className={`museu-item museu-decada${i === atual ? " foco" : ""}`} onClick={e => clicarItem(e, i)}>
            <h2>{nomeDecada(p.decada)}</h2>
            <p>{contarMusicais(p.total)}</p>
          </div>
        ) : (
          <Link key={p.chave} to={`/musical/${p.chave}`} draggable={false}
            className={`museu-item${i === atual ? " foco" : ""}`}
            aria-label={`${tituloSemAno(p.musical.titulo, p.ano)}${p.ano ? `, ${p.ano}` : ""}`}
            onClick={e => clicarItem(e, i)}>
            <div className="museu-cartaz">
              {Math.abs(i - atual) <= VIZINHOS && <Cartaz musical={p.musical} titulo={tituloSemAno(p.musical.titulo, p.ano)} />}
            </div>
          </Link>
        ))}
      </div>

      {atual > 0 && (
        <button type="button" className="museu-seta" style={{ left: "12px" }} aria-label="Anterior" onClick={() => irPara(atualRef.current - 1)}>‹</button>
      )}
      {atual < paradas.length - 1 && (
        <button type="button" className="museu-seta" style={{ right: "12px" }} aria-label="Próximo" onClick={() => irPara(atualRef.current + 1)}>›</button>
      )}

      <div className="museu-legenda" aria-live="polite">
        {parada.painel ? (
          <p>{TEXTOS_DECADAS[parada.decada] || "Deslize para o lado para entrar na década."}</p>
        ) : (
          <>
            <h2>{tituloSemAno(parada.musical.titulo, parada.ano)}</h2>
            {parada.musical.fraseMuseu && <p>{parada.musical.fraseMuseu}</p>}
          </>
        )}
      </div>

      {regua && (
        <div className="museu-regua"
          onPointerDown={e => {
            if (e.target.closest("button")) return
            naRegua.current = true
            e.currentTarget.setPointerCapture(e.pointerId)
            saltarNaRegua(e)
          }}
          onPointerMove={e => { if (naRegua.current) saltarNaRegua(e) }}
          onPointerUp={() => { naRegua.current = false }}
          onPointerCancel={() => { naRegua.current = false }}>
          <div ref={barraRef} className="museu-barra">
            {regua.marcas.map(m => (
              <i key={m.chave} className={m.i === atual ? "foco" : ""}
                style={{ left: `${posicao(m.ano)}%`, width: `${72 / regua.anos}%`, bottom: `${m.nivel * regua.passo}px`, height: `${regua.passo - 2}px` }} />
            ))}
          </div>
          <div className="museu-decadas">
            {grupos.filter(g => g.decada !== null).map(g => (
              <button type="button" key={g.decada} className={g.decada === parada.decada ? "foco" : ""}
                aria-label={`Ir para ${nomeDecada(g.decada)}`}
                style={posicao(g.decada) > 90 ? { right: 0 } : { left: `${posicao(g.decada)}%` }}
                onClick={() => irPara(paradas.findIndex(p => p.painel && p.decada === g.decada))}>
                {g.decada < 2000 ? g.decada % 100 : g.decada}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

function ListaPorDecada({ grupos, onVerLinha }) {
  const idDecada = (decada) => `decada-${decada === null ? "sem-ano" : decada}`

  return (
    <div style={{ maxWidth: "1100px", margin: "0 auto", padding: "32px 20px 64px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap", marginBottom: "8px" }}>
        <h1 className="page-title" style={{ margin: 0 }}>Museu MCDb</h1>
        <button type="button" onClick={onVerLinha}
          style={{ minHeight: "44px", padding: "0 16px", background: "#0a2c59", color: "#fff", border: "none", borderRadius: "6px", fontFamily: "var(--fonte-corpo)", fontSize: "16px", fontWeight: "600", cursor: "pointer" }}>
          Ver linha do tempo
        </button>
      </div>
      <p style={{ fontSize: "17px", color: "#555", lineHeight: "1.6", maxWidth: "680px", margin: "0 0 24px" }}>
        {INTRODUCAO}
      </p>

      {/* Atalhos para cada década */}
      {grupos.length > 1 && (
        <nav style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "40px" }}>
          {grupos.map(g => (
            <a
              key={idDecada(g.decada)}
              href={`#${idDecada(g.decada)}`}
              style={{
                fontFamily: "var(--fonte-corpo)", fontSize: "15px", fontWeight: "600",
                color: "#0a2c59", textDecoration: "none",
                border: "1px solid #d8dce4", borderRadius: "99px", padding: "6px 14px",
              }}
            >
              {nomeDecada(g.decada)}
            </a>
          ))}
        </nav>
      )}

      {grupos.map(g => (
        <section key={idDecada(g.decada)} id={idDecada(g.decada)} style={{ marginBottom: "56px", scrollMarginTop: "90px" }}>
          <div style={{ borderTop: "3px solid #F5C518", paddingTop: "14px", marginBottom: "20px" }}>
            <h2 style={{
              fontFamily: "var(--fonte-titulo)", color: "var(--cor-titulo)",
              fontSize: "clamp(28px, 5vw, 40px)", fontWeight: "700", margin: 0, lineHeight: 1.1,
            }}>
              {nomeDecada(g.decada)}
            </h2>
            <p style={{ fontSize: "15px", color: "#777", margin: "4px 0 0" }}>{contarMusicais(g.musicais.length)}</p>
            {g.decada !== null && TEXTOS_DECADAS[g.decada] && (
              <p style={{ fontSize: "15px", color: "#444", lineHeight: "1.65", maxWidth: "680px", margin: "12px 0 0" }}>
                {TEXTOS_DECADAS[g.decada]}
              </p>
            )}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: "20px" }}>
            {g.musicais.map(m => (
              <CardMusical
                key={m.id}
                musical={m}
                {...semUsuario}
                metaExtra={
                  <p style={{ fontSize: "12px", color: "#888", margin: 0 }}>
                    {m.anoNumero || "Ano não informado"}
                  </p>
                }
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

function Museu() {
  const [grupos, setGrupos] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(false)
  const [emLista, setEmLista] = useState(() => lerPosicao().lista === true)

  useEffect(() => {
    async function carregar() {
      try {
        const indice = await lerIndiceHome()
        const itens = (indice?.itens || []).filter(m => m.museu === true)

        // Agrupa por década
        const mapa = new Map()
        for (const m of itens) {
          const ano = extrairAno(m.ano)
          const decada = ano === null ? null : Math.floor(ano / 10) * 10
          if (!mapa.has(decada)) mapa.set(decada, [])
          mapa.get(decada).push({ ...m, anoNumero: ano })
        }

        // Décadas do mais antigo ao mais recente; "sem ano" vai para o fim
        const lista = [...mapa.entries()]
          .sort(([a], [b]) => {
            if (a === null) return 1
            if (b === null) return -1
            return a - b
          })
          .map(([decada, musicais]) => ({
            decada,
            musicais: musicais.sort((x, y) =>
              (x.anoNumero || 0) - (y.anoNumero || 0) ||
              x.titulo.localeCompare(y.titulo, "pt-BR")
            ),
          }))

        setGrupos(lista)
      } catch (e) {
        console.error("Erro ao carregar o Museu:", e)
        setErro(true)
      } finally {
        setCarregando(false)
      }
    }
    carregar()
  }, [])

  function mudarModo(lista) {
    guardarPosicao({ lista })
    setEmLista(lista)
    window.scrollTo(0, 0)
  }

  const pronto = !carregando && !erro && grupos.length > 0

  return (
    <main style={{ maxWidth: "none", width: "100%", margin: 0, padding: 0, minHeight: "60vh" }}>
      <style>{ESTILOS}</style>

      {carregando && !emLista && (
        <div className="museu-sala" style={{ backgroundColor: COR_PADRAO }}>
          <div className="museu-topo"><h1>Museu MCDb</h1></div>
          <p style={{ margin: "auto", fontSize: "18px", color: "#fff" }}>Carregando o acervo...</p>
        </div>
      )}

      {((carregando && emLista) || (!carregando && !pronto)) && (
        <div style={{ maxWidth: "1100px", margin: "0 auto", padding: "32px 20px 64px" }}>
          <h1 className="page-title">Museu MCDb</h1>
          <p style={{ fontSize: "17px", color: erro ? "#c0392b" : "#666" }}>
            {carregando
              ? "Carregando o acervo..."
              : erro
                ? "Não foi possível carregar o Museu. Recarregue a página para tentar de novo."
                : "Nenhum musical no Museu ainda."}
          </p>
        </div>
      )}

      {pronto && emLista && <ListaPorDecada grupos={grupos} onVerLinha={() => mudarModo(false)} />}

      {pronto && !emLista && (
        <>
          <LinhaDoTempo grupos={grupos} onVerLista={() => mudarModo(true)} />
          <p style={{ fontSize: "17px", color: "#555", lineHeight: "1.6", maxWidth: "720px", margin: "0 auto", padding: "32px 20px 40px" }}>
            {INTRODUCAO}
          </p>
        </>
      )}
    </main>
  )
}

export default Museu
