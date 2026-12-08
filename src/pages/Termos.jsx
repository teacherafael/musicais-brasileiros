import { useNavigate } from "react-router-dom"

function Termos() {
  const navigate = useNavigate()

  return (
    <main>
      <button className="voltar" onClick={() => navigate("/")}>← Voltar</button>
      <p className="section-label">MCDb — Musical Cast Database</p>
      <h1 className="page-title">Termos de Uso</h1>
      <p style={{ fontSize: "13px", color: "#888", marginBottom: "32px" }}>Última atualização: 8 de dezembro de 2026</p>

      <p style={{ fontSize: "15px", color: "#444", lineHeight: "1.75", marginBottom: "24px" }}>
        Ao acessar ou utilizar o MCDb (Musical Cast Database), disponível em mcdb.musicalcast.com.br, você concorda com estes Termos de Uso e com a nossa Política de Privacidade, disponível no rodapé do site. Caso não concorde com qualquer parte destes termos, pedimos que não utilize a plataforma.
      </p>

      {[
        {
          titulo: "1. Sobre a plataforma",
          texto: "O MCDb é um acervo independente de musicais brasileiros, criado e mantido por Rafael Luiz Nogueira, criador do podcast Musical Cast. Seu objetivo é reunir informações sobre produções de teatro musical do Brasil e permitir que usuários cadastrados acompanhem, organizem e avaliem os espetáculos que assistiram. O MCDb não possui vínculo comercial, editorial ou contratual com as produções, produtoras, teatros, elencos ou profissionais listados em seu banco de dados. A presença de um musical no MCDb não implica endosso, parceria ou relação comercial com seus criadores."
        },
        {
          titulo: "2. Critérios de inclusão no banco de dados",
          texto: "O MCDb cataloga exclusivamente produções teatrais profissionais. Para musicais de origem estrangeira, é exigido que a montagem tenha sido realizada com os devidos direitos de produção adquiridos. Produções amadoras, montagens não licenciadas e apresentações escolares ou universitárias não são elegíveis para inclusão, independentemente de terem sido realizadas publicamente."
        },
        {
          titulo: "3. Informações sobre os musicais",
          texto: "As fichas técnicas, equipes criativas, elencos, teatros e demais dados do MCDb são reunidos a partir de programas de espetáculos, materiais de imprensa, livros, sites oficiais e outras fontes, indicadas sempre que disponíveis. Apesar do cuidado com a pesquisa, a plataforma não garante a exatidão ou a completude dos dados. Caso identifique alguma imprecisão, utilize a opção de reportar erro disponível em cada página de musical."
        },
        {
          titulo: "4. Propriedade do conteúdo",
          texto: "O MCDb é fruto de pesquisa, curadoria e redação próprias. São protegidos pela Lei de Direitos Autorais (Lei nº 9.610/1998) e pertencem ao MCDb: a base de dados como um todo, incluindo a seleção dos musicais, a organização, a estrutura e a forma de apresentação das informações; os textos escritos pelo MCDb, como sinopses, curiosidades e descrições; as fotografias e imagens produzidas ou tratadas pelo MCDb, salvo quando o crédito indicar outro autor; e a marca MCDb, o nome Musical Cast, a identidade visual, o design e o código da plataforma. Informações factuais isoladas, como a data de estreia de um espetáculo, não pertencem a ninguém: o que é protegido é o conjunto, ou seja, a compilação, a organização e os textos que o MCDb criou a partir dessas informações. Fotos e materiais de terceiros exibidos na plataforma continuam pertencendo aos seus autores, indicados nos créditos."
        },
        {
          titulo: "5. Uso permitido",
          texto: "Você pode consultar o MCDb para uso pessoal e não comercial, compartilhar links das páginas da plataforma e citar trechos curtos do conteúdo em matérias, trabalhos acadêmicos, posts e vídeos, desde que indique o MCDb como fonte, com link para a página consultada. Buscadores, como o Google, podem indexar as páginas da plataforma normalmente."
        },
        {
          titulo: "6. Uso proibido",
          texto: "Sem autorização prévia e por escrito do MCDb, é proibido: reproduzir, copiar ou republicar a base de dados, no todo ou em parte substancial, por qualquer meio; usar robôs, scrapers, crawlers, scripts ou qualquer ferramenta automatizada para extrair conteúdo da plataforma; acessar o banco de dados do MCDb por fora da interface do site, inclusive por chamadas diretas à API ou ao Firebase; usar o conteúdo do MCDb para criar ou alimentar outro site, aplicativo, base de dados ou produto, comercial ou não; usar o conteúdo do MCDb para treinar, ajustar ou alimentar modelos de inteligência artificial; contornar, desativar ou interferir em medidas técnicas de proteção da plataforma; e vender, licenciar ou distribuir qualquer parte do conteúdo. A violação destas regras pode configurar violação de direito autoral (Lei nº 9.610/1998) e concorrência desleal (Lei nº 9.279/1996), sujeitas a medidas judiciais e a indenização. Para pedir autorização de uso, escreva para musicalcastbr@gmail.com."
        },
        {
          titulo: "7. Cadastro de usuário",
          texto: "Para avaliar musicais e utilizar as listas pessoais, o usuário deve entrar com uma conta Google e é responsável pelo que for feito com a sua conta no MCDb. É proibido se passar por terceiros ou utilizar a plataforma para finalidades ilegais. O usuário pode excluir sua conta a qualquer momento pela sua página de perfil."
        },
        {
          titulo: "8. Avaliações e conteúdo dos usuários",
          texto: "As notas em estrelas são sempre privadas: nenhum outro usuário vê a nota que você atribuiu a um musical, e elas são usadas apenas de forma agregada, para compor a média e o ranking. As recomendações podem ser públicas ou privadas, conforme a configuração escolhida no seu perfil. Notas, recomendações, listas, mini-bio, links e fotos de perfil continuam sendo de autoria de quem os criou e não refletem a opinião ou a posição oficial do MCDb. Ao publicar conteúdo na plataforma, o usuário concede ao MCDb licença não exclusiva e gratuita para exibi-lo dentro da plataforma, enquanto sua conta existir. O usuário concorda em não publicar conteúdo que contenha ataques pessoais, assédio ou discurso de ódio contra artistas, profissionais ou outros usuários; que constitua spam ou publicidade não autorizada; ou que viole direitos de terceiros, incluindo direitos autorais e de imagem."
        },
        {
          titulo: "9. Moderação de conteúdo",
          texto: "O MCDb se reserva o direito de moderar, ocultar ou remover qualquer conteúdo publicado por usuários que viole estes Termos de Uso, bem como de restringir funções, suspender ou encerrar as contas responsáveis, sem necessidade de aviso prévio ou justificativa detalhada. A moderação é exercida com base nas diretrizes da plataforma e não implica responsabilidade pelo conteúdo publicado pelos usuários."
        },
        {
          titulo: "10. Limitação de responsabilidade",
          texto: "O MCDb é disponibilizado \"no estado em que se encontra\", sem garantias de disponibilidade contínua, precisão das informações ou adequação a finalidades específicas. A plataforma não se responsabiliza por danos diretos ou indiretos decorrentes do uso ou da impossibilidade de uso do serviço, por decisões tomadas com base nas informações do acervo, pelo conteúdo de sites externos para os quais aponta links, nem por eventuais prejuízos a produções ou profissionais em decorrência de conteúdo publicado por usuários."
        },
        {
          titulo: "11. Privacidade",
          texto: "O tratamento dos seus dados pessoais segue a Política de Privacidade do MCDb, disponível no rodapé do site, e a Lei Geral de Proteção de Dados Pessoais (Lei nº 13.709/2018)."
        },
        {
          titulo: "12. Alterações nos Termos",
          texto: "O MCDb pode atualizar estes Termos de Uso a qualquer momento. A data da última atualização consta no topo desta página, e as alterações entram em vigor na data de publicação. O uso continuado da plataforma após a publicação de uma nova versão implica a aceitação dos termos atualizados."
        },
        {
          titulo: "13. Lei aplicável e foro",
          texto: "Estes Termos de Uso são regidos pelas leis brasileiras. Fica eleito o foro da comarca de São Paulo/SP para resolver qualquer questão relacionada a eles, ressalvado o direito do consumidor de propor ação no foro do seu domicílio."
        },
        {
          titulo: "14. Contato",
          texto: "Para dúvidas, pedidos de autorização de uso, solicitações de correção de informações, denúncias de conteúdo inadequado ou de cópia do conteúdo do MCDb, escreva para musicalcastbr@gmail.com."
        }
      ].map((item, i) => (
        <div key={i} style={{ marginBottom: "28px" }}>
          <h2 style={{ fontFamily: "var(--fonte-titulo)", fontSize: "18px", fontWeight: "700", marginBottom: "10px" }}>{item.titulo}</h2>
          <p style={{ fontSize: "15px", color: "#444", lineHeight: "1.75" }}>{item.texto}</p>
        </div>
      ))}
    </main>
  )
}

export default Termos
