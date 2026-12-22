# Checkpoint — explosão / peças fantasma

- Data: 22/12/2026
- Base: `3b608fd` — QA: passe final 39/39 no host
- Tag: `checkpoint/explosion-baseline`
- Estado: aceito como base para continuidade.

## O que está funcionando

- Vídeos de carro encaixados, sem mão suja no hero.
- Estação 3D sem chão, grid ou mira/reticle.
- Carro 3D sólido no modo carro e visível no modo explode (opacidade 0,55).
- QA local e ao vivo: 39/39.

## Pendência registrada

Na explosão com peças fantasma, algumas peças ficam sobrepostas e não ganham um destaque real. O ajuste é sutil: posicionamento e animação de fundo, não uma troca de abordagem.

## Próximo passo

Ajustar o escalonamento/posição das peças fantasma e o movimento de fundo para que a peça ativa passe a ocupar o foco sem deslocar as demais de forma perceptível.