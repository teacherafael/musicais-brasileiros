import { useState, useEffect, useRef } from "react"
import { setDoc, doc, getDoc, collection, onSnapshot, updateDoc, query, orderBy, limit, where, getCountFromServer } from "firebase/firestore"
import { signInWithPopup, signInWithRedirect, getRedirectResult, signOut, onAuthStateChanged } from "firebase/auth"
import { auth, provider, db } from "../firebase"
import { ehAdmin } from "../admins"
import { useNavigate, Link } from "react-router-dom"
import emailjs from "@emailjs/browser"

// Detecta se o site foi aberto dentro de um navegador de app (WhatsApp, Instagram, etc.)
function navegadorDeApp() {
  const ua = navigator.userAgent || navigator.vendor || ""
  const apps = [
    "FBAN", "FBAV", "FB_IAB", "Instagram", "WhatsApp", "Line/",
    "Twitter", "TikTok", "musical_ly", "BytedanceWebview",
    "Messenger", "Snapchat", "LinkedIn", "Pinterest", "KAKAOTALK"
  ]
  if (apps.some(a => ua.includes(a))) return true
  // WebView do Android (apps que embutem o navegador): a marca "; wv" no user-agent.
  // Navegadores de verdade (Chrome, Firefox, Samsung Internet) NÃO têm essa marca.
  if (ua.includes("; wv")) return true
  return false
}

// iOS (iPhone/iPad) roda em WebKit não importa o navegador (Chrome, Firefox, etc
// também usam a engine do Safari por baixo). Por isso o signInWithRedirect quebra
// em qualquer navegador do iOS, não só no Safari.
function ehIOS() {
  const ua = navigator.userAgent || navigator.vendor || ""
  return /iPhone|iPad|iPod/.test(ua)
}

// Salva/atualiza nome e foto do usuário no Firestore (usado tanto no popup quanto no redirect)
async function salvarUsuario(user) {
  if (!user) return
  const refUsuario = doc(db, "usuarios", user.uid)
  const docSnap = await getDoc(refUsuario)
  await setDoc(refUsuario, {
    nome: user.displayName,
    foto: user.photoURL,
  }, { merge: true })
  // Só no primeiro cadastro: dispara o e-mail de boas-vindas
  if (!docSnap.exists() && user.email) {
    try {
      await emailjs.send(
        "service_n04arq6",
        "template_xmcjq1c",
        { nome: user.displayName || "", email: user.email },
        { publicKey: "S64BV4jJFtAi5B-Sd" }
      )
    } catch (e) {
      console.error("Falha ao enviar e-mail de boas-vindas:", e)
    }
  }
}

// Links do cabeçalho para quem não está logado
const LINKS_VISITANTE = [
  ["/comunidade", "Comunidade"],
  ["/destaques", "Destaques"],
  ["/ranking", "Top 20"],
  ["/museu", "Museu"],
  ["/teatros", "Teatros"],
  ["/corrente", "Jogo"],
]

function Header() {
  const [usuario, setUsuario] = useState(null)
  const [fotoCustom, setFotoCustom] = useState("")
  const [notificacoes, setNotificacoes] = useState([])
  const [sinoAberto, setSinoAberto] = useState(false)
  const [menuAberto, setMenuAberto] = useState(false)
  const [appBrowser, setAppBrowser] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const [pendentesVisoes, setPendentesVisoes] = useState(0)

  // Só para admins: quantas visões da plateia esperam aprovação.
  // Atualiza ao entrar e toda vez que o MENU abre ou fecha.
  useEffect(() => {
    if (!ehAdmin(usuario)) {
      setPendentesVisoes(0)
      return
    }
    getCountFromServer(query(collection(db, "visoes"), where("status", "==", "pendente")))
      .then((snap) => setPendentesVisoes(snap.data().count))
      .catch(() => {})
  }, [usuario, menuAberto])
  const sinoRef = useRef(null)
  const menuRef = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    setAppBrowser(navegadorDeApp())
  }, [])

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => setUsuario(user))
    return () => unsub()
  }, [])

  // Lê a foto personalizada do usuário (1 leitura por sessão) para o header
  useEffect(() => {
    if (!usuario) {
      setFotoCustom("")
      return
    }
    getDoc(doc(db, "usuarios", usuario.uid))
      .then((snap) => {
        if (snap.exists()) setFotoCustom(snap.data().fotoCustom || "")
      })
      .catch(() => {})
  }, [usuario])

  // Quando o login acontece por redirecionamento (fallback), o usuário volta pra cá:
  // capturamos o resultado e salvamos os dados dele.
  useEffect(() => {
    getRedirectResult(auth)
      .then((resultado) => {
        if (resultado?.user) salvarUsuario(resultado.user)
      })
      .catch(() => {})
  }, [])

  // Escuta notificações em tempo real
  useEffect(() => {
    if (!usuario) {
      setNotificacoes([])
      return
    }
    const q = query(collection(db, "notificacoes", usuario.uid, "itens"), orderBy("data", "desc"), limit(20))
    const unsub = onSnapshot(q, (snap) => {
      const lista = snap.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .sort((a, b) => {
          const da = a.data?.toDate ? a.data.toDate() : new Date(a.data || 0)
          const db2 = b.data?.toDate ? b.data.toDate() : new Date(b.data || 0)
          return db2 - da
        })
      setNotificacoes(lista)
    })
    return () => unsub()
  }, [usuario])

  // Fecha os painéis (sino e menu) ao clicar fora ou apertar Esc
  useEffect(() => {
    function handleClickFora(e) {
      if (sinoRef.current && !sinoRef.current.contains(e.target)) {
        setSinoAberto(false)
      }
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuAberto(false)
      }
    }
    function handleEsc(e) {
      if (e.key === "Escape") {
        setSinoAberto(false)
        setMenuAberto(false)
      }
    }
    document.addEventListener("mousedown", handleClickFora)
    document.addEventListener("keydown", handleEsc)
    return () => {
      document.removeEventListener("mousedown", handleClickFora)
      document.removeEventListener("keydown", handleEsc)
    }
  }, [])

  const naoLidas = notificacoes.filter(n => !n.lida).length

  async function marcarTodasLidas() {
    if (!usuario) return
    await Promise.all(
      notificacoes
        .filter(n => !n.lida)
        .map(n => updateDoc(doc(db, "notificacoes", usuario.uid, "itens", n.id), { lida: true }))
    )
  }

  async function abrirSino() {
    setSinoAberto(prev => !prev)
    if (!sinoAberto && naoLidas > 0) {
      await marcarTodasLidas()
    }
  }

  function formatarTempo(data) {
    if (!data) return ""
    const d = data?.toDate ? data.toDate() : new Date(data)
    const diff = Math.floor((Date.now() - d.getTime()) / 1000)
    if (diff < 60) return "agora"
    if (diff < 3600) return `${Math.floor(diff / 60)}min`
    if (diff < 86400) return `${Math.floor(diff / 3600)}h`
    return `${Math.floor(diff / 86400)}d`
  }

  async function copiarLink() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    } catch {
      setCopiado(false)
    }
  }

  const entrar = async () => {
    // Dentro de app (WhatsApp/Instagram) o login do Google não funciona
    if (appBrowser) {
      alert("Para entrar, abra o site no seu navegador.\n\nToque no menu (•••) aqui no canto e escolha \"Abrir no Safari\" ou \"Abrir no Chrome\".")
      return
    }
    try {
      const resultado = await signInWithPopup(auth, provider)
      await salvarUsuario(resultado.user)
    } catch (e) {
      // Usuário fechou a janelinha sozinho: não é erro, ignora
      if (e?.code === "auth/popup-closed-by-user" || e?.code === "auth/cancelled-popup-request") return
      // Popup bloqueado pelo navegador (comum no celular): tenta pelo redirecionamento.
      // No iOS isso não é confiável (qualquer navegador ali usa WebKit e perde o
      // sessionStorage entre a ida e a volta), então no iOS só avisamos o usuário.
      if (e?.code === "auth/popup-blocked" || e?.code === "auth/operation-not-supported-in-this-environment") {
        if (ehIOS()) {
          alert("Não foi possível entrar agora. Se o problema continuar, tente pelo Safari.")
          return
        }
        try {
          await signInWithRedirect(auth, provider)
          return
        } catch {
          alert("Não foi possível entrar agora. Tente novamente.")
          return
        }
      }
      alert("Não foi possível entrar agora. Tente novamente.")
    }
  }

  const sair = () => signOut(auth)

  // Outras páginas (ex.: Comunidade) pedem o login com o aviso "mcdb:entrar"
  const entrarRef = useRef(entrar)
  useEffect(() => { entrarRef.current = entrar })
  useEffect(() => {
    const aoPedir = () => entrarRef.current()
    window.addEventListener("mcdb:entrar", aoPedir)
    return () => window.removeEventListener("mcdb:entrar", aoPedir)
  }, [])

  // Estilo compartilhado dos itens do menu da conta
  const itemMenu = {
    display: "block",
    padding: "11px 16px",
    fontSize: "14px",
    color: "#1a1a1a",
    textDecoration: "none",
    fontFamily: "var(--fonte-corpo)",
    borderBottom: "1px solid #f5f5f0",
  }

  return (
    <>
      {appBrowser && (
        <div style={{
          background: "#F5C518",
          color: "#1a1a1a",
          padding: "10px 16px",
          fontSize: "13px",
          fontFamily: "var(--fonte-corpo)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "12px",
          flexWrap: "wrap",
          textAlign: "center",
          fontWeight: 600,
        }}>
          <span>⚠️ Você abriu dentro de um app. Para entrar e ver tudo, abra no seu navegador.</span>
          <button
            onClick={copiarLink}
            style={{
              background: "#1a1a1a",
              color: "#F5C518",
              border: "none",
              borderRadius: "6px",
              padding: "6px 12px",
              fontSize: "12px",
              fontWeight: 700,
              cursor: "pointer",
              fontFamily: "var(--fonte-corpo)",
              flexShrink: 0,
            }}
          >
            {copiado ? "Link copiado ✓" : "Copiar link"}
          </button>
        </div>
      )}

      <header>
        <Link
  to="/"
  className="logo"
  style={{ cursor: "pointer", display: "flex", alignItems: "center", textDecoration: "none", gap: "12px" }}
>
  <img
    src="https://img.musicalcast.com.br/logo/mcdb-logo.webp"
    alt="MCDb — Musical Cast Database"
    style={{ height: "56px", width: "112px", display: "block" }}
  />
  <span className="logo-texto">Musical Cast Database</span>
</Link>

        <div className="header-right">
          {/* Visitante: links soltos na tela larga, MENU na tela estreita */}
          {!usuario && (
            <>
              <style>{`
                .visitante-links { display: flex; align-items: center; gap: 12px; }
                .visitante-menu { display: none; position: relative; }
                @media (max-width: 900px) {
                  .visitante-links { display: none; }
                  .visitante-menu { display: block; }
                }
              `}</style>
              <div className="visitante-links">
                {LINKS_VISITANTE.map(([caminho, nome]) => (
                  <Link key={caminho} to={caminho} style={{ fontSize: "14px", color: "#aaa", textDecoration: "none" }}>
                    {nome}
                  </Link>
                ))}
              </div>
              <div ref={menuRef} className="visitante-menu">
                <button
                  onClick={() => setMenuAberto(prev => !prev)}
                  title="Menu"
                  aria-expanded={menuAberto}
                  aria-haspopup="true"
                  style={{ background: "none", border: "none", cursor: "pointer", padding: "10px 6px", display: "flex", alignItems: "center", fontFamily: "var(--fonte-corpo)", fontSize: "14px", color: "#F5C518", fontWeight: 700 }}
                >
                  MENU
                  <span aria-hidden="true" style={{ fontSize: "11px", marginLeft: "5px", lineHeight: 1 }}>▾</span>
                </button>
                {menuAberto && (
                  <div style={{
                    position: "absolute",
                    top: "calc(100% + 10px)",
                    right: 0,
                    width: "200px",
                    background: "#fff",
                    border: "1px solid #e8e8e4",
                    borderRadius: "10px",
                    boxShadow: "0 8px 24px rgba(0,0,0,0.12)",
                    zIndex: 999,
                    overflow: "hidden",
                  }}>
                    {[["/", "Início"], ...LINKS_VISITANTE, ["/sobre", "Sobre"]].map(([caminho, nome]) => (
                      <Link key={caminho} to={caminho} onClick={() => setMenuAberto(false)} style={itemMenu}>
                        {nome}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {usuario && (
            <div ref={sinoRef} style={{ position: "relative" }}>
              <button
                onClick={abrirSino}
                title="Notificações"
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  padding: "4px",
                  position: "relative",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <span style={{ fontSize: "20px", color: naoLidas > 0 ? "#F5C518" : "#aaa" }}>🔔</span>
                {naoLidas > 0 && (
                  <span style={{
                    position: "absolute",
                    top: "0px",
                    right: "0px",
                    background: "#e53e3e",
                    color: "#fff",
                    fontSize: "10px",
                    fontWeight: "700",
                    borderRadius: "99px",
                    minWidth: "16px",
                    height: "16px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: "0 4px",
                    lineHeight: 1,
                  }}>
                    {naoLidas > 9 ? "9+" : naoLidas}
                  </span>
                )}
              </button>

              {sinoAberto && (
                <div style={{
                  position: "absolute",
                  top: "calc(100% + 10px)",
                  right: 0,
                  width: "300px",
                  background: "#fff",
                  border: "1px solid #e8e8e4",
                  borderRadius: "10px",
                  boxShadow: "0 8px 24px rgba(0,0,0,0.12)",
                  zIndex: 999,
                  overflow: "hidden",
                }}>
                  <div style={{
                    padding: "12px 16px",
                    borderBottom: "1px solid #f0f0f0",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}>
                    <span style={{ fontSize: "14px", fontWeight: "700", color: "#1a1a1a" }}>Notificações</span>
                    {notificacoes.length > 0 && (
                      <button
                        onClick={marcarTodasLidas}
                        style={{ background: "none", border: "none", fontSize: "12px", color: "#b8960a", cursor: "pointer", padding: 0, fontFamily: "var(--fonte-corpo)" }}
                      >
                        Marcar todas como lidas
                      </button>
                    )}
                  </div>

                  {notificacoes.length === 0 ? (
                    <div style={{ padding: "24px 16px", textAlign: "center", color: "#aaa", fontSize: "13px" }}>
                      Nenhuma notificação ainda
                    </div>
                  ) : (
                    <div style={{ maxHeight: "360px", overflowY: "auto" }}>
                      {notificacoes.map(n => (
                        <div
                          key={n.id}
                          onClick={() => { if (n.link) { navigate(n.link); setSinoAberto(false) } }}
                          style={{
                            padding: "12px 16px",
                            borderBottom: "1px solid #f5f5f0",
                            background: n.lida ? "#fff" : "#fffbea",
                            cursor: n.link ? "pointer" : "default",
                            display: "flex",
                            gap: "10px",
                            alignItems: "flex-start",
                          }}
                        >
                          {n.tipo === "jogo" || n.origem === "jogo" ? (
                            // Notificação do jogo "Eu Quero Ser Produtor": moeda Bravos
                            <span
                              aria-hidden="true"
                              style={{
                                width: "24px",
                                height: "24px",
                                borderRadius: "50%",
                                background: "#F5C518",
                                border: "2px solid #b8960a",
                                color: "#1a1a1a",
                                fontWeight: 900,
                                fontSize: "13px",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                flexShrink: 0,
                                marginTop: "1px",
                                boxSizing: "border-box",
                                fontFamily: "var(--fonte-corpo)",
                              }}
                            >
                              B
                            </span>
                          ) : (
                            <span style={{ fontSize: "20px", flexShrink: 0, marginTop: "1px" }}>
                              {n.tipo === "reacao" ? (n.emoji || "👍") : n.tipo === "comunicado" ? "📢" : "👤"}
                            </span>
                          )}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <p style={{ fontSize: "13px", color: "#1a1a1a", margin: 0, lineHeight: "1.4" }}>
                              {n.texto}
                            </p>
                            <p style={{ fontSize: "11px", color: "#aaa", margin: "3px 0 0", lineHeight: 1 }}>
                              {formatarTempo(n.data)}
                            </p>
                          </div>
                          {!n.lida && (
                            <div style={{ width: "7px", height: "7px", borderRadius: "50%", background: "#F5C518", flexShrink: 0, marginTop: "5px" }} />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {usuario ? (
            <div ref={menuRef} style={{ position: "relative", display: "flex", alignItems: "center", gap: "8px" }}>
              {(fotoCustom || usuario.photoURL) && (
                <Link
                  to={`/perfil/${usuario.uid}`}
                  onClick={() => setMenuAberto(false)}
                  style={{ flexShrink: 0, lineHeight: 0 }}
                >
                  <img
                    src={fotoCustom || usuario.photoURL}
                    alt="perfil"
                    referrerPolicy="no-referrer"
                    style={{ width: "32px", height: "32px", borderRadius: "50%", display: "block", objectFit: "cover" }}
                  />
                </Link>
              )}
              <button
                onClick={() => setMenuAberto(prev => !prev)}
                title="Menu da conta"
                aria-expanded={menuAberto}
                aria-haspopup="true"
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  padding: "2px 4px",
                  display: "flex",
                  alignItems: "center",
                }}
              >
                <span className="header-user header-user-nome" style={{ color: "#F5C518", fontWeight: 700, display: "inline-block" }}>MENU</span>
                <span aria-hidden="true" style={{ color: "#F5C518", fontWeight: 700, fontSize: "11px", marginLeft: "5px", lineHeight: 1 }}>▾</span>
                {pendentesVisoes > 0 && (
                  <span title="Visões esperando aprovação" style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#e53e3e", marginLeft: "6px", display: "inline-block" }} />
                )}
              </button>

              {menuAberto && (
                <div style={{
                  position: "absolute",
                  top: "calc(100% + 10px)",
                  right: 0,
                  width: "200px",
                  background: "#fff",
                  border: "1px solid #e8e8e4",
                  borderRadius: "10px",
                  boxShadow: "0 8px 24px rgba(0,0,0,0.12)",
                  zIndex: 999,
                  overflow: "hidden",
                }}>
                  <Link to="/" onClick={() => setMenuAberto(false)} style={itemMenu}>
                    Início
                  </Link>
                  <Link to={`/perfil/${usuario.uid}`} onClick={() => setMenuAberto(false)} style={itemMenu}>
                    Meu Perfil
                  </Link>
                  <Link to="/comunidade" onClick={() => setMenuAberto(false)} style={itemMenu}>
                    Comunidade
                  </Link>
                  <Link to="/destaques" onClick={() => setMenuAberto(false)} style={itemMenu}>
                    Destaques
                  </Link>
                  <Link to="/ranking" onClick={() => setMenuAberto(false)} style={itemMenu}>
                    Top 20
                  </Link>
                  <Link to="/museu" onClick={() => setMenuAberto(false)} style={itemMenu}>
                    Museu
                  </Link>
                  <Link to="/teatros" onClick={() => setMenuAberto(false)} style={itemMenu}>
                    Teatros
                  </Link>
                  <Link to="/corrente" onClick={() => setMenuAberto(false)} style={itemMenu}>
                    Jogo
                  </Link>
                  <Link to="/sobre" onClick={() => setMenuAberto(false)} style={itemMenu}>
                    Sobre
                  </Link>
                  {ehAdmin(usuario) && (
                    <>
                      <Link to="/admin" onClick={() => setMenuAberto(false)} style={{ ...itemMenu, borderTop: "1px solid #e8e8e4" }}>
                        Admin
                      </Link>
                      <Link to="/admin-visoes" onClick={() => setMenuAberto(false)} style={itemMenu}>
                        Visões da plateia{pendentesVisoes > 0 ? ` (${pendentesVisoes})` : ""}
                      </Link>
                    </>
                  )}
                  <button
                    onClick={() => { setMenuAberto(false); sair() }}
                    style={{
                      ...itemMenu,
                      width: "100%",
                      textAlign: "left",
                      background: "none",
                      border: "none",
                      borderBottom: "none",
                      borderTop: "1px solid #e8e8e4",
                      marginTop: "6px",
                      cursor: "pointer",
                      color: "#c0392b",
                    }}
                  >
                    Sair
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button className="btn-login btn-login-responsivo" onClick={entrar}>
              <span className="btn-login-texto-completo">Entrar com Google</span>
              <span className="btn-login-texto-curto">Entrar</span>
            </button>
          )}
        </div>
      </header>
    </>
  )
}

export default Header
