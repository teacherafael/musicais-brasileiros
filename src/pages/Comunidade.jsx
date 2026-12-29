import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigationType } from "react-router-dom"
import { doc, getDoc } from "firebase/firestore"
import { onAuthStateChanged } from "firebase/auth"
import { db, auth } from "../firebase"

const MAXIMO = 5            // quantos musicais a pessoa pode escolher
const LIMITE_PAREDE = 60    // cartazes na parede; os outros aparecem pela busca
const PESSOAS_POR_VEZ = 12  // cartões mostrados antes do "Mostrar mais pessoas"
const CHAVE = "comunidade-estado"

const CORES_AVATAR = ["#b3261e", "#0f6b4f", "#7a3e9d", "#b04600", "#1c5fa8", "#8a1f57", "#46542b"]

// Deriva a miniatura -400.webp a partir da URL -800.webp do R2.
// URLs de outras origens passam sem alteração.
function miniatura(url) {
  return (url || "").replace("-800.webp", "-400.webp")
}

// Comparação sem acento e sem caixa, para a busca
function normalizar(texto) {
  return (texto || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
}

function plural(n, um, varios) {
  return `${n} ${n === 1 ? um : varios}`
}

// Embaralha uma cópia do array. A mesma semente dá sempre a mesma ordem,
// para a página continuar igual quando a pessoa abre um perfil e volta.
function embaralhar(lista, semente) {
  const copia = [...lista]
  let s = semente
  for (let i = copia.length - 1; i > 0; i--) {
    s = (s * 16807) % 2147483647
    const j = s % (i + 1)
    ;[copia[i], copia[j]] = [copia[j], copia[i]]
  }
  return copia
}

function novaSemente() {
  return Math.floor(Math.random() * 2147483000) + 1
}

function lerEstado() {
  try { return JSON.parse(sessionStorage.getItem(CHAVE)) } catch { return null }
}

function guardarEstado(dados) {
  try { sessionStorage.setItem(CHAVE, JSON.stringify({ ...lerEstado(), ...dados })) } catch { /* sem armazenamento, a página começa do início */ }
}

function semMovimento() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

const ESTILOS = `
.com, .com * { box-sizing: border-box; }
.com { font-family: var(--fonte-corpo); font-size: 17px; line-height: 1.45; color: #191919; }
.com h1, .com h2, .com h3 { font-family: var(--fonte-titulo); line-height: 1.1; margin: 0; font-weight: 600; }
.com p { margin: 0; }
.com p.com-lim { margin: 0 auto; }
.com button { font-family: var(--fonte-corpo); font-size: 17px; font-weight: 600; color: inherit; background: none; border: 0; padding: 0; margin: 0; min-height: 44px; cursor: pointer; }
.com :focus-visible { outline: 3px solid #1769d2; outline-offset: 2px; }
.com-lim { max-width: 1180px; margin: 0 auto; padding-left: 20px; padding-right: 20px; }

.com-parede { background: #F5C518; padding: 26px 0 24px; overflow: hidden; }
.com-cab { display: flex; flex-wrap: wrap; gap: 14px 32px; align-items: flex-end; justify-content: space-between; }
.com .com-cab h1 { font-size: clamp(36px, 5.4vw, 58px); font-weight: 700; color: #191919; }
.com .com-cab p { font-size: 19px; margin-top: 6px; max-width: 44ch; }
.com-busca { width: 290px; max-width: 100%; height: 48px; border: 2px solid #191919; border-radius: 8px; background: #fff; padding: 0 14px; font-family: var(--fonte-corpo); font-size: 17px; color: #191919; }
.com-muro { display: grid; grid-auto-flow: column; grid-template-rows: repeat(2, auto); gap: 14px; justify-content: start; overflow-x: auto; scrollbar-width: none; padding: 22px max(20px, calc(50vw - 570px)) 12px; cursor: grab; }
.com-muro::-webkit-scrollbar { display: none; }
.com .com-cartaz { position: relative; width: 132px; border-radius: 8px; transition: transform .25s; }
.com-foto { display: flex; align-items: center; justify-content: center; width: 100%; aspect-ratio: 3 / 4; overflow: hidden; background: #191919; color: #fff; font-family: var(--fonte-titulo); font-size: 15px; font-weight: 500; line-height: 1.2; text-align: center; }
.com-foto img { display: block; width: 100%; height: 100%; object-fit: cover; user-select: none; -webkit-user-drag: none; }
.com-foto span { padding: 6px; }
.com-cartaz .com-foto { border-radius: 8px; box-shadow: 0 5px 12px rgba(0,0,0,.27); }
.com-cartaz.vazio .com-foto { background: rgba(0,0,0,.1); box-shadow: none; }
.com .com-cartaz[aria-pressed="true"] { transform: scale(.93); }
.com-cartaz[aria-pressed="true"] .com-foto { outline: 5px solid #191919; outline-offset: -1px; }
.com-cartaz[aria-pressed="true"]::after { content: "✓"; position: absolute; top: -8px; right: -8px; width: 36px; height: 36px; border-radius: 50%; background: #191919; color: #F5C518; font-size: 21px; font-weight: 700; line-height: 36px; text-align: center; }
@media (hover: hover) { .com .com-cartaz[aria-pressed="false"]:hover { transform: translateY(-4px); } }
.com .com-aviso-busca { padding-top: 14px; padding-bottom: 14px; font-size: 18px; }

.com-mesa { position: sticky; top: var(--cabecalho, 0px); bottom: 0; z-index: 5; background: #191919; color: #fff; }
.com-mesa .com-lim { display: flex; align-items: center; gap: 18px; padding-top: 9px; padding-bottom: 9px; }
.com-vagas { display: flex; gap: 8px; }
.com .com-vaga { flex: none; width: 43px; height: 57px; min-height: 0; border-radius: 5px; border: 2px dashed rgba(255,255,255,.45); overflow: hidden; }
.com .com-vaga.cheia { border: 0; }
.com-vaga .com-foto { height: 100%; aspect-ratio: auto; font-size: 13px; animation: com-cai .3s; }
@keyframes com-cai { from { transform: translateY(-24px) scale(1.3); opacity: 0; } }
.com .com-conta { flex: 1; font-size: 19px; line-height: 1.25; }
.com .com-limpar { text-decoration: underline; }
.com .com-acao { padding: 0 18px; border-radius: 7px; background: #F5C518; color: #191919; white-space: nowrap; }

.com-destaque { background: #0b2d59; color: #fff; overflow: hidden; scroll-margin-top: calc(var(--cabecalho, 0px) + 74px); }
.com-destaque .com-lim { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); gap: 40px; align-items: center; padding-top: 44px; padding-bottom: 44px; min-height: 400px; }
.com-avatar { flex: none; display: flex; align-items: center; justify-content: center; width: 52px; height: 52px; border-radius: 50%; overflow: hidden; color: #fff; font-family: var(--fonte-titulo); font-size: 22px; font-weight: 600; }
.com-avatar img { display: block; width: 100%; height: 100%; object-fit: cover; }
.com-quem .com-avatar { width: 84px; height: 84px; font-size: 36px; border: 4px solid #fff; margin-bottom: 14px; }
.com .com-quem .com-rotulo { font-size: 21px; font-weight: 600; line-height: 1.25; color: #F5C518; }
.com .com-quem h2 { font-size: clamp(32px, 4.2vw, 50px); color: #fff; overflow-wrap: anywhere; margin-top: 4px; }
.com .com-quem .com-bio { font-size: 19px; margin-top: 8px; overflow-wrap: anywhere; }
.com-botoes { display: flex; flex-wrap: wrap; gap: 10px 14px; margin-top: 22px; }
.com .com-botoes a, .com .com-botoes button { display: inline-flex; align-items: center; justify-content: center; min-height: 48px; padding: 0 20px; border-radius: 7px; border: 2px solid #fff; color: #fff; font-size: 17px; font-weight: 600; text-decoration: none; }
.com .com-botoes a { background: #F5C518; border-color: #F5C518; color: #191919; }
.com-leque { display: flex; justify-content: center; padding: 26px 0 30px; }
.com-leque .com-foto { flex: none; width: 25%; border-radius: 8px; box-shadow: 0 10px 24px rgba(0,0,0,.45); margin-left: -5.5%; transform: translateY(var(--desce)) rotate(var(--giro)); animation: com-abre .5s backwards; animation-delay: var(--atraso); transition: opacity .3s; }
.com-leque .com-foto:first-child { margin-left: 0; }
@keyframes com-abre { from { transform: translateY(60px) rotate(0); opacity: 0; } }
.com-leque.comum .com-foto:not(.igual) { opacity: .45; }
.com-leque .com-foto.igual { outline: 4px solid #F5C518; z-index: 1; }

.com-gente { padding-top: 36px; padding-bottom: 56px; }
.com .com-gente > h2 { font-size: 34px; color: #0b2d59; }
.com .com-gente > p { font-size: 18px; margin: 6px 0 22px; }
.com-grade { position: relative; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr)); gap: 18px; }
.com-pessoa { display: block; background: #fff; border-radius: 12px; padding: 16px; box-shadow: 0 1px 4px rgba(0,0,0,.13); color: #191919; text-decoration: none; transition: box-shadow .2s; }
.com-pessoa:hover { box-shadow: 0 6px 18px rgba(0,0,0,.2); }
.com-linha { display: flex; gap: 12px; align-items: center; min-height: 58px; }
.com-nome { flex: 1; min-width: 0; }
.com .com-nome h3 { display: flex; align-items: center; gap: 6px; font-size: 21px; font-weight: 500; }
.com-nome h3 > span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding-bottom: 2px; }
.com .com-nome p { font-size: 16px; line-height: 1.3; color: #555; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.com-selo { flex: none; background: #F5C518; border-radius: 20px; padding: 4px 12px; font-size: 16px; font-weight: 700; white-space: nowrap; }
.com-cinco { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 7px; margin-top: 14px; }
.com-cinco .com-foto { border-radius: 5px; font-size: 13px; transition: opacity .3s; }
.com-cinco.comum .com-foto:not(.igual) { opacity: .35; }
.com-cinco .com-foto.igual { outline: 3px solid #191919; outline-offset: -1px; }
.com .com-mais { display: block; margin: 28px auto 0; padding: 0 26px; border: 2px solid #0b2d59; color: #0b2d59; border-radius: 7px; }
.com-convite { display: flex; flex-wrap: wrap; gap: 14px 28px; align-items: center; justify-content: space-between; background: #F5C518; border-radius: 12px; padding: 22px 24px; margin-bottom: 28px; }
.com .com-convite h3 { font-size: 26px; }
.com .com-convite a, .com .com-convite button { display: inline-flex; align-items: center; min-height: 48px; padding: 0 22px; background: #191919; color: #fff; border-radius: 7px; font-weight: 600; text-decoration: none; }
.com-dica { position: fixed; left: 50%; bottom: 110px; transform: translateX(-50%); z-index: 9; width: max-content; max-width: 90vw; background: #fff; border-radius: 8px; padding: 12px 20px; box-shadow: 0 6px 24px rgba(0,0,0,.4); }

@media (max-width: 760px) {
  .com-destaque .com-lim { grid-template-columns: minmax(0, 1fr); gap: 6px; min-height: 0; padding-top: 26px; padding-bottom: 26px; }
  .com-leque { order: -1; padding: 14px 0 26px; }
  .com-quem { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0 14px; align-items: center; }
  .com-quem .com-avatar { width: 68px; height: 68px; font-size: 29px; margin: 0; }
  .com-quem .com-bio, .com-botoes { grid-column: 1 / -1; }
  .com .com-botoes a, .com .com-botoes button { flex: 1 1 auto; padding: 0 12px; }
}
@media (max-width: 620px) {
  .com-parede { padding-top: 20px; }
  .com-busca { width: 100%; }
  .com-muro { grid-template-rows: repeat(3, auto); gap: 10px; }
  .com .com-cartaz { width: 96px; }
  .com-mesa .com-lim { flex-wrap: wrap; gap: 6px 10px; padding-left: 14px; padding-right: 14px; }
  .com-vagas { flex: 1; gap: 5px; }
  .com-destaque { scroll-margin-top: calc(var(--cabecalho, 0px) + 96px); }
  .com .com-vaga { width: 34px; height: 45px; }
  .com .com-acao { padding: 0 14px; }
  .com .com-conta { order: 3; flex: 1 0 65%; font-size: 17px; }
  .com .com-limpar { order: 4; min-height: 32px; }
}
@media (prefers-reduced-motion: reduce) {
  .com *, .com *::before, .com *::after { animation: none !important; transition: none !important; }
}
`

// Mesmo selo usado na página de Perfil, em escala menor
function SeloVerificado({ tamanho = 17 }) {
  return (
    <span title="Usuário verificado" style={{ display: "inline-flex", flexShrink: 0 }}>
      <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="12" fill="#1D9BF0" />
        <path d="M7 13l3 3 7-7" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  )
}

// Capa de musical. Se não carregar, mostra o título no lugar.
function Capa({ url, titulo, classe = "", style, adiar = true }) {
  const [falhou, setFalhou] = useState(false)
  return (
    <div className={`com-foto ${classe}`} style={style} title={titulo}>
      {url && !falhou
        ? <img src={miniatura(url)} alt={titulo} loading={adiar ? "lazy" : undefined} draggable={false} onError={() => setFalhou(true)} />
        : <span>{titulo}</span>}
    </div>
  )
}

// Foto da pessoa. Sem foto, mostra a inicial do nome.
function Avatar({ p }) {
  const [falhou, setFalhou] = useState(false)
  const nome = p.nome || "?"
  const cor = CORES_AVATAR[(nome.length + nome.charCodeAt(0)) % CORES_AVATAR.length]
  return (
    <div className="com-avatar" style={{ background: cor }}>
      {p.foto && !falhou
        ? <img src={p.foto} alt="" referrerPolicy="no-referrer" onError={() => setFalhou(true)} />
        : nome.charAt(0).toUpperCase()}
    </div>
  )
}

function Destaque({ item, posicao, temEscolha, escolhidos, titulos, onOutra }) {
  const { p, emComum } = item
  const rotulo = !temEscolha || emComum === 0
    ? "Conheça"
    : posicao === 0 ? "Quem mais combina com você" : "Também combina com você"

  return (
    <div className="com-lim">
      <div className="com-quem">
        <Avatar key={p.uid} p={p} />
        <div>
          <p className="com-rotulo">{rotulo}</p>
          <h2>{p.nome} {p.verificado && <SeloVerificado tamanho={26} />}</h2>
        </div>
        {(emComum > 0 || p.bio) && (
          <p className="com-bio">
            {emComum > 0 && <>Vocês têm <b>{plural(emComum, "musical", "musicais")} em comum</b>. </>}
            {p.bio}
          </p>
        )}
        <div className="com-botoes">
          <Link to={`/perfil/${p.uid}`}>Ver perfil</Link>
          <button type="button" onClick={onOutra}>Conhecer outra pessoa</button>
        </div>
      </div>
      <div key={p.uid} className={`com-leque${emComum > 0 ? " comum" : ""}`}>
        {p.capas.slice(0, 5).map((capa, i) => (
          <Capa key={i} url={capa} titulo={titulos[p.ids[i]] || ""} adiar={false}
            classe={escolhidos.includes(p.ids[i]) ? "igual" : ""}
            style={{ "--giro": `${(i - 2) * 7}deg`, "--desce": `${(i - 2) ** 2 * 5}px`, "--atraso": `${i * 0.06}s` }} />
        ))}
      </div>
    </div>
  )
}

function CartaoPessoa({ item, escolhidos, titulos }) {
  const { p, emComum } = item
  return (
    <Link to={`/perfil/${p.uid}`} className="com-pessoa" data-uid={p.uid}>
      <div className="com-linha">
        <Avatar p={p} />
        <div className="com-nome">
          <h3><span>{p.nome}</span>{p.verificado && <SeloVerificado />}</h3>
          {p.bio && <p>{p.bio}</p>}
        </div>
        {emComum > 0 && <span className="com-selo">{emComum} em comum</span>}
      </div>
      <div className={`com-cinco${emComum > 0 ? " comum" : ""}`}>
        {p.capas.slice(0, 5).map((capa, i) => (
          <Capa key={i} url={capa} titulo={titulos[p.ids[i]] || ""} classe={escolhidos.includes(p.ids[i]) ? "igual" : ""} />
        ))}
      </div>
    </Link>
  )
}

// Quando a ordem muda, cada cartão desliza do lugar antigo para o novo
function Grade({ itens, escolhidos, titulos }) {
  const gradeRef = useRef(null)
  const lugares = useRef(null)

  useLayoutEffect(() => {
    const antes = lugares.current
    const agora = new Map()
    for (const el of gradeRef.current.children) {
      const lugar = { x: el.offsetLeft, y: el.offsetTop }
      agora.set(el.dataset.uid, lugar)
      if (!antes || semMovimento() || !el.animate) continue
      const velho = antes.get(el.dataset.uid)
      if (!velho) {
        el.animate([{ opacity: 0, transform: "scale(.92)" }, { opacity: 1, transform: "none" }], { duration: 380 })
      } else if (velho.x !== lugar.x || velho.y !== lugar.y) {
        el.animate(
          [{ transform: `translate(${velho.x - lugar.x}px, ${velho.y - lugar.y}px)` }, { transform: "none" }],
          { duration: 480, easing: "cubic-bezier(.2,.8,.2,1)" }
        )
      }
    }
    lugares.current = agora
  }, [itens])

  return (
    <div ref={gradeRef} className="com-grade">
      {itens.map(item => (
        <CartaoPessoa key={item.p.uid} item={item} escolhidos={escolhidos} titulos={titulos} />
      ))}
    </div>
  )
}

function Comunidade() {
  // "POP" é o botão voltar (ou recarregar): a página retoma de onde estava
  const voltou = useNavigationType() === "POP"
  const [salvo] = useState(() => (voltou ? lerEstado() : null))

  const [perfis, setPerfis] = useState([])
  const [titulos, setTitulos] = useState({})
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(false)
  const [usuario, setUsuario] = useState(null)
  const [meusIds, setMeusIds] = useState(null) // null = ainda não sei
  // null = a pessoa ainda não mexeu: vale o Top 5 dela, se tiver
  const [escolha, setEscolha] = useState(() => (Array.isArray(salvo?.escolha) ? salvo.escolha : null))
  const [semente] = useState(() => salvo?.semente || novaSemente())
  const [quantos, setQuantos] = useState(() => salvo?.quantos || PESSOAS_POR_VEZ)
  const [posicao, setPosicao] = useState(0)
  const [busca, setBusca] = useState("")
  const [dica, setDica] = useState("")

  const paginaRef = useRef(null)
  const muroRef = useRef(null)
  const destaqueRef = useRef(null)
  const arrasto = useRef(null)
  const ignorarClique = useRef(false)

  useEffect(() => {
    const desinscrever = onAuthStateChanged(auth, u => setUsuario(u))
    return () => desinscrever()
  }, [])

  // Uma leitura: o índice com todos os perfis
  useEffect(() => {
    async function buscar() {
      try {
        const snap = await getDoc(doc(db, "indices", "comunidade"))
        if (snap.exists()) {
          const dados = snap.data()
          if (Array.isArray(dados.perfis)) {
            setPerfis(dados.perfis.map(p => ({
              ...p,
              ids: Array.isArray(p.ids) ? p.ids : [],
              capas: Array.isArray(p.capas) ? p.capas : [],
            })))
          }
          if (dados.musicais && typeof dados.musicais === "object") setTitulos(dados.musicais)
        }
      } catch (e) {
        console.error("Erro ao carregar a Comunidade:", e)
        setErro(true)
      }
      setCarregando(false)
    }
    buscar()
  }, [])

  // Uma leitura extra, só para quem está logado: o meu próprio Top 5
  useEffect(() => {
    if (!usuario) {
      setMeusIds(null)
      return
    }
    let ativo = true
    getDoc(doc(db, "usuarios", usuario.uid))
      .then(snap => {
        const ids = snap.exists() ? snap.data().top5Ids : null
        if (ativo) setMeusIds(Array.isArray(ids) ? ids : [])
      })
      .catch(() => { /* sem o Top 5, a parede começa vazia */ })
    return () => { ativo = false }
  }, [usuario])

  // De cada musical: a capa e quantas pessoas têm ele no Top 5
  const { capas, contagem } = useMemo(() => {
    const capas = {}
    const contagem = {}
    perfis.forEach(p => p.ids.forEach((id, i) => {
      if (!titulos[id]) return
      contagem[id] = (contagem[id] || 0) + 1
      if (!capas[id] && p.capas[i]) capas[id] = p.capas[i]
    }))
    return { capas, contagem }
  }, [perfis, titulos])

  const escolhidos = useMemo(
    () => (escolha || meusIds || []).filter(id => titulos[id]).slice(0, MAXIMO),
    [escolha, meusIds, titulos]
  )

  // Parede embaralhada. Musicais que só uma pessoa escolheu ficam por último.
  const parede = useMemo(() => {
    const ids = embaralhar(Object.keys(contagem).sort(), semente)
    return [...ids.filter(id => contagem[id] > 1), ...ids.filter(id => contagem[id] === 1)].slice(0, LIMITE_PAREDE)
  }, [contagem, semente])

  const termo = normalizar(busca.trim())
  const visiveis = useMemo(() => {
    if (!termo) return parede
    return Object.keys(contagem)
      .filter(id => normalizar(titulos[id]).includes(termo))
      .sort((a, b) => titulos[a].localeCompare(titulos[b], "pt-BR"))
      .slice(0, LIMITE_PAREDE)
  }, [termo, parede, contagem, titulos])

  // Mais musicais em comum primeiro. No empate, sobe quem divide um título
  // mais raro; se ainda empatar, vale a ordem embaralhada.
  const meuUid = usuario?.uid
  const ordem = useMemo(() => (
    embaralhar(perfis.filter(p => p.uid !== meuUid), semente)
      .map(p => {
        const iguais = p.ids.filter(id => escolhidos.includes(id))
        return { p, emComum: iguais.length, raridade: iguais.reduce((soma, id) => soma + 1 / (contagem[id] || 1), 0) }
      })
      .sort((a, b) => b.emComum - a.emComum || b.raridade - a.raridade)
  ), [perfis, meuUid, semente, escolhidos, contagem])

  const mostrados = useMemo(() => ordem.slice(0, quantos), [ordem, quantos])
  const combinam = ordem.filter(o => o.emComum > 0).length
  const temEscolha = escolhidos.length > 0
  const emDestaque = ordem[Math.min(posicao, ordem.length - 1)]

  useEffect(() => {
    guardarEstado({ escolha, semente, quantos })
  }, [escolha, semente, quantos])

  // A barra preta gruda logo abaixo do cabeçalho do site, se ele for fixo
  useLayoutEffect(() => {
    function medir() {
      const cab = document.querySelector("header")
      const fixo = cab && ["sticky", "fixed"].includes(getComputedStyle(cab).position)
      paginaRef.current?.style.setProperty("--cabecalho", `${fixo ? cab.offsetHeight : 0}px`)
    }
    medir()
    window.addEventListener("resize", medir)
    return () => window.removeEventListener("resize", medir)
  }, [])

  // Começa no topo; ao voltar de um perfil, retoma a altura em que estava
  useLayoutEffect(() => {
    if (carregando) {
      if (!salvo) window.scrollTo(0, 0)
      return
    }
    if (salvo?.muro && muroRef.current) muroRef.current.scrollLeft = salvo.muro
    if (salvo?.altura) window.scrollTo({ top: salvo.altura, behavior: "instant" })
  }, [carregando, salvo])

  function guardarAltura(e) {
    if (e.target.closest("a")) guardarEstado({ altura: window.scrollY, muro: muroRef.current?.scrollLeft || 0 })
  }

  useEffect(() => {
    if (!dica) return
    const t = setTimeout(() => setDica(""), 2400)
    return () => clearTimeout(t)
  }, [dica])

  // Arrastar a parede com o mouse (no celular, o deslize é o do próprio navegador)
  useEffect(() => {
    function mover(e) {
      const a = arrasto.current
      if (!a) return
      const dx = e.clientX - a.x
      if (Math.abs(dx) > 5) a.moveu = true
      if (a.moveu && muroRef.current) muroRef.current.scrollLeft = a.rolagem - dx
    }
    function soltar() {
      const a = arrasto.current
      arrasto.current = null
      if (!a || !a.moveu) return
      // O navegador dispara um clique ao soltar: ele não pode marcar o cartaz
      ignorarClique.current = true
      setTimeout(() => { ignorarClique.current = false }, 0)
    }
    window.addEventListener("pointermove", mover)
    window.addEventListener("pointerup", soltar)
    window.addEventListener("pointercancel", soltar)
    return () => {
      window.removeEventListener("pointermove", mover)
      window.removeEventListener("pointerup", soltar)
      window.removeEventListener("pointercancel", soltar)
    }
  }, [])

  function alternar(id) {
    if (ignorarClique.current) return
    const marcado = escolhidos.includes(id)
    if (!marcado && escolhidos.length >= MAXIMO) {
      setDica("Você já escolheu cinco. Tire um para trocar.")
      return
    }
    setEscolha(marcado ? escolhidos.filter(x => x !== id) : [...escolhidos, id])
    setPosicao(0)
  }

  function outraPessoa() {
    const total = combinam > 0 ? combinam : ordem.length
    setPosicao((posicao + 1) % total)
  }

  function buscar(texto) {
    setBusca(texto)
    if (muroRef.current) muroRef.current.scrollLeft = 0
  }

  const pronto = !carregando && perfis.length > 0
  // Só convida quem ainda não tem um Top 5 completo
  const convidar = escolhidos.length === MAXIMO && (!usuario || (meusIds !== null && meusIds.length < MAXIMO))

  return (
    <main ref={paginaRef} className="com" onClickCapture={guardarAltura}
      style={{ maxWidth: "none", width: "100%", margin: 0, padding: 0, minHeight: "60vh" }}>
      <style>{ESTILOS}</style>

      <section className="com-parede">
        <div className="com-lim com-cab">
          <div>
            <h1>Quem tem o seu gosto?</h1>
            <p>Toque em até cinco musicais que você ama e veja quem escolheu os mesmos.</p>
          </div>
          <input className="com-busca" type="search" placeholder="Procurar um musical" aria-label="Procurar um musical"
            value={busca} onChange={e => buscar(e.target.value)} />
        </div>

        {(carregando || visiveis.length > 0) && (
          <div ref={muroRef} className="com-muro" role="group" aria-label="Cartazes de musicais"
            onPointerDown={e => {
              if (e.pointerType === "mouse" && e.button === 0) {
                arrasto.current = { x: e.clientX, rolagem: muroRef.current.scrollLeft, moveu: false }
              }
            }}>
            {carregando
              ? Array.from({ length: 24 }, (_, i) => <div key={i} className="com-cartaz vazio"><div className="com-foto" /></div>)
              : visiveis.map(id => (
                <button type="button" key={id} className="com-cartaz" aria-pressed={escolhidos.includes(id)} onClick={() => alternar(id)}>
                  <Capa url={capas[id]} titulo={titulos[id]} />
                </button>
              ))}
          </div>
        )}
        {pronto && termo && visiveis.length === 0 && (
          <p className="com-lim com-aviso-busca">Ninguém tem esse musical no Top 5 ainda.</p>
        )}
        {pronto && !termo && Object.keys(contagem).length > LIMITE_PAREDE && (
          <p className="com-lim">Não achou o seu? Procure pelo nome.</p>
        )}
      </section>

      {!carregando && !pronto && (
        <p className="com-lim" style={{ paddingTop: "32px", paddingBottom: "56px", fontSize: "18px" }}>
          {erro
            ? "Não foi possível carregar a Comunidade. Recarregue a página para tentar de novo."
            : "Nenhum perfil por aqui ainda. Monte seu Top 5 para aparecer nesta página."}
        </p>
      )}

      {pronto && emDestaque && (
        <>
          <div className="com-mesa">
            <div className="com-lim">
              <div className="com-vagas">
                {Array.from({ length: MAXIMO }, (_, i) => escolhidos[i]).map((id, i) => id ? (
                  <button type="button" key={id} className="com-vaga cheia" aria-label={`Tirar ${titulos[id]}`} onClick={() => alternar(id)}>
                    <Capa url={capas[id]} titulo={titulos[id]} adiar={false} />
                  </button>
                ) : <span key={`vaga-${i}`} className="com-vaga" />)}
              </div>
              <p className="com-conta" aria-live="polite">
                {temEscolha
                  ? <><b>{plural(combinam, "pessoa combina", "pessoas combinam")}</b> com você</>
                  : "Escolha o primeiro musical"}
              </p>
              {temEscolha && (
                <button type="button" className="com-limpar" onClick={() => { setEscolha([]); setPosicao(0) }}>Limpar</button>
              )}
              <button type="button" className="com-acao"
                onClick={() => destaqueRef.current.scrollIntoView({ behavior: semMovimento() ? "instant" : "smooth" })}>
                Ver pessoas
              </button>
            </div>
          </div>

          <section ref={destaqueRef} className="com-destaque">
            <Destaque item={emDestaque} posicao={posicao} temEscolha={temEscolha}
              escolhidos={escolhidos} titulos={titulos} onOutra={outraPessoa} />
          </section>

          <section className="com-lim com-gente">
            {convidar && (
              <div className="com-convite">
                <div>
                  <h3>Esses cinco dão um belo Top 5</h3>
                  <p>{usuario
                    ? "Monte o seu Top 5 no perfil para aparecer na Comunidade."
                    : "Entre com Google e monte o seu Top 5 no perfil para aparecer na Comunidade."}</p>
                </div>
                {usuario
                  ? <Link to={`/perfil/${usuario.uid}#top5`}>Montar meu Top 5</Link>
                  // O login mora no Header.jsx, que escuta este aviso
                  : <button type="button" onClick={() => window.dispatchEvent(new Event("mcdb:entrar"))}>Entrar com Google</button>}
              </div>
            )}

            <h2>{temEscolha ? `${plural(combinam, "pessoa combina", "pessoas combinam")} com você` : "Todo mundo"}</h2>
            <p>{temEscolha
              ? "Quem tem mais musicais em comum aparece primeiro. Os cartazes acesos são os que vocês dividem."
              : "Cada pessoa, pelos cinco musicais que escolheu como favoritos."}</p>
            <Grade itens={mostrados} escolhidos={escolhidos} titulos={titulos} />
            {ordem.length > quantos && (
              <button type="button" className="com-mais" onClick={() => setQuantos(quantos + PESSOAS_POR_VEZ)}>Mostrar mais pessoas</button>
            )}
          </section>
        </>
      )}

      {dica && <div className="com-dica" role="status">{dica}</div>}
    </main>
  )
}

export default Comunidade
