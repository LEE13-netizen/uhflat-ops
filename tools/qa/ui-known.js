// 찾았던 결함이 되돌아오지 않는지(대표 결정 621 = 가, 화면 쪽) — 결함마다 파일 하나: tools/qa/known/k*.js, 규칙은 그 폴더 README.md. 화면이 필요 없는 것은 run-all 3-5단계가 돌린다
//   고친 것(fixed: true)이 다시 나타나면 실패. 아직 안 고친 것은 [NOTE]로 알리기만 한다
process.env.KNOWN_UI = '1'; process.argv.splice(2, 9, process.env.S); require(process.env.QA_DIR + '/known/run.js');
