# Explosão — destaque real (protótipo local)

- Branch: `feat/explosion-focus`
- Base: checkpoint `0dd7a5a`
- Estado: protótipo local; nada publicado no GitHub Pages.

## O que mudou

- A estação agora começa explodida com o motor ativo; não há mais um estado “carro” no primeiro serviço.
- Carro fantasma: 0,22 no escuro / 0,38 no claro.
- Peças inativas: 0,08. Peça ativa: 1, escala 1,12.
- Halo de fundo: gradiente radial suave acompanhando a peça ativa, sem mira/retículo.
- Contorno: shell traseira com acento ciano/verde-escuro, ligado só à peça ativa.
- Material: emissive sutil na peça ativa, com material clonado por peça.
- Luz pontual e 64 partículas adicionais na peça ativa.
- Câmera: 20,5 no desktop / 24 no coarse, para dar respiro ao destaque.
- `script.js` agora mantém “3D / explodida” em todos os serviços.

## Verificação

- QA local: 40/40.
- Sem erros de console; sem overflow horizontal.
- Capturas em `qa/evidence/review/explosion-*.png`.

## Pendência

- Revisar intensidade em dark/light e mobile.
- Se quiser mais agressivo, aumentar shell/emissive/partículas; se quiser menos, reduzir o halo.
- Publicar só após aprovação.