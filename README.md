# Gapbok Demos

Demonstrações públicas reutilizáveis para portfólio. Nenhum dado de cliente real.

## Atlas Comercial — Inteligência Territorial

Dashboard demonstrativo de vendas fictícias por vendedor, período e cidade, sobre mapa de ruas real (MapLibre e OpenFreeMap). Arquivo: `docs/inteligencia-territorial/index.html`.

## MEL & SER — Confeitaria de autor

Site demo estático de confeitaria fictícia: hero 3D procedural em Three.js, coleção, ateliê e degustação com vídeo de fundo. Arquivo: `docs/mel-e-ser/index.html`. Publicado em https://gapbok.github.io/Demos/mel-e-ser/.

### QA do MEL & SER

O demo foi verificado em 1440, 1920 e 390 px, com tema claro e escuro: o vídeo de fundo toca ao entrar na vista, a faixa animada cobre a largura sem gap, o formulário simula envio e não houve erros de console. A checagem visual final fica disponível no link publicado.

## Publicação com GitHub Pages

Em **Settings → Pages**, selecionar **Deploy from a branch**, branch `main`, pasta `/docs` e clicar **Save**. Em repositório privado, verificar elegibilidade de Pages no plano da organização; para acesso gratuito público, converter o repositório para **Public**.

### QA

Código publicado não comprova mapa renderizado. Validar a URL HTTPS em um navegador real, carregamento dos estilos/tiles, filtros, ranking e zoom antes de divulgar o portfólio.
