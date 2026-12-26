// src/pages/Teatro.jsx
import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { lerIndiceHome } from "../indiceHome";
import { teatros, encontrarTeatroPorNome } from "../data/teatros";
import VisaoPlateia from "../components/VisaoPlateia";
import { useTeatros } from "../teatrosBanco";

export default function Teatro() {
  const { id } = useParams();
  const { carregado } = useTeatros();
  const teatro = teatros.find((t) => t.id === id);

  const [musicais, setMusicais] = useState([]);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    if (teatro) {
      document.title = `${teatro.nomeOficial} | MCDb`
      return () => { document.title = "MCDb — Musical Cast Database" }
    }
  }, [teatro])

  useEffect(() => {
    if (!teatro || !carregado) return;

    function anosNesteTeatro(musical, nomesDoTeatro) {
      const fonte = (musical.teatros && musical.teatros.length > 0)
        ? musical.teatros
        : musical.teatro
          ? [{ ano: musical.ano || "", teatros: [musical.teatro] }]
          : []
      const anos = []
      fonte.forEach((item) => {
        const bateu = item.teatros.some((t) => nomesDoTeatro.includes((t || "").trim().toLowerCase()))
        if (bateu && item.ano) anos.push(item.ano)
      })
      return [...new Set(anos)]
    }

    async function buscarMusicais() {
      setCarregando(true);
      // Lê o índice pré-pronto (1 leitura) em vez da coleção musicais inteira
      const indice = await lerIndiceHome();
      const todos = indice ? indice.itens : [];

      const nomesDoTeatro = [teatro.nomeOficial, ...teatro.aliases].map((n) =>
        n.trim().toLowerCase()
      );

      const filtrados = todos
        .map((m) => ({ ...m, anosNesteTeatro: anosNesteTeatro(m, nomesDoTeatro) }))
        .filter((m) => m.anosNesteTeatro.length > 0)
        .sort((a, b) => (a.anosNesteTeatro[0] || "").localeCompare(b.anosNesteTeatro[0] || ""));

      setMusicais(filtrados);
      setCarregando(false);
    }

    buscarMusicais();
  }, [teatro, carregado]);

  if (!teatro && !carregado) {
    return <p style={{ maxWidth: 900, margin: "40px auto", padding: "0 20px", color: "#888" }}>Carregando...</p>;
  }

  // Teatro não cadastrado
  if (!teatro) {
    return (
      <div style={{ maxWidth: 800, margin: "60px auto", padding: "0 20px", textAlign: "center" }}>
        <h2 style={{ fontFamily: "var(--fonte-titulo)", color: "#0a2c59" }}>
          Teatro não encontrado
        </h2>
        <p style={{ color: "#ccc" }}>
          Este teatro ainda não está cadastrado na base de dados.
        </p>
        <Link to="/" style={{ color: "#0a2c59" }}>← Voltar para a Home</Link>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 900, margin: "40px auto", padding: "0 20px" }}>

      {/* Cabeçalho do teatro */}
      <div style={{ marginBottom: 32 }}>
        <Link
          to="/"
          style={{ color: "#0a2c59", fontSize: 14, textDecoration: "none" }}
        >
          ← Voltar para a Home
        </Link>
        <h1
          style={{
            fontFamily: "var(--fonte-titulo)",
            fontSize: 32,
            color: "#0a2c59",
            margin: "12px 0 4px",
          }}
        >
          {teatro.nomeOficial}
        </h1>

        {/* Info do teatro */}
        <div style={{ color: "#555", fontSize: 17, lineHeight: 1.7 }}>
          {teatro.endereco && <div>📍 {teatro.endereco}</div>}
          <div>{[teatro.bairro, teatro.cidade].filter(Boolean).join(" · ")}</div>
          {teatro.aliases.length > 0 && (
            <div style={{ marginTop: 6, fontSize: 13, color: "#888" }}>
              Outros nomes deste teatro:{" "}
              {teatro.aliases.join(", ")}
            </div>
          )}
        </div>
      </div>

      {/* Visão da plateia (fotos do público) */}
      <VisaoPlateia key={teatro.id} teatro={teatro} musicais={musicais} />

      {/* Lista de musicais */}
      <h2
        style={{
          fontFamily: "var(--fonte-titulo)",
          fontSize: 24,
          color: "#0a2c59",
          borderBottom: "1px solid #e8e8e4",
          paddingBottom: 10,
          marginBottom: 20,
        }}
      >
        Musicais neste teatro
      </h2>

      {carregando ? (
        <p style={{ color: "#aaa" }}>Carregando...</p>
      ) : musicais.length === 0 ? (
        <p style={{ color: "#aaa" }}>
          Nenhum musical cadastrado para este teatro ainda.
        </p>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
            gap: 16,
          }}
        >
          {musicais.map((musical) => {

            return (
              <Link
                key={musical.id}
                to={`/musical/${musical.id}`}
                style={{ textDecoration: "none", color: "inherit" }}
              >
                <div
                  style={{
                    borderRadius: 6,
                    overflow: "hidden",
                  }}
                >
                  {/* Capa */}
                  {musical.capa ? (
                    <img
                      src={musical.capa}
                      alt={musical.titulo}
                      style={{
                        width: "100%",
                        aspectRatio: "2/3",
                        objectFit: "cover",
                        display: "block",
                        borderRadius: 6,
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: "100%",
                        aspectRatio: "2/3",
                        background: "#0a2c59",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#b8960a",
                        fontSize: 12,
                        borderRadius: 6,
                      }}
                    >
                      sem capa
                    </div>
                  )}

                  {/* Info */}
                  <div style={{ padding: "10px 2px 12px" }}>
                    <div
                      style={{
                        color: "#1a1a1a",
                        fontWeight: 600,
                        fontSize: 13,
                        lineHeight: 1.3,
                        marginBottom: 4,
                      }}
                    >
                      {musical.titulo}
                    </div>
                    <div style={{ color: "#888", fontSize: 12 }}>
                      {musical.anosNesteTeatro.join(", ") || "—"}
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
