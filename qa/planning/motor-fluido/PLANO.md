# Motor Fluido — Plano de Execução (Complex Task Planning)

Skill: `complex-task-planning` v1.0.0  
Protocolo: `Gapbok/Governance/COMPLEX_TASK_PLANNING_V1.md`  
Última atualização: 2026-12-22  
Status: **não finalizado** — material ainda é o gargalo; transição implementada localmente; live em `20261222c`.

## 1. Objetivo
Entregar a peça 3D em tela com cor/textura/volume realista, glow discreto, transição entre peças valorizada, escala/sobreposição dentro das regras, QA/evidências e aprovação visual antes da apresentação final.

## 2. Primeira decisão: Error ou Planejamento?
- Há falha reproduzível? O material preto/matte ainda não tem causa confirmada; por ora é **planejamento/diagnóstico**, não erro de build/teste.
- Quando um ciclo produzir falha reproduzível (console, shader compile, QA, escala, sobreposição), usar o **Error protocol** (`ADAPTIVE_QA_ERROR_CONTROL_STANDARD`, Forgework) junto deste plano.
- Não usar este plano para pular QA/error/regression; não usar o Error protocol como substituto de julgamento visual/design/aprovação.

## 3. Escopo e critérios de aceite
- Incluído: material das peças/carro; transição entre peças; QA dos 6 estados em claro/escuro; publicação e leitura ao vivo; evidências.
- Excluído: redesign de copy/marca, mudança de vídeos, troca de modelos sem necessidade, mudanças fora do escopo aprovado.
- Aceite: peça com cor/textura/volume/shading; sem silhueta preta; glow discreto; tamanho 65–90% da área útil; sem sobreposição; transição visível e sem corte; QA 40/40; live validado; minha aprovação visual; sua revisão final.
- Regras públicas: sem segredos/dados privados/autenticados em repo público; credenciais nunca em chat/tool output/repo; usar `git credential fill` se necessário.

## 4. Estado atual e evidências
- Branch `feat/explosion-focus`: commit `9d96b4e` (material básico + QA 40/40).
- Main: `3e0f2a0` (merge/push); live `https://gapbok.github.io/Demos/orcamento-multimarca/?v=20261222c`.
- QA local/live em `20261222c`: 40/40; `check-rework` sem console errors/overflow; grid/focus 0; canvas/vídeos corretos.
- Transição (crossfade/escala/rotação) implementada em `main.js`, mas **não commitada/publicada** junto da última tentativa de shader.
- Material atual no live: `MeshBasicMaterial` com mapa + cor; parece matte/plano, sem sombreamento interno real.
- Tentativas: `MeshStandardMaterial` fica preto mesmo sem mapas/emissivo; `MeshBasicMaterial` com mapa mostra modelo mas plano; shader custom com mapa/normal/light/rim ainda sai preto no teste.
- Capturas atuais: `qa/evidence/review/explosion-*.png`; QA/resumo em `qa/evidence/protocol/run-summary.json`; `qa/evidence/review/check.json`.
- Foto do usuário: tema escuro, estado 03/06, peça em silhueta preta + rim teal; componentes perderam real; transição entre peças ausente; sobreposição resolvida.

### C1 — concluído
- Fallback implementado: `MeshBasicMaterial` + `onBeforeCompile` com mapa, normal/iluminação manual e rim.
- Canvas-only: 0,26% black / 2,68% colorido (antes 17,25% / 0,01%); modelo mostra cor/textura/volume.
- QA local `?v=visual21`: 40/40; `check-rework` sem console errors/overflow; overlap false.
- Capturas: `qa/evidence/review/explosion-*.png` e `canvas-shaded.png`.
- C1 sai: material com cor/textura/volume; sem silhueta preta; escala/overlap dentro das regras. Publicação pendente C4.

### C2 — transição implementada
- Crossfade/escala/rotação com antiga saindo e nova entrando; shell/halo/partículas; sem corte.
- Câmera interpola contínua entre prev/next (smoothstep); sem salto em 25/50/75%.
- Peças inativas ficam visíveis (opacity 0,55) até sair do safe area; só escondem depois de saírem do quadro.
- Contorno/detalhe: rim e edge aumentados no shader básico; mapa/normal aplicados a todas as peças.
- Publicação pendente C4.

### C3 — QA local
- `?v=visual21`: 40/40; `check-rework` sem console errors/overlap/overflow; 6 estados capturados.
- C3 sai com 6/6 visual e live 40/40.

### C4 — publicação
- Pendente: commit/push/merge/Pages, versão `20261222d`, live QA/captura; minha aprovação visual; sua revisão C5.

## 5. Ciclos

### C1 — Material / diagnóstico e correção
1. Objetivo: descobrir por que o material fica preto/matte e entregar material com cor/textura/volume.
2. Inputs/constraints: `main.js`, `index.html`, `qa/check-rework.js`, `qa/protocol-qa.js`, capturas canvas-only, modelo GLTF, tema claro/escuro.
3. Hipótese: o preto pode ser shader/uniforme/map/UV/normal; o básico com mapa é o único que mostra, mas é plano; o standard é preto.
4. Passos:
   - Canvas-only sem DOM; 1440×1000.
   - Testar: shader cor sólida sem mapa; shader map sem normal; shader map+normal; básico com mapa; standard sem mapas.
   - Inspecionar `uMap`/UV/normal/compile/console; pixel histogram; vision.
   - Escolher a variante que mostrar textura/volume; implementar; se difícil, fallback básico com sombreamento manual ou `onBeforeCompile` controlado.
5. Evidência: capturas canvas-only/estado; histogramas; logs; paths; QA.
6. Saída: peça com cor/textura/volume; sem silhueta preta; 65–90%; sem sobreposição; transição preservada.
7. Riscos/rollback: shader complexo; manter básico como fallback; não publicar sem aprovação visual.
8. Decisão: done/blocked/replan.
9. Next: C2.

### C2 — Transição entre peças
1. Objetivo: transição visível, valorizada, sem corte/overlap.
2. Inputs: `animate()`, `activeCurrent`, `prevIndex/nextIndex`, `PARTS`, shell/halo/partículas, `fitActiveCamera`.
3. Hipótese: a transição existe (crossfade/escala/rotação), mas pode não ser percebida/controleada; validar em 25/50/75%.
4. Passos: instrumentar `transitionT`; capturar em 25/50/75%; ver antiga/nova, shell/halo, câmera, opacidade/escala/rotação; ajustar duração/easing/posição; preservar 65–90 e sem overlap.
5. Evidência: capturas por frame; métricas; QA.
6. Saída: transição visível, sem corte, sem sobreposição, peça em faixa.
7. Riscos/rollback: transição longa/arquivo; reduzir/duração; fallback estado instantâneo se necessário.
8. Decisão: done/blocked/replan.
9. Next: C3.

### C3 — QA visual dos 6 estados
1. Objetivo: validar 6 estados × tema claro/escuro com evidência.
2. Inputs: `qa/capture-explosion-states.js`, `qa/protocol-qa.js`, `qa/check-rework.js`, capturas, vision.
3. Hipótese: com material/transição corretos, 6/6 devem passar.
4. Passos: capturar 6 estados × 2 temas; checar cor/textura/volume, glow, fundo, tamanho, overlap, anti-AI-slop; rodar QA local/live; registrar.
5. Evidência: PNGs/JSON; métricas; leitura visual; hashes.
6. Saída: 6/6 aprovados; QA 40/40; sem falhas.
7. Riscos/rollback: estado específico; reabrir C1/C2; não publicar com falha.
8. Decisão: done/blocked/replan.
9. Next: C4.

### C4 — Publicação e leitura ao vivo
1. Objetivo: commit/push/merge/Pages; live QA/captura; aprovação visual.
2. Inputs: git, Pages, `?v=`, credenciais via `git credential fill`, evidências.
3. Hipótese: build/publish preserva material/transição/QA.
4. Passos: commit/mensagem; push branch; merge main; push; aguardar Pages; live QA 40/40; captura ao vivo; vision; checar versão/cache.
5. Evidência: commits, URL, QA, capturas, hashes.
6. Saída: live validado; minha aprovação visual; pronto para sua revisão.
7. Riscos/rollback: Pages build/cache; reverter commit/tag; não publicar sem QA.
8. Decisão: done/blocked/replan.
9. Next: C5.

### C5 — Revisão e fechamento
1. Objetivo: sua revisão, ajustes, re-QA, fechamento.
2. Inputs: feedback do usuário, evidências, QA.
3. Hipótese: ajustes pontuais; re-QA.
4. Passos: anotar feedback; aplicar; re-rodar C3/C4; registrar; fechar.
5. Evidência: diffs, QA, capturas.
6. Saída: final aprovado/revisado.
7. Riscos/rollback: reverter; não marcar final sem evidência.
8. Decisão: done/blocked/replan.

## 6. Gates
- G0 Escopo/aceite: objetivo, restrições, fora de escopo, quem aprova.
- G1 Plano: ciclos, ordem, dependências, evidência.
- G2 Evidência por ciclo: sem done sem artefato/readback.
- G3 Verificação independente: QA/vision/segurança/permissões; não só a afirmação do executor.
- G4 Aprovação: minha aprovação visual/funkcional; aprovação do usuário só quando exigida; sem aprovação exigida, não apresentar final.
- G5 Publicar/leitura: commit/push/deploy/versão; live; evidência; sem segredos/dados privados.
- G6 Revisão/ajuste: feedback, re-QA, fechar.

## 7. Regras
- Um ciclo por vez; registrar saída/evidência antes do próximo.
- Novo fato muda o plano: replan visible; não expandir escopo silenciosamente.
- Parar e perguntar em bloqueio duro, aceite ambíguo, ação irreversível ou decisão só do usuário.
- “Finalizado” = evidência + gates + aprovação exigida; não “rodei” nem “parece bom”.
- Plano/evidências ficam no workspace; resume depois de context reset lendo este arquivo.
- Error protocol não substitui design/visual/aprovação; planejamento não substitui QA/error.
- Repo público sem segredos/dados privados/autenticados; credenciais nunca em chat/tool output/repo.

## 8. Decisões abertas / próximos passos
- Material: shader custom vs básico com sombreamento manual vs `onBeforeCompile`; C1 decide com evidência.
- Transição: duração/easing/posição; C2 valida.
- Publicar só após C3 6/6 e minha aprovação visual; sua revisão em C5.
- Próximo: revisar este arquivo; se aprovar, iniciar C1; atualizar este arquivo/`STATUS` a cada ciclo.

## 9. Referências
- `complex-task-planning` skill.
- `Gapbok/Governance/COMPLEX_TASK_PLANNING_V1.md`.
- `ADAPTIVE_QA_ERROR_CONTROL_STANDARD.md`; `FORGEWORKS_GOVERNANCE_RULES_V1.md`.
- LottieFiles/motion-design-skill; iart-ai/motion-skills; mattpocock/skills; OthmanAdi/planning-with-files; addyosmani/agent-skills; joshuadavidthomas/agent-skills.
