// src/pages/Teatros.jsx
// Página Teatros, em três partes:
//   1. Palco: os teatros com mais musicais, para passar de lado, com três cartazes cada.
//   2. Convite para enviar a foto da visão do lugar, com fotos já aprovadas.
//   3. Todos os teatros, por cidade, com busca.
// Leituras: o índice da Home, os teatros do banco e uma por foto aprovada.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigationType } from "react-router-dom";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../firebase";
import { lerIndiceHome } from "../indiceHome";
import { teatros } from "../data/teatros";
import { carregarTeatros, useTeatros } from "../teatrosBanco";
import { milis, textoLugar, textoSetor } from "../visoesApi";

const MAX_PALCO = 15;            // teatros no palco, em cada aba
const VIZINHOS = 2;              // cartazes carregados de cada lado do teatro em foco
const MAX_FOTOS = 4;             // fotos da plateia no convite
const TEATROS_POR_CIDADE = 10;   // antes do "Mostrar todos"
const CIDADES_NO_INICIO = 8;     // antes do "Mostrar todas as cidades"
const VALIDADE_FOTOS = 5 * 60 * 1000; // relê as fotos do banco depois de 5 minutos
const CHAVE = "teatros-estado";

const ABAS = ["São Paulo", "Rio de Janeiro", "Outras cidades"];

// Para a busca: ignora acento e maiúscula.
const paraBusca = (s) =>
  (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

function abaDoTeatro(t) {
  const cidade = paraBusca(t.cidade).split(" - ")[0];
  return cidade === "sao paulo" ? 0 : cidade === "rio de janeiro" ? 1 : 2;
}

// Mesma lógica de Teatro.jsx: em quais teatros um musical passou, e quando.
function passagens(musical) {
  if (musical.teatros && musical.teatros.length > 0) return musical.teatros;
  return musical.teatro ? [{ ano: musical.ano || "", teatros: [musical.teatro] }] : [];
}

function textoAnos(anos) {
  if (anos.length === 0) return "";
  const de = Math.min(...anos);
  const ate = Math.max(...anos);
  return de === ate ? `, em ${de}` : `, de ${de} a ${ate}`;
}

// Miniatura -400.webp das capas do R2. Outras URLs passam sem alteração.
const miniatura = (url) => (url || "").replace(/-800\.webp$/, "-400.webp");

const linkEnviar = (t) => `/teatro/${t.id}?enviar=1`;

function lerEstado() {
  try { return JSON.parse(sessionStorage.getItem(CHAVE)) || {}; } catch { return {}; }
}

function guardarEstado(dados) {
  try { sessionStorage.setItem(CHAVE, JSON.stringify({ ...lerEstado(), ...dados })); } catch { /* sem armazenamento, começa do início */ }
}

// Fotos aprovadas, guardadas por alguns minutos para não reler a cada visita à página.
let fotosGuardadas = null;

async function lerFotos() {
  if (fotosGuardadas && Date.now() - fotosGuardadas.quando < VALIDADE_FOTOS) return fotosGuardadas.lista;
  const snap = await getDocs(query(collection(db, "visoes"), where("status", "==", "aprovado")));
  const lista = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => milis(b.criadoEm) - milis(a.criadoEm));
  fotosGuardadas = { quando: Date.now(), lista };
  return lista;
}

// As mais recentes, dando preferência a teatros diferentes.
function escolherFotos(lista) {
  const vistos = new Set();
  const primeiras = [];
  const outras = [];
  lista.forEach((v) => {
    if (vistos.has(v.teatroId)) outras.push(v);
    else { vistos.add(v.teatroId); primeiras.push(v); }
  });
  return [...primeiras, ...outras].slice(0, MAX_FOTOS);
}

const ESTILOS = `
.tt { font-family: var(--fonte-corpo); color: #1a1a1a; font-size: 17px; line-height: 1.5; }
.tt h1, .tt h2, .tt h3 { font-family: var(--fonte-titulo); font-weight: 600; line-height: 1.12; margin: 0; }
.tt p { margin: 0; }
.tt button, .tt input { font-family: inherit; }
.tt button { cursor: pointer; }
.tt a { text-decoration: none; }
.tt :focus-visible { outline: 3px solid #0a2c59; outline-offset: 3px; }
.tt-sala :focus-visible { outline-color: #fff; }
.tt-lim { max-width: 1100px; margin: 0 auto; padding: 0 20px; box-sizing: border-box; }

.tt-sala { background: radial-gradient(ellipse at 50% 38%, #2b7482, #0f4f5c 45%, #0a3944); color: #fff; padding: 18px 0 30px; min-height: 480px; overflow: hidden; }
.tt-topo { display: flex; flex-wrap: wrap; gap: 12px 24px; align-items: center; justify-content: space-between; }
.tt .tt-topo h1 { font-size: 32px; color: #fff; }
.tt-abas { display: flex; flex: 0 1 470px; background: rgba(0,0,0,.33); border-radius: 8px; padding: 4px; }
.tt-abas button { flex: 1 1 auto; min-height: 44px; border: 0; border-radius: 6px; background: none; color: #fff; font-size: 17px; font-weight: 600; line-height: 1.15; padding: 4px 8px; }
.tt-abas button[aria-pressed="true"] { background: #fff; color: #1a1a1a; }

.tt-palco { position: relative; }
.tt-trilho { position: relative; display: flex; gap: 14px; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; padding: 20px max(20px, calc(50% - 230px)) 30px; }
.tt-trilho::-webkit-scrollbar { display: none; }
.tt-cartazes { flex: 0 0 min(100%, 460px); height: clamp(230px, 35vh, 400px); position: relative; scroll-snap-align: center; transform: scale(.84); opacity: .4; transition: transform .35s, opacity .35s; }
.tt-cartazes.foco { transform: none; opacity: 1; }
.tt-capa { position: absolute; bottom: 0; height: 78%; aspect-ratio: 2 / 3; border-radius: 8px; overflow: hidden; background: #0a2c59; box-shadow: 0 14px 30px rgba(0,0,0,.55); filter: brightness(.62); display: flex; align-items: center; justify-content: center; text-align: center; color: #fff; font-size: 17px; line-height: 1.25; }
.tt-capa img { width: 100%; height: 100%; object-fit: cover; display: block; }
.tt-capa span { padding: 10px; }
.tt-capa.esq { left: 4%; }
.tt-capa.dir { right: 4%; }
.tt-capa.meio { height: 100%; left: 50%; transform: translateX(-50%); filter: none; }
.tt-seta { position: absolute; bottom: 115px; z-index: 2; width: 48px; height: 48px; border: 0; border-radius: 50%; background: rgba(0,0,0,.73); color: #fff; font-size: 28px; line-height: 1; padding: 0; }
.tt-seta:disabled { visibility: hidden; }

.tt-info { text-align: center; }
.tt .tt-info h2 { font-size: clamp(30px, 8vw, 38px); color: #fff; margin-bottom: 6px; text-wrap: balance; }
.tt .tt-info p { font-size: 18px; max-width: 640px; margin: 0 auto; text-wrap: balance; }
.tt .tt-info .tt-status { font-family: var(--fonte-titulo); font-weight: 500; font-size: 22px; line-height: 1.25; margin: 10px auto 14px; }
.tt-acoes { display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; }
.tt-acoes a { flex: 0 1 270px; box-sizing: border-box; min-height: 50px; display: flex; align-items: center; justify-content: center; border-radius: 8px; padding: 8px 20px; font-size: 18px; font-weight: 700; }
.tt-acoes .tt-amarelo { background: #F5C518; color: #1a1a1a; }
.tt-acoes .tt-vazado { border: 2px solid rgba(255,255,255,.6); color: #fff; }

.tt-convite { background: #F5C518; padding: clamp(36px, 6vw, 64px) 0; }
.tt-convite .tt-lim { display: grid; gap: 32px; align-items: center; }
.tt-convite .tt-lim > * { min-width: 0; }
.tt .tt-convite h2 { font-size: clamp(36px, 9vw, 52px); color: #1a1a1a; }
.tt .tt-convite p { font-size: 19px; margin: 12px 0 18px; max-width: 34em; }
.tt-preto { background: #1a1a1a; color: #fff; border: 0; border-radius: 8px; min-height: 56px; width: 100%; max-width: 340px; padding: 10px 26px; font-size: 19px; font-weight: 700; }
.tt .tt-convite .tt-regra { font-size: 17px; margin: 14px 0 0; }
.tt-visao { margin: 0; background: #1a1a1a; color: #fff; border-radius: 10px; overflow: hidden; }
.tt-visao > img { display: block; width: 100%; aspect-ratio: 4 / 2.75; object-fit: cover; }
.tt-visao figcaption { padding: 14px 18px 16px; }
.tt-visao b { display: block; font-family: var(--fonte-titulo); font-weight: 600; font-size: 25px; line-height: 1.2; color: #F5C518; }
.tt-visao a { color: #fff; font-weight: 700; text-decoration: underline; }
.tt-trocas { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-top: 12px; }
.tt-trocas button { padding: 0; border: 4px solid transparent; border-radius: 8px; overflow: hidden; background: none; opacity: .65; }
.tt-trocas button[aria-pressed="true"] { border-color: #1a1a1a; opacity: 1; }
.tt-trocas img { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; }
@media (min-width: 800px) {
  .tt-convite.com-foto .tt-lim { grid-template-columns: 1fr 1.1fr; gap: 56px; }
}

.tt-lista { padding-top: clamp(36px, 6vw, 60px); padding-bottom: 70px; }
.tt .tt-lista h2 { font-size: 34px; color: #0a2c59; margin-bottom: 16px; }
.tt .tt-lista h3 { font-size: 25px; color: #0a2c59; margin: 28px 0 6px; }
.tt-campo { width: 100%; box-sizing: border-box; min-height: 52px; border: 2px solid #0a2c59; border-radius: 8px; background: #fff; color: #1a1a1a; padding: 8px 14px; font-size: 18px; }
.tt-so { display: flex; gap: 10px; align-items: center; min-height: 48px; font-size: 18px; cursor: pointer; }
.tt-so input { width: 22px; height: 22px; accent-color: #0a2c59; flex: none; }
.tt-itens { display: grid; column-gap: 40px; }
.tt-item { display: flex; align-items: center; gap: 14px; border-bottom: 1px solid #d9cfc2; padding: 12px 0; min-width: 0; }
.tt-item .tt-nome { flex: 1; min-width: 0; color: #555; }
.tt-item b { display: block; font-size: 19px; line-height: 1.25; color: #1a1a1a; }
.tt-selo { flex: none; border-radius: 8px; padding: 9px 12px; font-weight: 700; background: #F5C518; color: #1a1a1a; }
.tt-selo.tem { background: #0f4f5c; color: #fff; }
.tt-mais { background: none; border: 2px solid #0a2c59; border-radius: 8px; color: #0a2c59; min-height: 48px; padding: 8px 18px; margin-top: 16px; font-size: 17px; font-weight: 700; }
@media (min-width: 800px) { .tt-itens { grid-template-columns: repeat(2, minmax(0, 1fr)); } }

.tt-janela { border: 0; border-radius: 14px; padding: 24px 20px; box-sizing: border-box; width: min(480px, calc(100% - 32px)); max-height: 86vh; margin: auto; background: #fff; color: #1a1a1a; }
.tt-janela::backdrop { background: rgba(0,0,0,.65); }
.tt .tt-janela h2 { font-size: 28px; color: #0a2c59; margin-bottom: 14px; }
.tt-opcoes { max-height: 44vh; overflow-y: auto; margin: 8px 0 14px; }
.tt-opcoes a { display: block; border-bottom: 1px solid #ddd; padding: 11px 4px; color: #555; }
.tt-opcoes b { display: block; color: #1a1a1a; font-size: 18px; }
.tt .tt-opcoes p { padding: 12px 4px; }
.tt-fechar { background: #eee; border: 0; border-radius: 8px; min-height: 48px; padding: 0 20px; font-size: 17px; font-weight: 700; color: #1a1a1a; }

@media (prefers-reduced-motion: reduce) { .tt-cartazes { transition: none; } }
`;

function Capa({ musical, lugar, carregar }) {
  const [falhou, setFalhou] = useState(false);
  const url = lugar === "meio" ? musical.capa : miniatura(musical.capa);
  return (
    <div className={`tt-capa ${lugar}`}>
      {carregar && (falhou
        ? <span>{musical.titulo}</span>
        : <img src={url} alt={`Cartaz de ${musical.titulo}`} draggable={false} onError={() => setFalhou(true)} />)}
    </div>
  );
}

function Palco({ lista, dados, fotosPorTeatro, inicio, onFoco }) {
  const trilho = useRef(null);
  const [foco, setFoco] = useState(() => Math.min(inicio, lista.length - 1));

  const posicaoDe = useCallback((i) => {
    const el = trilho.current;
    const alvo = el?.children[i];
    return alvo ? alvo.offsetLeft - (el.clientWidth - alvo.offsetWidth) / 2 : 0;
  }, []);

  // Abre no teatro em que a pessoa estava, e mantém o centro ao girar o celular.
  const focoRef = useRef(foco);
  useLayoutEffect(() => {
    const centralizar = () => { trilho.current.scrollLeft = posicaoDe(focoRef.current); };
    centralizar();
    window.addEventListener("resize", centralizar);
    return () => window.removeEventListener("resize", centralizar);
  }, [posicaoDe]);

  function irPara(i) {
    if (i < 0 || i >= lista.length) return;
    const semMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    trilho.current.scrollTo({ left: posicaoDe(i), behavior: semMovimento ? "auto" : "smooth" });
  }

  function aoRolar() {
    const el = trilho.current;
    const meio = el.scrollLeft + el.clientWidth / 2;
    let perto = 0;
    let menor = Infinity;
    [...el.children].forEach((f, i) => {
      const d = Math.abs(f.offsetLeft + f.offsetWidth / 2 - meio);
      if (d < menor) { menor = d; perto = i; }
    });
    if (perto !== focoRef.current) {
      focoRef.current = perto;
      setFoco(perto);
      onFoco(perto);
    }
  }

  function aoTeclar(e) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    irPara(foco + (e.key === "ArrowRight" ? 1 : -1));
  }

  const t = lista[foco];
  const d = dados[t.id];
  const fotos = fotosPorTeatro ? fotosPorTeatro[t.id] || 0 : null;

  return (
    <>
      <div className="tt-palco">
        <div ref={trilho} className="tt-trilho" tabIndex={0} role="group"
          aria-label="Teatros, use as setas para passar" onScroll={aoRolar} onKeyDown={aoTeclar}>
          {lista.map((item, i) => {
            // O mais visto fica na frente, no meio
            const [meio, esq, dir] = dados[item.id].cartazes;
            const carregar = Math.abs(i - foco) <= VIZINHOS;
            return (
              <div key={item.id} className={`tt-cartazes${i === foco ? " foco" : ""}`}
                style={{ cursor: i === foco ? "default" : "pointer" }}
                onClick={() => { if (i !== foco) irPara(i); }}>
                {esq && <Capa musical={esq} lugar="esq" carregar={carregar} />}
                {dir && <Capa musical={dir} lugar="dir" carregar={carregar} />}
                {meio && <Capa musical={meio} lugar="meio" carregar={carregar} />}
              </div>
            );
          })}
        </div>
        <button type="button" className="tt-seta" style={{ left: 10 }} aria-label="Teatro anterior"
          disabled={foco === 0} onClick={() => irPara(foco - 1)}>‹</button>
        <button type="button" className="tt-seta" style={{ right: 10 }} aria-label="Próximo teatro"
          disabled={foco === lista.length - 1} onClick={() => irPara(foco + 1)}>›</button>
      </div>

      <div className="tt-info tt-lim">
        <div aria-live="polite">
          <h2>{t.nomeOficial}</h2>
          <p>{plural(d.total, "musical", "musicais")}{textoAnos(d.anos)}</p>
          <p>{[t.bairro, t.cidade].filter(Boolean).join(", ")}</p>
          {t.aliases.length > 0 && <p>Outros nomes: {t.aliases.slice(0, 3).join(", ")}</p>}
          <p className="tt-status">
            {fotos === null
              ? "\u00a0"
              : fotos > 0
                ? plural(fotos, "foto da plateia", "fotos da plateia")
                : "Ninguém mostrou a vista daqui ainda. Seja a primeira pessoa."}
          </p>
        </div>
        <div className="tt-acoes">
          <Link className="tt-amarelo" to={linkEnviar(t)}>Enviar foto do meu lugar</Link>
          <Link className="tt-vazado" to={`/teatro/${t.id}`}>Ver o teatro</Link>
        </div>
      </div>
    </>
  );
}

function Convite({ fotos, onEscolher }) {
  const [qual, setQual] = useState(0);
  const v = fotos[qual];
  const t = v && teatros.find((x) => x.id === v.teatroId);
  const lugar = v ? textoLugar(v) : "";
  const setor = v ? textoSetor(v) : "";

  return (
    <section className={`tt-convite${v ? " com-foto" : ""}`}>
      <div className="tt-lim">
        <div>
          <h2>Como é a vista do seu lugar?</h2>
          <p>Foi ao teatro? Mande a foto do palco vista da sua poltrona. Ela ajuda quem está escolhendo onde sentar.</p>
          <button type="button" className="tt-preto" onClick={onEscolher}>Enviar minha foto</button>
          <p className="tt-regra">Vale antes do espetáculo ou no intervalo, sem zoom e sem mostrar o rosto de ninguém.</p>
        </div>
        {v && (
          <div>
            <figure className="tt-visao">
              <img src={v.fotoGrande || v.fotoPequena} alt={`Palco visto de ${[setor, lugar].filter(Boolean).join(", ")}`} />
              <figcaption>
                <b>{lugar || setor}</b>
                {lugar && setor && <div>{setor}</div>}
                <div>
                  <Link to={`/teatro/${v.teatroId}`}>{t ? t.nomeOficial : v.teatroNome}</Link>
                  {v.musicalTitulo ? `, em ${v.musicalTitulo}` : ""}
                </div>
                {v.userNome && <div>Foto de {v.userNome}</div>}
              </figcaption>
            </figure>
            {fotos.length > 1 && (
              <div className="tt-trocas">
                {fotos.map((f, i) => (
                  <button type="button" key={f.id} aria-pressed={i === qual} aria-label={`Ver foto ${i + 1}`} onClick={() => setQual(i)}>
                    <img src={f.fotoPequena || f.fotoGrande} alt="" loading="lazy" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

// "Em qual teatro você sentou?"
function EscolherTeatro({ ordenados, onFechar }) {
  const janela = useRef(null);
  const [texto, setTexto] = useState("");

  useEffect(() => {
    const el = janela.current;
    if (!el.open) el.showModal();
    return () => el.close();
  }, []);

  const termo = paraBusca(texto);
  const achados = ordenados.filter((t) => combina(t, termo)).slice(0, 30);

  return (
    <dialog ref={janela} className="tt-janela" aria-labelledby="tt-janela-titulo"
      onCancel={(e) => { e.preventDefault(); onFechar(); }}
      onClick={(e) => { if (e.target === janela.current) onFechar(); }}>
      <h2 id="tt-janela-titulo">Em qual teatro você sentou?</h2>
      <input className="tt-campo" type="search" value={texto} onChange={(e) => setTexto(e.target.value)}
        placeholder="Nome do teatro ou cidade" aria-label="Nome do teatro ou cidade" />
      <div className="tt-opcoes">
        {achados.map((t) => (
          <Link key={t.id} to={linkEnviar(t)}><b>{t.nomeOficial}</b>{t.cidade}</Link>
        ))}
        {achados.length === 0 && <p>Nenhum teatro com esse nome.</p>}
      </div>
      <button type="button" className="tt-fechar" onClick={onFechar}>Fechar</button>
    </dialog>
  );
}

const combina = (t, termo) =>
  !termo || [t.nomeOficial, ...t.aliases, t.bairro, t.cidade].some((c) => paraBusca(c).includes(termo));

export default function Teatros() {
  const { versao } = useTeatros();
  const navegacao = useNavigationType();
  const [guardado] = useState(lerEstado);
  const voltou = navegacao === "POP";

  const [itens, setItens] = useState(null);     // null = carregando
  const [erro, setErro] = useState(false);
  const [fotos, setFotos] = useState(null);     // null = carregando ou falhou
  const [aba, setAba] = useState(guardado.aba || 0);
  const [busca, setBusca] = useState((voltou && guardado.busca) || "");
  const [soFotos, setSoFotos] = useState(!!(voltou && guardado.soFotos));
  const [abertas, setAbertas] = useState((voltou && guardado.abertas) || []);
  const [todasCidades, setTodasCidades] = useState(!!(voltou && guardado.todasCidades));
  const [escolhendo, setEscolhendo] = useState(false);

  useEffect(() => {
    document.title = "Teatros | MCDb";
    let ativo = true;
    Promise.all([lerIndiceHome().catch(() => null), carregarTeatros()]).then(([indice]) => {
      if (!ativo) return;
      if (!indice) setErro(true);
      setItens(indice ? indice.itens : []);
    });
    lerFotos()
      .then((lista) => { if (ativo) setFotos(lista); })
      .catch((e) => console.error("Erro ao carregar as fotos da plateia:", e));
    return () => {
      ativo = false;
      document.title = "MCDb — Musical Cast Database";
    };
  }, []);

  // id do teatro -> { total, anos, cartazes }
  const dados = useMemo(() => {
    const idPorNome = new Map();
    const mapa = {};
    teatros.forEach((t) => {
      mapa[t.id] = { total: 0, anos: [], musicais: [] };
      [t.nomeOficial, ...t.aliases].forEach((n) => {
        if (n) idPorNome.set(n.trim().toLowerCase(), t.id);
      });
    });
    (itens || []).forEach((m) => {
      const contados = new Set();
      passagens(m).forEach((p) => {
        (p.teatros || []).forEach((nome) => {
          const id = idPorNome.get((nome || "").trim().toLowerCase());
          if (!id) return;
          (String(p.ano || "").match(/\d{4}/g) || []).forEach((a) => mapa[id].anos.push(Number(a)));
          if (contados.has(id)) return;
          contados.add(id);
          mapa[id].total++;
          if (m.capa) mapa[id].musicais.push(m);
        });
      });
    });
    // Os três musicais mais vistos pelo público (campo popularidade, só "Já vi")
    Object.values(mapa).forEach((d) => {
      d.cartazes = d.musicais.sort((a, b) => (b.popularidade || 0) - (a.popularidade || 0)).slice(0, 3);
    });
    return mapa;
    // versao: o array "teatros" é alterado no lugar quando o banco carrega
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itens, versao]);

  const ordenados = useMemo(
    () => teatros.slice().sort((a, b) =>
      (dados[b.id]?.total || 0) - (dados[a.id]?.total || 0) || a.nomeOficial.localeCompare(b.nomeOficial, "pt-BR")),
    [dados]
  );

  const noPalco = useMemo(
    () => ordenados.filter((t) => abaDoTeatro(t) === aba && dados[t.id]?.cartazes.length > 0).slice(0, MAX_PALCO),
    [ordenados, dados, aba]
  );

  const fotosPorTeatro = useMemo(() => {
    if (!fotos) return null;
    const total = {};
    fotos.forEach((v) => { total[v.teatroId] = (total[v.teatroId] || 0) + 1; });
    return total;
  }, [fotos]);

  const fotosConvite = useMemo(() => escolherFotos(fotos || []), [fotos]);

  const termo = paraBusca(busca);
  const filtrando = !!termo || soFotos;
  const grupos = useMemo(() => {
    const porCidade = new Map();
    ordenados.forEach((t) => {
      if (!combina(t, termo) || (soFotos && !fotosPorTeatro?.[t.id])) return;
      const cidade = t.cidade || "Outras cidades";
      if (!porCidade.has(cidade)) porCidade.set(cidade, []);
      porCidade.get(cidade).push(t);
    });
    // Cidades com mais teatros primeiro (São Paulo e Rio no topo)
    return [...porCidade.entries()]
      .map(([cidade, lista]) => ({ cidade, lista }))
      .sort((a, b) => b.lista.length - a.lista.length || a.cidade.localeCompare(b.cidade, "pt-BR"));
  }, [ordenados, termo, soFotos, fotosPorTeatro]);

  // Guarda onde a pessoa estava, para o botão Voltar do navegador
  useEffect(() => {
    guardarEstado({ aba, busca, soFotos, abertas, todasCidades });
  }, [aba, busca, soFotos, abertas, todasCidades]);

  const guardarAltura = () => guardarEstado({ altura: window.scrollY });

  // As fotos também mudam a altura da página, então espera por elas (ou no máximo 1,5 s)
  const alturaPendente = useRef(voltou ? guardado.altura || 0 : 0);
  useEffect(() => {
    if (!alturaPendente.current || !itens) return;
    const voltar = () => {
      window.scrollTo(0, alturaPendente.current);
      alturaPendente.current = 0;
    };
    const espera = setTimeout(voltar, fotos ? 0 : 1500);
    return () => clearTimeout(espera);
  }, [itens, fotos]);

  function trocarAba(i) {
    guardarEstado({ foco: 0 });
    setAba(i);
  }

  const cidadesVisiveis = filtrando || todasCidades ? grupos : grupos.slice(0, CIDADES_NO_INICIO);

  return (
    <main className="tt" onClickCapture={guardarAltura}
      style={{ maxWidth: "none", width: "100%", margin: 0, padding: 0, minHeight: "60vh" }}>
      <style>{ESTILOS}</style>

      <section className="tt-sala" aria-label="Teatros em destaque">
        <div className="tt-lim tt-topo">
          <h1>Teatros</h1>
          <div className="tt-abas" role="group" aria-label="Cidade">
            {ABAS.map((nome, i) => (
              <button type="button" key={nome} aria-pressed={i === aba} onClick={() => trocarAba(i)}>{nome}</button>
            ))}
          </div>
        </div>
        {noPalco.length > 0 ? (
          <Palco key={`${aba}-${versao}`} lista={noPalco} dados={dados} fotosPorTeatro={fotosPorTeatro}
            inicio={aba === (guardado.aba || 0) ? lerEstado().foco || 0 : 0}
            onFoco={(foco) => guardarEstado({ foco })} />
        ) : (
          <p className="tt-lim" style={{ padding: "150px 20px", textAlign: "center", fontSize: 18 }}>
            {itens === null
              ? "Carregando os teatros..."
              : erro
                ? "Não foi possível carregar os musicais. Recarregue a página para tentar de novo."
                : "Nenhum teatro por aqui ainda."}
          </p>
        )}
      </section>

      <Convite fotos={fotosConvite} onEscolher={() => setEscolhendo(true)} />

      <section className="tt-lista tt-lim">
        <h2>Todos os teatros</h2>
        <input className="tt-campo" type="search" value={busca} onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar teatro, bairro ou cidade" aria-label="Buscar teatro, bairro ou cidade" />
        <label className="tt-so">
          <input type="checkbox" checked={soFotos} onChange={(e) => setSoFotos(e.target.checked)} />
          Só os que já têm foto da plateia
        </label>

        {grupos.length === 0 && <p style={{ marginTop: 20 }}>Nenhum teatro encontrado.</p>}

        {cidadesVisiveis.map(({ cidade, lista }) => {
          const aberta = filtrando || abertas.includes(cidade) || lista.length <= TEATROS_POR_CIDADE;
          return (
            <div key={cidade}>
              <h3>{cidade}</h3>
              <div className="tt-itens">
                {(aberta ? lista : lista.slice(0, TEATROS_POR_CIDADE)).map((t) => {
                  const total = dados[t.id]?.total || 0;
                  const n = fotosPorTeatro?.[t.id] || 0;
                  return (
                    <div key={t.id} className="tt-item">
                      <Link className="tt-nome" to={`/teatro/${t.id}`}>
                        <b>{t.nomeOficial}</b>
                        {[t.bairro, itens && plural(total, "musical", "musicais")].filter(Boolean).join(", ")}
                      </Link>
                      {n > 0
                        ? <Link className="tt-selo tem" to={`/teatro/${t.id}`}>{plural(n, "foto", "fotos")}</Link>
                        : <Link className="tt-selo" to={linkEnviar(t)}>Enviar foto</Link>}
                    </div>
                  );
                })}
              </div>
              {!aberta && (
                <button type="button" className="tt-mais" onClick={() => setAbertas([...abertas, cidade])}>
                  Mostrar os {lista.length} teatros
                </button>
              )}
            </div>
          );
        })}

        {cidadesVisiveis.length < grupos.length && (
          <div style={{ marginTop: 28 }}>
            <button type="button" className="tt-mais" onClick={() => setTodasCidades(true)}>
              Mostrar todas as {grupos.length} cidades
            </button>
          </div>
        )}
      </section>

      {escolhendo && <EscolherTeatro ordenados={ordenados} onFechar={() => setEscolhendo(false)} />}
    </main>
  );
}
