// src/pages/Destaques.jsx
// Página Destaques, em duas partes:
//   1. Palco: um artista por vez, com o retrato no centro e as fotos de cena atrás dele.
//      As fotos de cena são as três primeiras de "Fotos de trabalho", no /admin.
//   2. Todos os artistas, em ordem alfabética.
// Leituras: uma por artista publicado e o índice da Home, só para contar os musicais.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigationType } from "react-router-dom"
import { collection, query, where, getDocs } from "firebase/firestore"
import { db } from "../firebase"
import { lerIndiceHome } from "../indiceHome"
import ALIASES from "../aliases.json"

const FOTOS_DE_CENA = 3   // quantas fotos de trabalho entram no palco
const VIZINHOS = 1        // artistas de cada lado que já ficam com as fotos carregadas
const CHAVE = "destaques-estado"

// Deriva a miniatura -400 a partir da URL -800 do R2; outras URLs passam intactas
function thumb(url) {
  if (!url) return ""
  return url.includes("-800.webp") ? url.replace("-800.webp", "-400.webp") : url
}

// Mesma regra do Pessoa.jsx: ignora acento e maiúscula
const normalizar = (texto) =>
  (texto || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")

const linkPerfil = (a) => `/pessoa/${encodeURIComponent(a.nome)}`
const textoTotal = (n) => `${n} ${n === 1 ? "musical" : "musicais"}`

// Quantos musicais cada artista tem, pela mesma regra da página da pessoa:
// nome exato em qualquer crédito, contando também as grafias do aliases.json.
function contarMusicais(artistas, itens) {
  const donos = new Map() // nome normalizado -> ids dos artistas
  artistas.forEach((a) => {
    const nome = (a.nome || "").trim().toLowerCase()
    const oficial = (ALIASES[nome] || nome).toLowerCase()
    const nomes = [oficial, ...Object.keys(ALIASES).filter((k) => ALIASES[k].toLowerCase() === oficial)]
    nomes.map(normalizar).forEach((n) => donos.set(n, new Set(donos.get(n)).add(a.id)))
  })
  const totais = Object.fromEntries(artistas.map((a) => [a.id, 0]))
  itens.forEach((m) => {
    const dosCampos = [
      m.direcao, m.direcaoMusical, m.producao, m.elenco, m.elencoAdicional,
      m.versionista, m.textoOriginal, m.musicaOriginal,
    ].filter(Boolean).flatMap((c) => c.split(",")).map((n) => n.trim())
    const daEquipe = [...(m.equipeCriativa || []), ...(m.musicos || [])].flatMap((i) => i.nomes || [])
    const presentes = new Set()
    ;[...dosCampos, ...daEquipe].forEach((n) => donos.get(normalizar(n))?.forEach((id) => presentes.add(id)))
    presentes.forEach((id) => { totais[id]++ })
  })
  return totais
}

function embaralhar(lista) {
  const nova = [...lista]
  for (let i = nova.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[nova[i], nova[j]] = [nova[j], nova[i]]
  }
  return nova
}

function lerEstado() {
  try { return JSON.parse(sessionStorage.getItem(CHAVE)) || {} } catch { return {} }
}
function guardarEstado(dados) {
  try { sessionStorage.setItem(CHAVE, JSON.stringify({ ...lerEstado(), ...dados })) } catch { /* sem armazenamento, começa do início */ }
}

const semMovimento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

const ESTILOS = `
.dq { font-family: var(--fonte-corpo); color: #1a1a1a; font-size: 18px; line-height: 1.45; }
.dq h1, .dq h2, .dq h3 { font-family: var(--fonte-titulo); font-weight: 600; line-height: 1.12; margin: 0; }
.dq p { margin: 0; }
.dq button { font-family: inherit; cursor: pointer; }
.dq a { text-decoration: none; }
.dq img { display: block; }
.dq :focus-visible { outline: 3px solid #0a2c59; outline-offset: 3px; }
.dq-sala :focus-visible { outline-color: #fff; }
.dq-lim { max-width: 1100px; margin: 0 auto; padding: 0 20px; box-sizing: border-box; }

.dq-sala { background: radial-gradient(ellipse at 50% 36%, #d9601f, #b3420f 48%, #8a2f08); color: #fff; padding-top: 18px; min-height: 640px; overflow: hidden; }
.dq-topo { display: flex; flex-wrap: wrap; gap: 4px 24px; justify-content: space-between; align-items: baseline; }
.dq .dq-topo h1 { font-size: 32px; color: #fff; }
.dq-palco { position: relative; }
.dq-trilho { position: relative; display: flex; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; padding: 18px max(0px, calc(50% - 340px)) 26px; }
.dq-trilho::-webkit-scrollbar { display: none; }
.dq-vez { flex: 0 0 min(100%, 680px); height: clamp(330px, 50vh, 480px); position: relative; scroll-snap-align: center; scroll-snap-stop: always; opacity: .35; transform: scale(.86); transition: opacity .35s, transform .35s; }
.dq-vez.foco { opacity: 1; transform: none; }
.dq-vez:not(.foco) .dq-foto { pointer-events: none; }
.dq .dq-foto { display: flex; align-items: center; justify-content: center; position: absolute; bottom: 0; left: 50%; height: 100%; aspect-ratio: 3 / 4; padding: 0; border: 0; border-radius: 10px; overflow: hidden; background: #5e2005; color: #fff; font-size: 20px; box-shadow: 0 14px 32px rgba(50,12,0,.5); transform-origin: 50% 100%; transition: transform .45s cubic-bezier(.3,.9,.3,1), filter .35s, opacity .35s; }
.dq-foto img { width: 100%; height: 100%; object-fit: cover; object-position: 50% 20%; }
.dq-foto img.logo { object-fit: contain; padding: 24px; box-sizing: border-box; background: #fff; }
.dq-letra { font-family: var(--fonte-titulo); font-size: 90px; color: #F5C518; }
.dq-foto.centro { transform: translateX(-50%); z-index: 3; }
.dq-foto.dir { transform: translateX(15%) scale(.8) rotate(3deg); z-index: 2; filter: brightness(.72); }
.dq-foto.esq { transform: translateX(-115%) scale(.8) rotate(-3deg); z-index: 2; filter: brightness(.72); }
.dq-foto.fora { transform: translateX(-50%) scale(.7); z-index: 1; opacity: 0; pointer-events: none; }
.dq-foto.dir:hover, .dq-foto.esq:hover { filter: none; }
.dq .dq-seta { position: absolute; top: 50%; margin-top: -26px; z-index: 5; width: 52px; height: 52px; border: 0; border-radius: 50%; background: rgba(30,8,0,.78); color: #fff; font-size: 30px; line-height: 1; padding: 0 0 4px; }
.dq-seta:disabled { visibility: hidden; }
.dq-info { text-align: center; min-height: 222px; }
.dq .dq-info h2 { font-size: clamp(38px, 9vw, 54px); color: #fff; text-wrap: balance; }
.dq .dq-faz { font-size: 20px; max-width: 620px; margin: 4px auto 0; text-wrap: balance; }
.dq .dq-qtd { font-family: var(--fonte-titulo); font-weight: 500; font-size: 22px; line-height: 1.3; min-height: 29px; margin: 8px 0 14px; }
.dq .dq-perfil { display: inline-flex; align-items: center; justify-content: center; min-height: 52px; box-sizing: border-box; padding: 8px 30px; border-radius: 8px; background: #F5C518; color: #1a1a1a; font-size: 19px; font-weight: 700; }
.dq-rostos { background: #6e2405; margin-top: 24px; }
.dq-rostos > div { position: relative; display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; width: max-content; max-width: 100%; margin: 0 auto; padding: 14px 20px; box-sizing: border-box; }
.dq-rostos > div::-webkit-scrollbar { display: none; }
.dq .dq-rostos button { flex: none; width: 62px; height: 62px; padding: 0; box-sizing: border-box; border: 3px solid transparent; border-radius: 10px; overflow: hidden; background: none; opacity: .6; transition: opacity .2s; }
.dq-rostos img { width: 100%; height: 100%; object-fit: cover; object-position: 50% 14%; border-radius: 6px; }
.dq-rostos img.logo { object-fit: contain; background: #fff; }
.dq-rostos .dq-letra { font-size: 30px; }
.dq .dq-rostos button:hover { opacity: 1; }
.dq .dq-rostos button[aria-current="true"] { opacity: 1; border-color: #F5C518; }
.dq-aviso { padding: 190px 20px; text-align: center; font-size: 20px; }

.dq-todos { padding-top: clamp(38px, 6vw, 60px); padding-bottom: 70px; }
.dq .dq-todos h2 { font-size: clamp(32px, 7vw, 42px); color: #0a2c59; margin-bottom: 20px; }
.dq-grade { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(46%, 190px), 1fr)); gap: 26px 20px; }
.dq-grade a { color: inherit; min-width: 0; }
.dq-quadro { position: relative; aspect-ratio: 3 / 4; border-radius: 10px; overflow: hidden; background: #0a2c59; display: flex; align-items: center; justify-content: center; }
.dq-quadro img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 50% 20%; }
.dq-quadro img.logo { object-fit: contain; padding: 16px; box-sizing: border-box; background: #fff; }
.dq-quadro img.cena { opacity: 0; transition: opacity .3s; }
.dq-grade a:hover img.cena { opacity: 1; }
.dq .dq-grade h3 { font-size: 23px; margin: 10px 0 2px; color: #1a1a1a; }
.dq .dq-grade p { font-size: 17px; color: #555; }

@media (max-width: 600px) {
  .dq-vez { height: clamp(300px, 43vh, 360px); }
  .dq-foto.dir { transform: translateX(-12%) scale(.84) rotate(3deg); }
  .dq-foto.esq { transform: translateX(-88%) scale(.84) rotate(-3deg); }
  .dq .dq-seta { display: none; }
}
@media (prefers-reduced-motion: reduce) { .dq * { transition: none !important; } }
`

// Retrato do artista. Sem imagem, ou se ela não carregar, aparece a inicial do nome.
function Retrato({ artista, pequeno, lazy }) {
  const [falhou, setFalhou] = useState(false)
  if (!artista.imagem || falhou) {
    return <span className="dq-letra">{(artista.nome || "?").charAt(0).toUpperCase()}</span>
  }
  return (
    <img src={pequeno ? thumb(artista.imagem) : artista.imagem} alt="" draggable={false}
      loading={lazy ? "lazy" : undefined}
      className={artista.tipoImagem === "logo" ? "logo" : undefined} onError={() => setFalhou(true)} />
  )
}

// Um artista no palco: a foto do centro abre o perfil, e as do lado vêm para o centro.
function Vez({ artista, emFoco, carregar, onEscolher }) {
  const [centro, setCentro] = useState(0)
  const [quebradas, setQuebradas] = useState([])
  const cenas = artista.cenas.filter((url) => !quebradas.includes(url))
  const total = cenas.length + 1

  // Ao sair do foco, volta para o retrato
  const [estavaEmFoco, setEstavaEmFoco] = useState(emFoco)
  if (estavaEmFoco !== emFoco) {
    setEstavaEmFoco(emFoco)
    if (!emFoco) setCentro(0)
  }

  const atual = centro < total ? centro : 0
  const lugarDe = (k) => {
    const p = (k - atual + total) % total
    return p === 0 ? "centro" : p === 1 ? "dir" : p === total - 1 ? "esq" : "fora"
  }

  return (
    <div className={`dq-vez${emFoco ? " foco" : ""}`} onClick={() => { if (!emFoco) onEscolher() }}
      style={{ cursor: emFoco ? "default" : "pointer" }}>
      {[null, ...cenas].map((url, k) => {
        const lugar = lugarDe(k)
        return (
          <Link key={url || "retrato"} to={linkPerfil(artista)} className={`dq-foto ${lugar}`}
            draggable={false} tabIndex={emFoco && lugar !== "fora" ? 0 : -1}
            aria-label={lugar === "centro" ? `Abrir o perfil de ${artista.nome}` : `Ver outra foto de ${artista.nome}`}
            onClick={(e) => { if (lugar !== "centro") { e.preventDefault(); setCentro(k) } }}>
            {carregar && (url
              ? <img src={thumb(url)} alt="" draggable={false} onError={() => setQuebradas((q) => [...q, url])} />
              : <Retrato artista={artista} />)}
          </Link>
        )
      })}
    </div>
  )
}

function Palco({ lista, totais, inicio }) {
  const trilho = useRef(null)
  const barra = useRef(null)
  const [foco, setFoco] = useState(() => Math.min(inicio, lista.length - 1))
  const focoRef = useRef(foco)

  const posicaoDe = useCallback((i) => {
    const el = trilho.current
    const alvo = el?.children[i]
    return alvo ? alvo.offsetLeft - (el.clientWidth - alvo.offsetWidth) / 2 : 0
  }, [])

  // Abre no artista em que a pessoa estava e mantém o centro ao girar o celular
  useLayoutEffect(() => {
    const centralizar = () => { trilho.current.scrollLeft = posicaoDe(focoRef.current) }
    centralizar()
    window.addEventListener("resize", centralizar)
    return () => window.removeEventListener("resize", centralizar)
  }, [posicaoDe])

  // A barra de rostos acompanha o artista em foco
  useEffect(() => {
    guardarEstado({ foco })
    const el = barra.current
    const rosto = el?.children[foco]
    if (rosto) {
      el.scrollTo({
        left: rosto.offsetLeft - (el.clientWidth - rosto.offsetWidth) / 2,
        behavior: semMovimento() ? "auto" : "smooth",
      })
    }
  }, [foco])

  function irPara(i) {
    if (i < 0 || i >= lista.length) return
    const direto = semMovimento() || Math.abs(i - focoRef.current) > 3
    trilho.current.scrollTo({ left: posicaoDe(i), behavior: direto ? "auto" : "smooth" })
  }

  function aoRolar() {
    const el = trilho.current
    const meio = el.scrollLeft + el.clientWidth / 2
    let perto = 0
    let menor = Infinity
    ;[...el.children].forEach((f, i) => {
      const d = Math.abs(f.offsetLeft + f.offsetWidth / 2 - meio)
      if (d < menor) { menor = d; perto = i }
    })
    if (perto !== focoRef.current) {
      focoRef.current = perto
      setFoco(perto)
    }
  }

  function aoTeclar(e) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return
    e.preventDefault()
    irPara(foco + (e.key === "ArrowRight" ? 1 : -1))
  }

  const a = lista[foco]

  return (
    <>
      <div className="dq-palco">
        <div ref={trilho} className="dq-trilho" tabIndex={0} role="group"
          aria-label="Artistas, use as setas para passar" onScroll={aoRolar} onKeyDown={aoTeclar}>
          {lista.map((artista, i) => (
            <Vez key={artista.id} artista={artista} emFoco={i === foco}
              carregar={Math.abs(i - foco) <= VIZINHOS} onEscolher={() => irPara(i)} />
          ))}
        </div>
        <button type="button" className="dq-seta" style={{ left: 16 }} aria-label="Artista anterior"
          disabled={foco === 0} onClick={() => irPara(foco - 1)}>‹</button>
        <button type="button" className="dq-seta" style={{ right: 16 }} aria-label="Próximo artista"
          disabled={foco === lista.length - 1} onClick={() => irPara(foco + 1)}>›</button>
      </div>

      <div className="dq-info dq-lim">
        <div aria-live="polite">
          <h2>{a.nome}</h2>
          {a.profissao && <p className="dq-faz">{a.profissao}</p>}
          <p className="dq-qtd">{totais?.[a.id] > 0 ? `${textoTotal(totais[a.id])} no MCDb` : ""}</p>
        </div>
        <Link className="dq-perfil" to={linkPerfil(a)}>Conhecer a trajetória</Link>
      </div>

      <div className="dq-rostos">
        <div ref={barra}>
          {lista.map((artista, i) => (
            <button type="button" key={artista.id} aria-current={i === foco} aria-label={artista.nome}
              onClick={() => irPara(i)}>
              <Retrato artista={artista} pequeno />
            </button>
          ))}
        </div>
      </div>
    </>
  )
}

// total: null enquanto conta (guarda o espaço da linha), 0 se não achou nenhum.
// Na lista, a foto de cena só é baixada quando o mouse passa por cima
function Cartao({ artista, total }) {
  const [passou, setPassou] = useState(false)
  return (
    <Link to={linkPerfil(artista)} onPointerEnter={(e) => { if (e.pointerType === "mouse") setPassou(true) }}>
      <div className="dq-quadro">
        <Retrato artista={artista} pequeno lazy />
        {passou && artista.cenas[0] && (
          <img className="cena" src={thumb(artista.cenas[0])} alt="" onError={(e) => { e.currentTarget.hidden = true }} />
        )}
      </div>
      <h3>{artista.nome}</h3>
      {total !== 0 && <p>{total ? textoTotal(total) : "\u00a0"}</p>}
    </Link>
  )
}

export default function Destaques() {
  const voltou = useNavigationType() === "POP"
  const [guardado] = useState(() => (voltou ? lerEstado() : {}))
  const [artistas, setArtistas] = useState(null)   // null = carregando
  const [ordem, setOrdem] = useState([])           // ids na ordem do palco
  const [itens, setItens] = useState(null)
  const [erro, setErro] = useState(false)

  useEffect(() => {
    document.title = "Destaques | MCDb"
    let ativo = true

    async function buscar() {
      try {
        const q = query(
          collection(db, "entidades"),
          where("publicado", "==", true),
          where("tipo", "==", "artista")
        )
        const snap = await getDocs(q)
        if (!ativo) return
        const lista = snap.docs.map((d) => {
          const dados = d.data()
          const fotos = Array.isArray(dados.fotosTrabalho) ? dados.fotosTrabalho : []
          return {
            id: d.id,
            nome: dados.nome || "",
            imagem: dados.imagem || "",
            tipoImagem: dados.tipoImagem,
            profissao: (dados.profissao || "").trim(),
            cenas: [...new Set(fotos.map((u) => (u || "").trim()).filter(Boolean))].slice(0, FOTOS_DE_CENA),
          }
        })
        lista.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))

        // Ordem sorteada a cada visita, para ninguém ficar sempre em primeiro.
        // Quem volta de um perfil encontra a mesma ordem de antes.
        const ids = lista.map((a) => a.id)
        const anterior = (guardado.ordem || []).filter((id) => ids.includes(id))
        const nova = anterior.length === ids.length ? anterior : embaralhar(ids)
        guardarEstado(nova === anterior ? { ordem: nova } : { ordem: nova, foco: 0, altura: 0 })
        setOrdem(nova)
        setArtistas(lista)
      } catch (e) {
        console.error("Erro ao carregar destaques:", e)
        if (ativo) { setErro(true); setArtistas([]) }
      }
    }
    buscar()

    // A contagem chega depois e não segura a página
    lerIndiceHome()
      .then((indice) => { if (ativo && indice) setItens(indice.itens) })
      .catch((e) => console.error("Erro ao contar os musicais:", e))

    return () => {
      ativo = false
      document.title = "MCDb — Musical Cast Database"
    }
  }, [guardado])

  const totais = useMemo(() => (artistas && itens ? contarMusicais(artistas, itens) : null), [artistas, itens])
  const noPalco = useMemo(
    () => ordem.map((id) => (artistas || []).find((a) => a.id === id)).filter(Boolean),
    [ordem, artistas]
  )

  // Volta para a altura em que a pessoa estava
  const altura = useRef(guardado.altura || 0)
  useEffect(() => {
    if (!altura.current || noPalco.length === 0) return
    const espera = setTimeout(() => {
      window.scrollTo(0, altura.current)
      altura.current = 0
    }, 0)
    return () => clearTimeout(espera)
  }, [noPalco])

  const temArtistas = noPalco.length > 0

  return (
    <main className="dq" onClickCapture={() => guardarEstado({ altura: window.scrollY })}
      style={{ maxWidth: "none", width: "100%", margin: 0, padding: 0, minHeight: "60vh" }}>
      <style>{ESTILOS}</style>

      <section className="dq-sala" aria-label="Artistas em destaque">
        <div className="dq-lim dq-topo">
          <h1>Artistas em destaque</h1>
          {temArtistas && <p>Toque na foto do centro para abrir o perfil.</p>}
        </div>
        {temArtistas ? (
          <Palco lista={noPalco} totais={totais} inicio={guardado.foco || 0} />
        ) : (
          <p className="dq-aviso">
            {artistas === null
              ? "Carregando os artistas..."
              : erro
                ? "Não foi possível carregar os artistas. Recarregue a página para tentar de novo."
                : "Nenhum artista em destaque ainda."}
          </p>
        )}
      </section>

      {temArtistas && (
        <section className="dq-todos dq-lim">
          <h2>Todos os artistas</h2>
          <div className="dq-grade">
            {artistas.map((a) => <Cartao key={a.id} artista={a} total={totais ? totais[a.id] : null} />)}
          </div>
        </section>
      )}
    </main>
  )
}
