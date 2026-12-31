import { useState, useEffect, useRef } from "react"
import { Link } from "react-router-dom"
import { onAuthStateChanged } from "firebase/auth"
import QRCode from "qrcode"
import { auth } from "../firebase"

// Números da página: atualize aqui de tempos em tempos
const NUMEROS = [
  ["640", "musicais, e a conta continua subindo"],
  ["11 mil", "pessoas creditadas, da direção à orquestra"],
  ["84", "cidades com teatros no catálogo"],
]

const CHAVE_PIX = "musicalcastbr@gmail.com"
const PIX_PAYLOAD = "00020126450014BR.GOV.BCB.PIX0123musicalcastbr@gmail.com5204000053039865802BR5920Rafael Luiz Nogueira6009SAO PAULO621405108kiqRR0vuY6304D3D0"

// Cartazes usados na página. Para trocar um, copie o endereço da capa no
// cadastro do musical e use a versão que termina em -400.webp.
const CAPAS = "https://img.musicalcast.com.br/capas/"
const CARTAZES = {
  escandalos: ["Escândalos 1950", "escandalos50-mrfq90kgldqcu"],
  lady: ["Minha Querida Lady", "minhaqueridalady-poster-mre9zvhn31c69"],
  roda: ["Roda Viva", "rodaviva-ms19w9zx5is2q"],
  hair: ["Hair", "hair-ia-01-mt9gu19s4a5do"],
  pippin: ["Pippin", "pippin74-kbxdzm-mre6gbnfaxz27"],
  bela: ["A Bela e a Fera", "belaeafera2002-mre96qkzwn185"],
  avenida: ["Avenida Q", "avenidaqq-mrxlawmv9ffxt"],
  despertar: ["O Despertar da Primavera", "despertar-a3pibt-mre6f3supqaoz"],
  wicked: ["Wicked", "copy-of-8ef8c4afd1ae6551ace2d5c87c93fcf2-mre6iagkwsaqc"],
  elza: ["Elza", "elza-upxcsl-mre6casjs1g7x"],
  cor: ["A Cor Púrpura", "corpurpura-xqkxvm-mre696ggttuq0"],
  mamma: ["Mamma Mia!", "mammamia2023-s2zocq-mre6du8idesda"],
  hairspray: ["Hairspray", "hairspray-opvrtj-mre6d4wdtj0z6"],
  tina: ["Tina", "tinaomusical-mriijyc21i6vd"],
  vindos: ["Vindos de Longe", "vindosdelonge-smq7ed-mre6i1ji0m6l4"],
}

const MURAL = [
  ["escandalos", "wicked", "roda", "elza", "mamma"],
  ["lady", "tina", "hair", "avenida", "vindos"],
  ["pippin", "cor", "despertar", "hairspray", "bela"],
]

// O último da lista fica no centro
const ARTISTAS = [
  ["Cássia Raquel", "https://img.musicalcast.com.br/entidades/cassiraqu-ms7ufpa5em6zb-400.webp"],
  ["Analu Pimenta", "https://img.musicalcast.com.br/entidades/perfil-analu-mx21jpc29h0l2-400.webp"],
  ["André Luiz Odin", "https://img.musicalcast.com.br/entidades/0019-jpg-mrztywzus3nw7-400.webp"],
]

// Ingressos de exemplo
const INGRESSOS = [
  { teatro: "Teatro Riachuelo", titulo: "Mamma Mia!", data: "20/05/23", hora: "20h00", assento: "Balcão B7", vez: "1ª" },
  { teatro: "Teatro Ruth Escobar", titulo: "Vindos de Longe", data: "18/07/26", hora: "17h00", assento: "Plateia H2", vez: "2ª" },
]

const css = `
main.sb{max-width:none;margin:0;padding:0;background:#f7f3ee;color:#1a1a1a;font-family:var(--fonte-corpo);font-size:18px;line-height:1.6;overflow-x:clip}
main.sb ~ footer{margin-top:0 !important}
.sb *{box-sizing:border-box;min-width:0}
.sb h1,.sb h2,.sb h3{font-family:var(--fonte-titulo);font-weight:600;line-height:1.12;margin:0;text-wrap:balance;letter-spacing:normal;text-transform:none}
.sb p{margin:0}
.sb img{display:block;max-width:100%}
.sb-w{width:min(1120px,100% - 40px);margin-inline:auto}
.sb-bt{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:0 28px;border:0;border-radius:8px;background:#F5C518;color:#1a1a1a;font-family:var(--fonte-corpo);font-size:18px;font-weight:700;text-decoration:none;cursor:pointer}
.sb-bt.escuro{background:#1a1a1a;color:#fff}
.sb a:focus-visible,.sb button:focus-visible{outline:3px solid #fff;outline-offset:3px;box-shadow:0 0 0 7px #1a1a1a}

.sb-abre{background:radial-gradient(ellipse at 72% 42%,#1c5596,#0a2c59 58%,#07203f);color:#fff;overflow:hidden}
.sb-abre .sb-w{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:56px;height:clamp(560px,calc(100svh - 70px),760px)}
.sb-abre-tx{align-self:center}
.sb-abre h1{font-size:clamp(40px,5.2vw,66px);color:#fff}
.sb-abre-tx p{font-size:20px;margin-top:22px;max-width:30em}
.sb-mural{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;overflow:hidden}
.sb-mural div{animation:sb-desce 80s linear infinite}
.sb-mural div:nth-child(2){animation-direction:reverse}
.sb-mural:hover div{animation-play-state:paused}
@keyframes sb-desce{from{transform:translateY(-50%)}to{transform:none}}
.sb-mural img{width:100%;aspect-ratio:3/4;object-fit:cover;border-radius:8px;margin-bottom:16px;background:#0d3a73;box-shadow:0 8px 20px #0006}

.sb-porque{padding:88px 0 96px}
.sb-porque h2,.sb-hist h2{font-size:clamp(34px,4.4vw,54px);color:var(--cor-titulo)}
.sb-porque h2{max-width:18em}
.sb-duas{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px 56px;margin-top:26px;font-size:20px}
.sb-num{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:32px;margin-top:60px}
.sb-num b{display:block;font-family:var(--fonte-titulo);font-weight:700;font-size:clamp(54px,8vw,104px);line-height:1;color:var(--cor-titulo)}
.sb-num span{font-size:20px}

.sb-hist{padding:8px 0 96px}
.sb-anos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:56px;margin-top:44px}
.sb-anos>div>b{display:block;font-family:var(--fonte-titulo);font-weight:700;font-size:clamp(84px,12vw,150px);line-height:1;color:var(--cor-titulo)}
.sb-anos p{font-size:20px;margin-top:14px}
.sb-cred{margin-top:56px;padding-top:32px;border-top:2px solid #d9d0c2;font-size:20px;max-width:44em}
.sb-cred p+p{margin-top:14px}
.sb-cred a{color:var(--cor-titulo);font-weight:700;text-decoration:underline}

.sb-p{position:sticky;top:var(--sb-topo,0px);min-height:calc(100svh - var(--sb-topo,0px));display:grid;align-items:center;padding:64px 0;overflow:hidden;color:#fff;box-shadow:0 -14px 40px #0005}
.sb-p .sb-w{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:64px;align-items:center}
.sb-p h2{font-size:clamp(38px,4.8vw,62px);color:inherit}
.sb-p-tx p{font-size:20px;margin-top:18px;max-width:30em}
.sb-p-tx .sb-bt{margin-top:28px}
.sb-cena{position:relative;height:470px;margin:0}
.sb-cena img{border-radius:8px;box-shadow:0 14px 34px #0007;object-fit:cover}
.sb-leque img{position:absolute;aspect-ratio:3/4;width:46%;left:27%;top:6%;transition:transform .8s cubic-bezier(.2,.8,.3,1)}
.sb-on .sb-leque img:nth-of-type(1){transform:translateX(-62%) rotate(-7deg) scale(.88)}
.sb-on .sb-leque img:nth-of-type(2){transform:translateX(62%) rotate(7deg) scale(.88)}
.sb-leque img:nth-of-type(3){z-index:2}
.sb-ficha{background:#F5C518;color:#1a1a1a}
.sb-museu{background:radial-gradient(ellipse at 70% 45%,#666,#2b2b2b 62%)}
.sb-ano{position:absolute;inset:-34px 0 auto;text-align:center;font-family:var(--fonte-titulo);font-weight:700;font-size:clamp(150px,19vw,250px);line-height:1;color:#8d8d8d}
.sb-museu .sb-leque img{top:22%;width:40%;left:30%}
.sb-teatro{background:radial-gradient(ellipse at 70% 45%,#2a7280,#10505c 50%,#0b3843)}
.sb-vista{height:auto}
.sb-vista img{width:100%;aspect-ratio:4/2.75}
.sb-vista figcaption{margin-top:14px;font-size:18px}
.sb-vista b{display:block;font-family:var(--fonte-titulo);font-weight:600;font-size:26px;line-height:1.3}
.sb-plateia{background:radial-gradient(ellipse at 70% 45%,#83438f,#54265d 55%,#3a1741)}
.sb-ing{position:absolute;width:88%;left:6%;top:14px;height:200px;display:grid;grid-template-columns:minmax(0,1fr) 92px;background:#fffdf7;color:#0a2c59;border-radius:10px;font-family:"Courier Prime","Courier New",monospace;font-size:17px;line-height:1.35;box-shadow:0 14px 34px #0007;overflow:hidden;transform:translateY(60px);transition:transform .8s cubic-bezier(.2,.8,.3,1)}
.sb-ing+.sb-ing{top:240px}
.sb-on .sb-ing{transform:rotate(-4deg)}
.sb-on .sb-ing+.sb-ing{transform:rotate(2.5deg)}
.sb-ing-info{padding:18px 20px}
.sb-ing h3{font-size:28px;text-transform:uppercase;color:inherit;padding:4px 0 10px;border-bottom:2px dashed #cfc7ac;margin-bottom:12px}
.sb-ing-dados{display:flex;gap:26px}
.sb-ing-dados b{display:block;font-size:19px}
.sb-ing-vez{background:#0a2c59;color:#fff;border-left:3px dashed #cfc7ac;display:grid;place-content:center;text-align:center}
.sb-ing-vez b{font-family:var(--fonte-titulo);font-weight:700;font-size:36px;line-height:1.1}
.sb-publico{background:radial-gradient(ellipse at 70% 45%,#94304a,#7b1023 55%,#5a0b19)}
.sb-podio{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr) minmax(0,1fr);gap:18px;align-items:end;height:auto;text-align:center}
.sb-podio b{display:block;font-family:var(--fonte-titulo);font-weight:700;font-size:86px;line-height:1;margin-bottom:-14px;color:#e3e3e3}
.sb-podio div:nth-child(2) b{font-size:140px;color:#F5C518;margin-bottom:-22px}
.sb-podio div:nth-child(3) b{color:#e0975a}
.sb-podio img{position:relative;width:100%;aspect-ratio:3/4}
.sb-artistas{background:radial-gradient(ellipse at 70% 45%,#d25a1c,#b5400c 55%,#8a2f08)}
.sb-jogo{background:radial-gradient(ellipse at 70% 45%,#dc2340,#b0152d 55%,#7a0a1b)}
.sb-perg{height:auto}
.sb-perg-topo{display:grid;grid-template-columns:150px minmax(0,1fr);gap:22px;align-items:center}
.sb-perg img{width:100%;aspect-ratio:3/4}
.sb-perg h3{font-size:34px;color:#fff}
.sb-perg p{font-size:20px;margin-top:8px}
.sb-perg ul{list-style:none;margin:24px 0 0;padding:0;display:grid;gap:12px}
.sb-perg li{background:#fff5e2;color:#2a0a0f;border-radius:8px;padding:15px;text-align:center;font-weight:700;font-size:20px;box-shadow:0 5px 0 #6d0a18}
.sb-perg li.certo{background:#F5C518}

.sb-apoio{position:relative;background:#F5C518;padding:84px 0}
.sb-apoio .sb-w{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:64px}
.sb-apoio h2{font-size:clamp(32px,3.8vw,46px);color:#1a1a1a}
.sb-apoio p{font-size:20px;margin-top:16px}
.sb-apoio .sb-bt{margin-top:26px}
.sb-pix{display:grid;grid-template-columns:170px minmax(0,1fr);gap:24px;align-items:center;margin-top:24px}
.sb-qr{aspect-ratio:1;border-radius:8px;background:#fff;overflow:hidden}
.sb-qr img{width:100%}
.sb-pix p{margin:0;font-size:19px;overflow-wrap:anywhere}
.sb-pix .sb-bt{margin-top:14px;padding:0 20px}

@media(max-width:860px){
.sb-abre .sb-w{grid-template-columns:minmax(0,1fr);height:auto;gap:36px;padding-top:44px}
.sb-abre-tx p{font-size:19px}
.sb-mural{height:360px;gap:12px}
.sb-mural img{margin-bottom:12px}
.sb-p{padding:52px 0 56px}
.sb-p .sb-w{grid-template-columns:minmax(0,1fr);gap:34px}
.sb-p-tx p{font-size:19px}
.sb-cena{height:350px;max-width:440px;width:100%;margin-inline:auto}
.sb-vista,.sb-podio,.sb-perg{height:auto}
.sb-ingressos{height:400px}
.sb-ing{height:176px;grid-template-columns:minmax(0,1fr) 72px;font-size:16px;width:96%;left:2%}
.sb-ing+.sb-ing{top:206px}
.sb-ing-info{padding:14px 16px}
.sb-ing h3{font-size:23px}
.sb-ing-dados{gap:18px}
.sb-ing-dados b{font-size:17px}
.sb-ano{font-size:150px;top:-22px}
.sb-perg-topo{grid-template-columns:104px minmax(0,1fr)}
.sb-perg h3{font-size:28px}
.sb-podio{gap:10px}
.sb-podio b{font-size:62px}
.sb-podio div:nth-child(2) b{font-size:98px}
.sb-apoio{padding:60px 0}
.sb-apoio .sb-w{grid-template-columns:minmax(0,1fr)}
}
@media(max-width:700px){
.sb-porque{padding:60px 0 64px}
.sb-duas,.sb-num,.sb-anos{grid-template-columns:minmax(0,1fr)}
.sb-num{gap:24px;margin-top:40px}
.sb-num b{font-size:72px}
.sb-hist{padding:0 0 64px}
.sb-anos{gap:36px}
}
@media(max-width:480px){
.sb-pix{grid-template-columns:130px minmax(0,1fr);gap:18px}
.sb-pix p{font-size:16px}
}
@media(prefers-reduced-motion:reduce){.sb *{animation:none !important;transition:none !important}}
`

function Cartaz({ id, decorativo }) {
  const [titulo, arquivo] = CARTAZES[id]
  return <img src={`${CAPAS}${arquivo}-400.webp`} alt={decorativo ? "" : `Cartaz de ${titulo}`} loading={decorativo ? "eager" : "lazy"} />
}

function Painel({ classe, titulo, textos, acao, children }) {
  return (
    <section className={`sb-p ${classe}`}>
      <div className="sb-w">
        <div className="sb-p-tx">
          <h2>{titulo}</h2>
          {textos.map(t => <p key={t}>{t}</p>)}
          {acao}
        </div>
        {children}
      </div>
    </section>
  )
}

function Sobre() {
  const paineis = useRef(null)
  const [usuario, setUsuario] = useState(null)
  const [qrUrl, setQrUrl] = useState(null)
  const [aviso, setAviso] = useState("")

  useEffect(() => onAuthStateChanged(auth, setUsuario), [])

  useEffect(() => {
    const anterior = document.title
    document.title = "Sobre | MCDb"
    return () => { document.title = anterior }
  }, [])

  useEffect(() => {
    QRCode.toDataURL(PIX_PAYLOAD, { width: 340, margin: 2 }).then(setQrUrl).catch(() => {})
  }, [])

  // Cada painel gruda no topo e o seguinte passa por cima. Um painel mais alto
  // que a tela rola até o fim antes de ser coberto.
  useEffect(() => {
    const area = paineis.current
    const lista = [...area.children]
    const medir = () => {
      const cab = document.querySelector("header")
      const fixo = cab && ["sticky", "fixed"].includes(getComputedStyle(cab).position)
      const topo = fixo ? cab.offsetHeight : 0
      area.style.setProperty("--sb-topo", `${topo}px`)
      lista.forEach(p => { p.style.top = `${Math.min(topo, window.innerHeight - p.offsetHeight)}px` })
    }
    medir()
    const tamanho = new ResizeObserver(medir)
    lista.forEach(p => tamanho.observe(p))
    window.addEventListener("resize", medir)

    const entrada = new IntersectionObserver(itens => {
      itens.forEach(i => { if (i.isIntersecting) i.target.classList.add("sb-on") })
    }, { threshold: 0.35 })
    lista.forEach(p => entrada.observe(p))

    // Pelo teclado, o foco pode cair num painel que já foi coberto: volta até ele
    const mostrar = e => {
      if (!e.target.matches(":focus-visible")) return
      const n = lista.findIndex(p => p.contains(e.target))
      const antes = lista.slice(0, n).reduce((soma, p) => soma + p.offsetHeight, 0)
      const topo = parseFloat(area.style.getPropertyValue("--sb-topo")) || 0
      window.scrollTo({ top: area.getBoundingClientRect().top + window.scrollY + antes - topo })
    }
    area.addEventListener("focusin", mostrar)

    return () => {
      area.removeEventListener("focusin", mostrar)
      tamanho.disconnect()
      entrada.disconnect()
      window.removeEventListener("resize", medir)
    }
  }, [])

  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(""), 2500)
    return () => clearTimeout(t)
  }, [aviso])

  async function copiarChave() {
    try {
      await navigator.clipboard.writeText(CHAVE_PIX)
      setAviso("Chave copiada")
    } catch {
      setAviso("Selecione a chave acima")
    }
  }

  return (
    <main className="sb">
      <style>{css}</style>

      <section className="sb-abre">
        <div className="sb-w">
          <div className="sb-abre-tx">
            <h1>Todo musical é feito por muita gente. Aqui, todo mundo tem nome.</h1>
            <p>O MCDb é um catálogo do teatro musical brasileiro. Reúne quem esteve em cena, quem criou, quem tocou e quem trabalhou nos bastidores de cada montagem.</p>
          </div>
          <div className="sb-mural" aria-hidden="true">
            {MURAL.map((coluna, c) => (
              // A lista vai duas vezes para o movimento emendar sem corte
              <div key={c}>{[...coluna, ...coluna].map((id, i) => <Cartaz key={i} id={id} decorativo />)}</div>
            ))}
          </div>
        </div>
      </section>

      <section className="sb-porque">
        <div className="sb-w">
          <h2>Montagens inteiras desaparecem da memória. O MCDb existe para mudar isso.</h2>
          <div className="sb-duas">
            <p>O teatro musical brasileiro é mal documentado na internet. Fichas técnicas se perdem, programas ficam guardados em gavetas e quase nada está organizado em um só lugar.</p>
            <p>Aqui, qualquer pessoa encontra essas informações em segundos. O acervo não para de crescer, com pesquisa em programas, jornais, bibliotecas e com a ajuda de quem viveu cada montagem.</p>
          </div>
          <div className="sb-num">
            {NUMEROS.map(([n, texto]) => <p key={n}><b>{n}</b><span>{texto}</span></p>)}
          </div>
        </div>
      </section>

      <section className="sb-hist">
        <div className="sb-w">
          <h2>Do podcast ao catálogo</h2>
          <div className="sb-anos">
            <div>
              <b>2015</b>
              <p>Nasce o <strong>Musical Cast</strong>, o primeiro podcast brasileiro sobre teatro musical, apresentado por Rafael Nogueira.</p>
            </div>
            <div>
              <b>2026</b>
              <p>Depois de anos sentindo falta de um lugar que reunisse essa história, <strong>Rafael Nogueira</strong> cria o <strong>MCDb</strong> e coloca o catálogo no ar.</p>
            </div>
          </div>
          <div className="sb-cred">
            <p>A criação, a curadoria e a pesquisa do acervo são de <strong>Rafael Nogueira</strong>, com a colaboração de <strong>Anderson Dias</strong>.</p>
            <p>Muita gente também ajudou com informações e documentos. Os nomes estão na página de <Link to="/agradecimentos">Agradecimentos</Link>.</p>
          </div>
        </div>
      </section>

      <div ref={paineis}>
        <Painel
          classe="sb-ficha"
          titulo="A ficha completa de cada musical"
          textos={[
            "Elenco com os personagens, equipe criativa, músicos, canções, prêmios, curiosidades com fonte, fotos e vídeos.",
            "Para os que estão em cartaz, também dá para ver o teatro, as datas e os horários das sessões.",
          ]}
          acao={<Link className="sb-bt escuro" to="/">Explorar os musicais</Link>}
        >
          <div className="sb-cena sb-leque"><Cartaz id="elza" /><Cartaz id="cor" /><Cartaz id="tina" /></div>
        </Painel>

        <Painel
          classe="sb-museu"
          titulo="Um museu do teatro musical"
          textos={[
            "Uma linha do tempo com montagens marcantes dos anos 1950 aos anos 2000, escolhidas uma a uma pelo Musical Cast.",
            "Muito do que está ali nunca tinha sido publicado na internet.",
          ]}
          acao={<Link className="sb-bt" to="/museu">Visitar o Museu</Link>}
        >
          <div className="sb-cena sb-leque">
            <div className="sb-ano" aria-hidden="true">1968</div>
            <Cartaz id="lady" /><Cartaz id="hair" /><Cartaz id="roda" />
          </div>
        </Painel>

        <Painel
          classe="sb-teatro"
          titulo="A vista do seu lugar, antes de comprar"
          textos={[
            "O público envia a foto do palco visto da própria poltrona, e ela ajuda quem está escolhendo onde sentar.",
            "Cada teatro tem a sua página, com todos os musicais que já passaram por lá.",
          ]}
          acao={<Link className="sb-bt" to="/teatros">Conhecer os teatros</Link>}
        >
          <figure className="sb-cena sb-vista">
            <img src="/sobre-plateia.webp" alt="Palco do Teatro Liberdade visto da plateia" loading="lazy" />
            <figcaption><b>Fileira D, assento 10</b>Teatro Liberdade. Foto de Tamiris R. Guimarães</figcaption>
          </figure>
        </Painel>

        <Painel
          classe="sb-plateia"
          titulo="Um ingresso para cada ida ao teatro"
          textos={[
            "Marque o que já viu e guarde a data, a sessão e o assento. Cada ida vira um ingresso no seu perfil.",
            "Você também dá notas, escreve suas impressões e monta listas e o seu Top 5. A nota é privada e só aparece se você publicar suas impressões.",
          ]}
          acao={usuario
            ? <Link className="sb-bt" to={`/perfil/${usuario.uid}`}>Ir para o meu perfil</Link>
            // O login mora no Header.jsx, que escuta este aviso
            : <button type="button" className="sb-bt" onClick={() => window.dispatchEvent(new Event("mcdb:entrar"))}>Entrar com Google</button>}
        >
          <div className="sb-cena sb-ingressos" role="img" aria-label="Exemplos de ingressos guardados no perfil">
            {INGRESSOS.map(i => (
              <div className="sb-ing" key={i.titulo}>
                <div className="sb-ing-info">
                  {i.teatro}
                  <h3>{i.titulo}</h3>
                  <div className="sb-ing-dados">
                    <span>Data<b>{i.data}</b></span>
                    <span>Hora<b>{i.hora}</b></span>
                    <span>Assento<b>{i.assento}</b></span>
                  </div>
                </div>
                <div className="sb-ing-vez">Sua<b>{i.vez}</b>vez</div>
              </div>
            ))}
          </div>
        </Painel>

        <Painel
          classe="sb-publico"
          titulo="Quem dá a nota é o público"
          textos={[
            "O Top 20 reúne os musicais mais bem avaliados e os mais assistidos por quem usa o site.",
            "Na Comunidade, você escolhe os musicais que ama e descobre quem tem o mesmo gosto.",
          ]}
          acao={<Link className="sb-bt" to="/ranking">Ver o Top 20</Link>}
        >
          <div className="sb-cena sb-podio" aria-hidden="true">
            <div><b>2</b><Cartaz id="bela" /></div>
            <div><b>1</b><Cartaz id="despertar" /></div>
            <div><b>3</b><Cartaz id="wicked" /></div>
          </div>
        </Painel>

        <Painel
          classe="sb-artistas"
          titulo="A trajetória de quem faz"
          textos={[
            "Cada pessoa creditada tem uma página com os musicais de que participou.",
            "Em Destaques, alguns artistas ganham um perfil especial, com fotos de cena, vídeos e a história da carreira.",
          ]}
          acao={<Link className="sb-bt" to="/destaques">Conhecer os artistas</Link>}
        >
          <div className="sb-cena sb-leque">
            {ARTISTAS.map(([nome, foto]) => <img key={nome} src={foto} alt={nome} loading="lazy" />)}
          </div>
        </Painel>

        <Painel
          classe="sb-jogo"
          titulo="E um jogo para testar a memória"
          textos={[
            "Na Corrente dos Musicais, um musical leva a um artista, que leva a outro musical, e assim por diante.",
            "São 20 segundos por resposta. Errou, acabou.",
          ]}
          acao={<Link className="sb-bt" to="/corrente">Jogar agora</Link>}
        >
          <div className="sb-cena sb-perg" aria-hidden="true">
            <div className="sb-perg-topo">
              <Cartaz id="vindos" />
              <div><h3>Vindos de Longe</h3><p>Quem esteve no elenco deste musical?</p></div>
            </div>
            <ul><li>Bibi Ferreira</li><li className="certo">Saulo Vasconcelos</li><li>Armando Bógus</li></ul>
          </div>
        </Painel>
      </div>

      <section className="sb-apoio">
        <div className="sb-w">
          <div>
            <h2>Falta algum musical?</h2>
            <p>Se você tem um programa, uma foto ou uma informação sobre uma montagem brasileira, mande para nós. Pode ser a peça que faltava para completar uma história.</p>
            <Link className="sb-bt escuro" to="/sugestao">Sugerir um musical</Link>
          </div>
          <div>
            <h2>Apoie o MCDb</h2>
            <p>O MCDb é um projeto independente. Qualquer valor ajuda a manter o catálogo no ar e crescendo.</p>
            <div className="sb-pix">
              <div className="sb-qr">{qrUrl && <img src={qrUrl} alt="QR Code Pix" />}</div>
              <div>
                <p>Chave Pix:<br /><strong>{CHAVE_PIX}</strong></p>
                <button type="button" className="sb-bt escuro" onClick={copiarChave} aria-live="polite">{aviso || "Copiar chave"}</button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}

export default Sobre
