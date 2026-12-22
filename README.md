# Gapbok Demos

Demonstrações públicas reutilizáveis para portfólio. Nenhum dado de cliente real.

## Atlas Comercial — Inteligência Territorial

Dashboard demonstrativo de vendas fictícias por vendedor, período e cidade, sobre mapa de ruas real (MapLibre e OpenFreeMap). Arquivo: `docs/inteligencia-territorial/index.html`.

## MEL & SER — Confeitaria de autor

Site demo estático de confeitaria fictícia: hero 3D procedural em Three.js, coleção, ateliê e degustação com vídeo de fundo. Arquivo: `docs/mel-e-ser/index.html`. Publicado em https://gapbok.github.io/Demos/mel-e-ser/.

## Motor Fluido — Mecânica multimarcas fictícia

Site demo estático de uma mecânica multimarcas fictícia (Mitsubishi, Toyota e Honda, sem logos oficiais): carro 3D em Three.js que percorre o eixo e entra em visão explodida, seis serviços em scroll, vídeos reais de oficina automotiva em fundo, leitura simulada por peça, tema claro/escuro e orçamento simulado sem backend. Arquivos: `docs/orcamento-multimarca/index.html`, `styles.css`, `script.js`, `main.js`, `models/`, `videos/`, `vendor/three/` e `posters/`. Publicado em https://gapbok.github.io/Demos/orcamento-multimarca/.

O conteúdo, os preços e os diagnósticos são fictícios. O orçamento é uma simulação; nenhum dado é enviado. Footage: Mixkit (licença livre). Modelos 3D: Mint (CC0). Tipografia: Google Fonts.

### QA do Motor Fluido

Validar a URL HTTPS publicada, tema claro/escuro, scroll dos seis serviços, atualização da peça ativa, leituras, carregamento da cena 3D, diálogo de orçamento, foco/ESC, telas de 390 e 1440 px e ausência de erros de console. O código publicado não substitui a verificação visual final.

QA automatizado do v2: 80/80 checks passaram em 1440 px e 390 px, incluindo os seis serviços, peça ativa e leitura, rótulo do estágio (carro / explosão), carregamento da cena 3D, ausência de fallback/overflow horizontal, vídeo de fundo, tema claro/escuro, diálogo de orçamento e fechamento com ESC. Os screenshots de QA ficaram fora do repo.

### QA do MEL & SER

O demo foi verificado em 1440, 1920 e 390 px, com tema claro e escuro: o vídeo de fundo toca ao entrar na vista, a faixa animada cobre a largura sem gap, o formulário simula envio e não houve erros de console. A checagem visual final fica disponível no link publicado.

## Publicação com GitHub Pages

Em **Settings → Pages**, selecionar **Deploy from a branch**, branch `main`, pasta `/docs` e clicar **Save**. Em repositório privado, verificar elegibilidade de Pages no plano da organização; para acesso gratuito público, converter o repositório para **Public**.

### QA

Código publicado não comprova mapa renderizado. Validar a URL HTTPS em um navegador real, carregamento dos estilos/tiles, filtros, ranking e zoom antes de divulgar o portfólio.
