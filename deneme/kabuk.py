p='ios/Shell/ShellViewController.swift'; s=open(p,encoding='utf-8').read(); a='        plusGonder(false)\n        reklamiBaslat()\n'; assert s.count(a)==1
s=s.replace(a,a+'''        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak self] in
            self?.web.evaluateJavaScript("localStorage.setItem('pafta.yeni','9.9.9'); closeSheet(); bosAlan(); UP.push({n:'P1',y:500000,x:4500000,z:10}); syncUser(); fit(); setMode('azim'); azw=[{n:'P1',y:500000,x:4500000}]; showAzim(); setInterval(()=>webkit.messageHandlers.shell.postMessage({op:'log',text:'OLCU ic='+innerHeight+' vv='+Math.round(visualViewport.height)+' ust='+Math.round(visualViewport.offsetTop)+' kaydi='+Math.round(scrollY)+' kutu='+($('aD')?Math.round($('aD').getBoundingClientRect().bottom):-1)+' bas='+Math.round(document.querySelector('.top').getBoundingClientRect().top)+' odak='+document.activeElement.id}),2000); 1", completionHandler: nil)
        }
'''); open(p,'w',encoding='utf-8').write(s)
y=open('ios/project.yml',encoding='utf-8').read()+'''
  PaftaUITests:
    type: bundle.ui-testing
    platform: iOS
    sources: [{path: ../deneme/ui}]
    dependencies: [{target: Pafta}]
    settings: {base: {GENERATE_INFOPLIST_FILE: YES, PRODUCT_BUNDLE_IDENTIFIER: com.egemen.pafta.uitests, TEST_TARGET_NAME: Pafta}}
schemes:
  Pafta:
    build: {targets: {Pafta: all, PaftaUITests: [test]}}
    test: {targets: [PaftaUITests]}
'''
open('ios/project.yml','w',encoding='utf-8').write(y)
