import { useEffect, useState } from "react"
import { doc, getDoc } from "firebase/firestore"
import { db, auth } from "../firebase"
import { onAuthStateChanged } from "firebase/auth"
import { ADMINS } from "../admins"
import { useParams, useNavigate } from "react-router-dom"
import ALIASES from "../aliases.json"
import { lerIndiceHome } from "../indiceHome"
import {
  FaInstagram, FaTiktok, FaFacebookF, FaXTwitter, FaLinkedinIn,
  FaYoutube, FaSpotify, FaThreads, FaGlobe, FaEnvelope, FaLink
} from "react-icons/fa6"

// Mapeamento de aliases para nome canônico
// Chave: nome antigo (lowercase), Valor: nome atual (como aparece nos créditos)

// Remove acentos e deixa minúsculo, pra busca tolerante a acentuação
const normalizar = (texto) =>
  (texto || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")

// Redes sociais: ícone, cor e nome de cada uma. Rede nova = uma linha aqui.
// "fundo" é o círculo do ícone abaixo da foto; "cor" é o ícone pequeno nos links externos.
const GRADIENTE_INSTAGRAM = "linear-gradient(45deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%)"
const REDES = {
  instagram: { nome: "Instagram", Icone: FaInstagram, fundo: GRADIENTE_INSTAGRAM, cor: "#E4405F" },
  tiktok: { nome: "TikTok", Icone: FaTiktok, fundo: "#000000", cor: "#000000" },
  facebook: { nome: "Facebook", Icone: FaFacebookF, fundo: "#1877F2", cor: "#1877F2" },
  x: { nome: "X", Icone: FaXTwitter, fundo: "#000000", cor: "#000000" },
  linkedin: { nome: "LinkedIn", Icone: FaLinkedinIn, fundo: "#0A66C2", cor: "#0A66C2" },
  youtube: { nome: "YouTube", Icone: FaYoutube, fundo: "#FF0000", cor: "#FF0000" },
  spotify: { nome: "Spotify", Icone: FaSpotify, fundo: "#1DB954", cor: "#1DB954" },
  threads: { nome: "Threads", Icone: FaThreads, fundo: "#000000", cor: "#000000" }
}

// Domínio do link externo -> rede, pra escolher o ícone automaticamente
const DOMINIOS = [
  ["youtube.com", "youtube"], ["youtu.be", "youtube"],
  ["tiktok.com", "tiktok"], ["instagram.com", "instagram"],
  ["facebook.com", "facebook"], ["fb.com", "facebook"],
  ["x.com", "x"], ["twitter.com", "x"],
  ["linkedin.com", "linkedin"], ["spotify.com", "spotify"],
  ["threads.net", "threads"], ["threads.com", "threads"]
]
const redeDoLink = (url) => {
  let host = ""
  try {
    host = new URL(url.startsWith("http") ? url : "https://" + url).hostname.replace(/^www\./, "").toLowerCase()
  } catch {
    return null
  }
  const achado = DOMINIOS.find(([d]) => host === d || host.endsWith("." + d))
  return achado ? REDES[achado[1]] : null
}

// Aceita @usuario, usuario ou URL completa e devolve só o usuário
const soHandle = (valor) => {
  let v = (valor || "").trim()
  if (!v) return ""
  if (v.includes("/")) {
    try { v = new URL(v.startsWith("http") ? v : "https://" + v).pathname.split("/").filter(Boolean)[0] || "" }
    catch { v = v.split("/").filter(Boolean).pop() || "" }
  }
  return v.replace(/^@/, "").trim()
}

// Bloco de redes, site, links externos e e-mail, exibido abaixo da foto
const montarLinks = (entidade) => {
  const links = entidade?.links
  if (!links) return null

  const redes = []
  const addRede = (chave, base, valor, prefixo) => {
    const h = soHandle(valor)
    if (h) redes.push({ ...REDES[chave], texto: prefixo + h, url: base + h })
  }
  addRede("instagram", "https://instagram.com/", links.instagram, "@")
  addRede("tiktok", "https://tiktok.com/@", links.tiktok, "@")
  addRede("facebook", "https://facebook.com/", links.facebook, "")
  addRede("x", "https://x.com/", links.x, "@")
  // LinkedIn tem /in/ ou /company/ no caminho, então a URL completa é usada como está
  const linkedin = (links.linkedin || "").trim()
  if (linkedin) {
    const url = linkedin.includes("linkedin.com")
      ? (linkedin.startsWith("http") ? linkedin : "https://" + linkedin)
      : "https://www.linkedin.com/in/" + linkedin.replace(/^@/, "")
    redes.push({ ...REDES.linkedin, texto: "perfil", url })
  }

  const extras = (links.extras || []).filter(ex => ex && ex.url && ex.label)
  const site = (links.site || "").trim()
  const siteUrl = site ? (site.startsWith("http") ? site : "https://" + site) : ""
  const siteTexto = site.replace(/^https?:\/\//i, "").replace(/\/+$/, "")
  const email = (links.email || "").trim()

  if (redes.length === 0 && extras.length === 0 && !siteUrl && !email) return null

  const temLinhas = extras.length > 0 || siteUrl || email
  const linhaLink = { display: "flex", alignItems: "flex-start", gap: "8px", color: "#b8960a", textDecoration: "none", fontWeight: 600, fontSize: "14px", lineHeight: 1.35 }
  const iconeLinha = { flexShrink: 0, fontSize: "16px", marginTop: "1px" }

  return (
    <div style={{ marginTop: "14px" }}>
      {redes.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: temLinhas ? "14px" : 0 }}>
          {redes.map((r, i) => {
            const Icone = r.Icone
            return (
              <a key={i} href={r.url} target="_blank" rel="noreferrer"
                title={r.nome + ": " + r.texto} aria-label={r.nome + ": " + r.texto}
                style={{ width: "38px", height: "38px", borderRadius: "50%", background: r.fundo, color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: "19px", textDecoration: "none", flexShrink: 0 }}>
                <Icone aria-hidden="true" />
              </a>
            )
          })}
        </div>
      )}
      {temLinhas && (
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {siteUrl && (
            <a href={siteUrl} target="_blank" rel="noreferrer" style={linhaLink} title="Site oficial">
              <FaGlobe aria-hidden="true" style={{ ...iconeLinha, color: "#b8960a" }} />
              <span style={{ wordBreak: "break-word" }}>{siteTexto}</span>
            </a>
          )}
          {extras.map((l, i) => {
            const rede = redeDoLink(l.url)
            const Icone = rede ? rede.Icone : FaLink
            return (
              <a key={i} href={l.url} target="_blank" rel="noreferrer" style={linhaLink}>
                <Icone aria-hidden="true" style={{ ...iconeLinha, color: rede ? rede.cor : "#b8960a" }} />
                <span style={{ wordBreak: "break-word" }}>{l.label}</span>
              </a>
            )
          })}
          {email && (
            <a href={"mailto:" + email} style={linhaLink} title="E-mail de contato">
              <FaEnvelope aria-hidden="true" style={{ ...iconeLinha, color: "#b8960a" }} />
              <span style={{ wordBreak: "break-all" }}>{email}</span>
            </a>
          )}
        </div>
      )}
    </div>
  )
}

// Traduz a marcação simples da bio em negrito e links de pessoa.
// **texto** vira negrito. [[Nome]] vira link pra /pessoa/Nome.
// [[texto|Nome]] mostra "texto" mas linka pra /pessoa/Nome.
const renderBio = (texto) => {
  if (!texto) return null
  const partes = (texto || "").split(/(\*\*[^*]+\*\*|\[\[[^\]]+\]\]|\{\{[^}]+\}\})/g)
  return partes.map((parte, i) => {
    if (parte.startsWith("**") && parte.endsWith("**")) {
      return <strong key={i}>{parte.slice(2, -2)}</strong>
    }
    if (parte.startsWith("[[") && parte.endsWith("]]")) {
      const conteudo = parte.slice(2, -2)
      const [rotulo, alvo] = conteudo.includes("|") ? conteudo.split("|") : [conteudo, conteudo]
      return (
        <a key={i} href={"/pessoa/" + encodeURIComponent(alvo.trim())}
          style={{ color: "#b8960a", textDecoration: "none", fontWeight: 600 }}>
          {rotulo.trim()}
        </a>
      )
    }
    if (parte.startsWith("{{") && parte.endsWith("}}")) {
      const conteudo = parte.slice(2, -2)
      const [rotulo, id] = conteudo.includes("|") ? conteudo.split("|") : [conteudo, conteudo]
      return (
        <a key={i} href={"/musical/" + id.trim()}
          style={{ color: "#b8960a", textDecoration: "none", fontWeight: 600 }}>
          {rotulo.trim()}
        </a>
      )
    }
    return parte
  })
}

function Pessoa() {
  const { nome } = useParams()
  const navigate = useNavigate()
  const [musicais, setMusicais] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [entidade, setEntidade] = useState(null)
  const [ehAdmin, setEhAdmin] = useState(false)
  const [fotoAberta, setFotoAberta] = useState(null)
  const [indiceFoto, setIndiceFoto] = useState(null)
  const [videoAtivo, setVideoAtivo] = useState(null)
  const [titulosVideos, setTitulosVideos] = useState({})

  useEffect(() => {
    return onAuthStateChanged(auth, (user) => {
      setEhAdmin(!!user && ADMINS.includes(user.uid))
    })
  }, [])

  const nomeDecodificado = decodeURIComponent(nome).trim()
  const nomeLower = nomeDecodificado.toLowerCase()

  // Se o nome da URL é um alias, redireciona para o nome canônico
  const nomeCanonicoDoAlias = ALIASES[nomeLower]
  useEffect(() => {
    if (nomeCanonicoDoAlias) {
      navigate("/pessoa/" + encodeURIComponent(nomeCanonicoDoAlias), { replace: true })
    }
  }, [nomeCanonicoDoAlias])

  // Descobre todos os aliases que apontam para este nome canônico
  const todosOsNomes = [
  nomeLower,
  ...Object.entries(ALIASES)
    .filter(([alias, canonical]) => canonical.toLowerCase() === nomeLower)
    .map(([alias]) => alias)
]

  const nomeBusca = nomeDecodificado.toLowerCase()

  useEffect(() => {
    document.title = `${nomeDecodificado} | MCDb`
    return () => { document.title = "MCDb — Musical Cast Database" }
  }, [nomeDecodificado])

  useEffect(() => {
    if (nomeCanonicoDoAlias) return // aguarda o redirect
    async function buscar() {
      // Lê o índice pré-pronto (1 leitura) em vez da coleção musicais inteira
      const indice = await lerIndiceHome()
      const itens = indice ? indice.itens : []
      const lista = itens
        .filter(m => {
          const campos = [
            m.direcao, m.direcaoMusical, m.producao,
            m.elenco, m.elencoAdicional, m.versionista,
            m.textoOriginal, m.musicaOriginal
          ]
          const nomesEquipe = (m.equipeCriativa || []).flatMap(item => item.nomes || [])
          const nomesMusicos = (m.musicos || []).flatMap(item => item.nomes || [])
          // Campos de texto livre (elenco, direção etc.) têm múltiplos nomes separados por vírgula
          const nomesDosCampos = campos
            .filter(Boolean)
            .flatMap(c => c.split(","))
            .map(n => n.trim())
          const todosCampos = [...nomesDosCampos, ...nomesEquipe, ...nomesMusicos]
          // Busca por correspondência EXATA do nome atual OU de qualquer alias
          return todosCampos.some(c =>
            todosOsNomes.some(n => normalizar(c) === normalizar(n))
          )
        })
        .sort((a, b) => {
          const anoA = parseInt(String(a.ano).match(/\d{4}/)?.[0], 10)
          const anoB = parseInt(String(b.ano).match(/\d{4}/)?.[0], 10)
          const validoA = Number.isFinite(anoA)
          const validoB = Number.isFinite(anoB)
          if (!validoA && !validoB) return 0
          if (!validoA) return 1
          if (!validoB) return -1
          return anoA - anoB
        })
      setMusicais(lista)
      setCarregando(false)
    }
    buscar()
  }, [nomeBusca])

  // Perfil enriquecido (coleção "entidades"), lido sob demanda — 1 leitura extra só nesta página
  useEffect(() => {
    if (nomeCanonicoDoAlias) return // aguarda o redirect pro nome canônico
    async function buscarEntidade() {
      try {
        const id = normalizar(nomeDecodificado)
        const snap = await getDoc(doc(db, "entidades", id))
        if (snap.exists() && snap.data().publicado) {
          setEntidade(snap.data())
        } else {
          setEntidade(null)
        }
      } catch (e) {
        setEntidade(null)
      }
    }
    buscarEntidade()
  }, [nomeBusca])

  // Títulos dos vídeos, lidos do oEmbed público do YouTube (sem chave de API)
  useEffect(() => {
    const ids = Array.isArray(entidade?.videosYoutube) && entidade.videosYoutube.length > 0
      ? entidade.videosYoutube
      : (entidade?.videoYoutube ? [entidade.videoYoutube] : [])
    if (ids.length === 0) return
    let cancelado = false
    async function buscarTitulos() {
      const pares = await Promise.all(ids.map(async (id) => {
        try {
          const r = await fetch("https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=" + id)
          if (!r.ok) return [id, null]
          const dados = await r.json()
          return [id, dados.title || null]
        } catch (e) {
          return [id, null]
        }
      }))
      if (cancelado) return
      const mapa = {}
      pares.forEach(([id, titulo]) => { if (titulo) mapa[id] = titulo })
      setTitulosVideos(mapa)
    }
    buscarTitulos()
    return () => { cancelado = true }
  }, [entidade])

  // Título da seção de musicais — varia conforme o tipo da entidade
  const tipoEntidade = entidade?.tipo || "artista"
  const tituloTrabalhos =
    tipoEntidade === "produtora" ? "Produções"
      : tipoEntidade === "assessoria" ? "Trabalhos"
        : `Trabalhos de ${nomeDecodificado}`

  // Redes, site, links externos e e-mail. Vai abaixo da foto; sem foto, vai depois da bio.
  const blocoLinks = entidade ? montarLinks(entidade) : null

  return (
    <main>
      {fotoAberta && (() => {
        const fotos = (entidade?.fotosTrabalho || []).filter(u => u && u.trim())
        const irPara = (novoIndice) => {
          const total = fotos.length
          const idx = (novoIndice + total) % total
          setIndiceFoto(idx)
          setFotoAberta(fotos[idx])
        }
        return (
          <div onClick={() => setFotoAberta(null)}
            style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.85)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: "24px", cursor: "zoom-out" }}>
            {fotos.length > 1 && (
              <button onClick={(e) => { e.stopPropagation(); irPara(indiceFoto - 1) }}
                style={{ position: "absolute", left: "24px", top: "50%", transform: "translateY(-50%)", background: "rgba(0,0,0,0.5)", color: "#fff", border: "none", borderRadius: "50%", width: "48px", height: "48px", fontSize: "24px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1001 }} title="Anterior">‹</button>
            )}
            <img src={fotoAberta} alt="Foto ampliada" onClick={(e) => e.stopPropagation()} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", borderRadius: "8px" }} />
            {fotos.length > 1 && (
              <button onClick={(e) => { e.stopPropagation(); irPara(indiceFoto + 1) }}
                style={{ position: "absolute", right: "24px", top: "50%", transform: "translateY(-50%)", background: "rgba(0,0,0,0.5)", color: "#fff", border: "none", borderRadius: "50%", width: "48px", height: "48px", fontSize: "24px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1001 }} title="Próxima">›</button>
            )}
            <button onClick={() => setFotoAberta(null)}
              style={{ position: "absolute", top: "20px", right: "24px", background: "rgba(0,0,0,0.5)", color: "#fff", border: "none", borderRadius: "50%", width: "40px", height: "40px", fontSize: "20px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1001 }} title="Fechar">✕</button>
          </div>
        )
      })()}
      <button className="voltar" onClick={() => navigate(-1)}>← Voltar</button>
      <p className="section-label">Musical Cast Database</p>
      <h1 className="page-title">{nomeDecodificado}</h1>

      {entidade && (
        <div style={{
          background: "#fff",
          border: "1px solid #e8e8e4",
          borderRadius: "12px",
          padding: "24px",
          marginTop: "20px",
          marginBottom: "28px"
        }}>
          {entidade.imagem && (
            entidade.tipoImagem === "logo" ? (
              <div style={{ float: "left", maxWidth: "200px", marginRight: "24px", marginBottom: "16px" }}>
                <img src={entidade.imagem} alt={entidade.nome} style={{ maxWidth: "100%", maxHeight: "120px", objectFit: "contain", display: "block" }} />
                {blocoLinks}
              </div>
            ) : (
              <div style={{ float: "left", width: "min(48%, 300px)", marginRight: "24px", marginBottom: "16px" }}>
                <div style={{ aspectRatio: "3 / 4", borderRadius: "10px", overflow: "hidden", background: "#f0f0f0", border: "1px solid #eee" }}>
                  <img src={entidade.imagem} alt={entidade.nome} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                </div>
                {blocoLinks}
              </div>
            )
          )}

          <div>
            {entidade.bio && (
              <p style={{ fontSize: "15px", lineHeight: 1.65, color: "#333", margin: "0 0 12px", whiteSpace: "pre-wrap" }}>{renderBio(entidade.bio)}</p>
            )}
            {entidade.formacao && (
              <p style={{ fontSize: "14px", color: "#666", margin: "0 0 6px" }}>
                <strong style={{ color: "#333" }}>Formação:</strong> {entidade.formacao}
              </p>
            )}
            {entidade.contato && (
              <p style={{ fontSize: "14px", color: "#666", margin: "0 0 6px" }}>
                <strong style={{ color: "#333" }}>Contato:</strong> {entidade.contato}
              </p>
            )}
            {Array.isArray(entidade.destaques) && entidade.destaques.length > 0 && (
              <p style={{ fontSize: "14px", color: "#666", margin: "6px 0 0" }}>
                <strong style={{ color: "#333" }}>Destaques:</strong> {entidade.destaques.join(" · ")}
              </p>
            )}
            <div style={{ clear: "both" }} />
            {!entidade.imagem && blocoLinks && (
              <div style={{ marginTop: "16px", borderTop: "1px solid #f0f0f0", paddingTop: "4px" }}>
                {blocoLinks}
              </div>
            )}

            {/* Bloco de mídia — fotos e vídeos numa caixa escura, no espírito do Top 5 do Perfil */}
            {(() => {
              const fotos = Array.isArray(entidade.fotosTrabalho)
                ? entidade.fotosTrabalho.filter(u => u && u.trim())
                : []
              const videos = Array.isArray(entidade.videosYoutube) && entidade.videosYoutube.length > 0
                ? entidade.videosYoutube
                : (entidade.videoYoutube ? [entidade.videoYoutube] : [])
              if (fotos.length === 0 && videos.length === 0) return null

              const rotulo = { fontFamily: "var(--fonte-titulo)", fontSize: "19px", fontWeight: 700, color: "#F5C518", margin: "0 0 14px", lineHeight: 1.2 }

              return (
                <div style={{ marginTop: "24px", background: "#1a1a1a", borderRadius: "12px", padding: "20px" }}>
                  {fotos.length > 0 && (
                    <div>
                      <p style={rotulo}>Fotos</p>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))", gap: "10px" }}>
                        {fotos.map((url, i) => (
                          <button key={i} onClick={() => { setFotoAberta(url); setIndiceFoto(i) }}
                            style={{ padding: 0, border: "none", background: "none", cursor: "pointer", borderRadius: "8px", overflow: "hidden", aspectRatio: "1", display: "block" }}>
                            <img src={url} alt={"Foto " + (i + 1)} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {videos.length > 0 && (
                    <div style={{
                      marginTop: fotos.length > 0 ? "24px" : 0,
                      paddingTop: fotos.length > 0 ? "20px" : 0,
                      borderTop: fotos.length > 0 ? "1px solid #333" : "none"
                    }}>
                      <p style={rotulo}>{videos.length === 1 ? "Vídeo" : "Vídeos"}</p>
                      <div style={{ display: "flex", gap: "12px", overflowX: "auto", paddingBottom: "8px", scrollSnapType: "x mandatory", WebkitOverflowScrolling: "touch" }}>
                        {videos.map((id, i) => (
                          <div key={i} style={{ flex: "0 0 auto", width: "280px", maxWidth: "80%", scrollSnapAlign: "start" }}>
                            <div style={{ position: "relative", aspectRatio: "16 / 9", borderRadius: "8px", overflow: "hidden", background: "#000" }}>
                              {videoAtivo === i ? (
                                <iframe
                                  src={"https://www.youtube.com/embed/" + id + "?autoplay=1"}
                                  title={"Vídeo " + (i + 1)}
                                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                  allowFullScreen
                                  style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", border: "none" }}
                                />
                              ) : (
                                <button onClick={() => setVideoAtivo(i)} title="Reproduzir"
                                  style={{ position: "absolute", inset: 0, padding: 0, border: "none", background: "none", cursor: "pointer", display: "block" }}>
                                  <img src={"https://img.youtube.com/vi/" + id + "/hqdefault.jpg"} alt={"Vídeo " + (i + 1)} loading="lazy"
                                    style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                                  <span style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)", width: "56px", height: "40px", borderRadius: "10px", background: "rgba(0,0,0,0.6)", color: "#fff", fontSize: "17px", display: "flex", alignItems: "center", justifyContent: "center" }}>▶</span>
                                </button>
                              )}
                            </div>
                            {titulosVideos[id] && (
                              <p style={{ fontSize: "13px", lineHeight: 1.35, color: "#ccc", margin: "8px 0 0", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                                {titulosVideos[id]}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            })()}

            {ehAdmin && (
              <div style={{ marginTop: "16px" }}>
                <button onClick={() => navigate("/admin?editar=" + encodeURIComponent(entidade.nome))}
                  style={{ background: "transparent", color: "#888", border: "1px solid #ccc", borderRadius: "6px", padding: "7px 14px", fontFamily: "var(--fonte-corpo)", fontSize: "13px", cursor: "pointer" }}>
                  ✏️ Editar perfil
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      {(carregando || musicais.length > 0) && (
        <div style={{ marginTop: entidade ? "8px" : "-4px", marginBottom: "28px" }}>
          <h2 style={{ fontFamily: "var(--fonte-titulo)", fontSize: "24px", fontWeight: 700, color: "#1a1a1a", margin: "0 0 10px", lineHeight: 1.2 }}>
            {tituloTrabalhos}
          </h2>
          <div style={{ width: "44px", height: "3px", background: "#F5C518", borderRadius: "2px", marginBottom: "10px" }} />
          <p style={{ fontSize: "14px", color: "#888", margin: 0 }}>
            {carregando ? "Carregando..." : `${musicais.length} ${musicais.length === 1 ? "musical no catálogo" : "musicais no catálogo"}`}
          </p>
        </div>
      )}

      {carregando ? (
        <div className="grid-pessoa" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: "16px" }}>
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} style={{ borderRadius: "6px", background: "linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%)", backgroundSize: "200% 100%", animation: "shimmer 1.2s infinite", aspectRatio: "2/3" }} />
          ))}
        </div>
      ) : !carregando && musicais.length === 0 ? (
        <p style={{ color: "#888" }}>Nenhum musical encontrado para esta pessoa.</p>
      ) : (
        <div className="grid-pessoa" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: "16px" }}>
          {musicais.map(m => (
            <a key={m.id}
              href={"/musical/" + m.id}
              className="card-musical"
              style={{ textDecoration: "none", color: "inherit", display: "flex", flexDirection: "column", alignItems: "center" }}
            >
              <div style={{ width: "100%", position: "relative", paddingBottom: "140%", marginBottom: "12px" }}>
                <div style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%" }}>
                  {m.capa
                    ? <img src={m.capa} alt={m.titulo} style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "6px" }} />
                    : <div style={{ width: "100%", height: "100%", background: "#0a2c59", borderRadius: "6px", display: "flex", alignItems: "center", justifyContent: "center", color: "#b8960a", fontSize: "12px", padding: "8px", textAlign: "center" }}>{m.titulo}</div>
                  }
                </div>
              </div>
              <div style={{ width: "100%" }}>
                <p className="card-titulo">{m.titulo}</p>
                <p className="card-meta">Direção: {m.direcao || "—"}</p>
              </div>
            </a>
          ))}
        </div>
      )}
    </main>
  )
}

export default Pessoa
