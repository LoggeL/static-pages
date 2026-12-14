const frontMap={
 R:[
  ['Klimaanlage','Nur bei passender Ausstattung.'],
  ['Heckwischer','Allgemeiner CE2-Platz. Beim Cabrio entfällt der Heckwischer.'],
  ['Stromversorgung der Motorsteuerung','Je nach Motor verschieden. Den Platz von J363 für den AKR am Spender feststellen.','ecu'],
  ['Entlastungsrelais J59','Beim Starten werden die Verbraucher auf der X-Schiene entlastet.','ign H1/3','heat Q/2'],
  ['Kühlmittelstand','Bei einzelnen CE2-Ausführungen sitzt hier die Auswertung der Füllstandswarnung. Belegung offen.'],
  ['Blinkgeber J2','Frühe Ausführung mit getrenntem Blinkgeber. Schalter und Relais am Spender prüfen.','haz J/8','turn H2/6'],
  ['Scheinwerferwaschanlage','Nur bei entsprechender Ausstattung. Eigener Kreis für die Scheinwerfer.'],
  ['Wisch- und Waschautomatik J31','Steuert Wischintervall und Nachwischen.','wiper J/6','wash H1/8'],
  ['Warnsummer','Licht- oder Radiowarnung je nach Ausstattung.'],
  ['Nebelscheinwerfer','Optionale Frontleuchten. Die Nebelschlussleuchte hat einen eigenen Schaltweg.'],
  ['Doppeltonhorn J4','Ausführung des Hupenkreises am Fahrzeug prüfen.','horn H2/1'],
  ['Kraftstoffpumpenrelais J17','Position und Ausführung am AKR prüfen. Die Pumpenabschaltung muss erhalten bleiben.','pump G1/3']
 ],
 S:[
  ['Abblendlicht links','Linker Zweig nach dem Abblendschalter.','low A1/1'],
  ['Abblendlicht rechts','Rechter Zweig nach dem Abblendschalter.','low A2/3'],
  ['Kennzeichenleuchte und Dimmer','Spannungsversorgung des Helligkeitsreglers vom regelbaren Ausgang unterscheiden.','plate K/5','cluster U1/14'],
  ['Heckwischer','Allgemeiner CE2-Platz. Beim Cabrio entfällt der Heckwischer.'],
  ['Wischer und Waschanlage','Versorgung über die X-Schiene.','wiper J/7','wash H1/8'],
  ['Frischluftgebläse','Je nach Ausstattung auch Klimaanlage.','heat Q/2'],
  ['Stand- und Schlusslicht rechts','Ausgang für die rechte Fahrzeugseite.','tail A2/2'],
  ['Stand- und Schlusslicht links','Ausgang für die linke Fahrzeugseite.','tail A1/4'],
  ['Heckscheibenheizung','Versorgung des Heizschalters.','heat P/2'],
  ['Nebelschlussleuchte','Schalterausführung und Freigabe am Fahrzeug prüfen.','fog P/6'],
  ['Fernlicht links','Bei CE2 auch zur blauen Kontrolllampe.','high A1/6','charge U2/7'],
  ['Fernlicht rechts','Rechter Scheinwerfer. Auf der CE1 hing hier zusätzlich die Fernlichtanzeige.','high A2/7'],
  ['Signalhorn','Schaltung nach Art des Signalhorns abgleichen.','horn A1/7'],
  ['Rückfahrlicht','Je nach Ausführung mit weiteren Verbrauchern.','reverse F/6'],
  ['Motorelektrik','Genaue Verbraucher und Sicherungsweg dem gültigen AKR-Plan entnehmen.','ecu'],
  ['Kombiinstrument','Klemme 15 laut Grundbelegung. Tatsächliche Einspeisung zum Instrument prüfen.','cluster U2/1'],
  ['Blinker bei eingeschalteter Zündung','Frühe Variante. Im VW-Verzeichnis ist das Cabrio ab Oktober 1998 ausgenommen.','haz H1/5','turn H2/6'],
  ['Kraftstoffpumpe','Im allgemeinen VW-Verzeichnis auch Lambdasonde. AKR-Lastkreis und Sicherung prüfen.','pump M/2'],
  ['Kühlerlüfter','Je nach Ausführung auch Klimarelais. Separate Sicherungen am Spender prüfen.','cool'],
  ['Bremslicht','Versorgung des Bremslichtschalters.','brake E/4'],
  ['Innenbeleuchtung und Instrument','Dauerplus. Je nach Ausführung auch Diagnose.','inside L/7','cluster U2/11'],
  ['Radio und Zigarettenanzünder','Abzweige des Golf 1 getrennt prüfen.','inside Q/3']
 ]
};
let frontSelected='S1';
function frontItem(code){return frontMap[code.charAt(0)][+code.slice(1)-1]}
function frontTitle(code){return code[0]==='R'?'Relaisplatz '+code.slice(1):'Sicherung '+code}
function frontDetail(code){
 const [title,desc,...links]=frontItem(code);
 return '<div><h3>'+frontTitle(code)+' · '+title+'</h3><p>'+desc+'</p></div><div class="row">'+links.map(link=>{
   const [key,id='']=link.split(' ');
   return '<button class="btn" data-jump="'+key+'" data-pin="'+id+'">'+findSheet(key).title+' →</button>';
 }).join('')+'</div>';
}
function frontView(){
 const btns=t=>frontMap[t].map(([title],i)=>{
   const code=t+(i+1);
   return '<button data-front="'+code+'" aria-pressed="'+(code===frontSelected)+'" aria-label="'+frontTitle(code)+' · '+title+'" title="'+title+'"><b>'+(t==='R'?i+1:code)+'</b>'+(t==='R'?'<span>'+['Klima','Heckwischer','Motor','X-Kontakt','Füllstand','Blinker','Scheinwerferwäsche','Wischintervall','Summer','Nebellicht','Hupe','Pumpe'][i]+'</span>':'')+'</button>';
 }).join('');
 return '<details class="card face"><summary>CE2 · Vorderseite <span>Relais und Sicherungen</span></summary>'+
 '<div class="facebody"><div class="facelabel">Relaisplätze 1 bis 12</div><div class="relaygrid">'+btns('R')+'</div>'+
 '<div class="facelabel">Sicherungen <span>Eine Reihe am Kasten, von links nach rechts</span></div><div class="fusegrid">'+btns('S')+'</div>'+
 '<div class="facenote" id="fdetail" aria-live="polite">'+frontDetail(frontSelected)+'</div>'+
 '<p class="small">Die Grundbelegung zeigt mögliche Funktionen. Die Zahl am Relaisplatz bezeichnet die Position. Der Aufdruck auf dem Relais kann davon abweichen. Bestückung und Sicherungswerte am Spender und im passenden VW-Plan abgleichen.</p></div></details>';
}
document.addEventListener('click',ev=>{
 const b=ev.target.closest('button[data-front]');
 if(!b)return;
 frontSelected=b.dataset.front;
 for(const x of document.querySelectorAll('button[data-front]'))x.setAttribute('aria-pressed',String(x===b));
 $('fdetail').innerHTML=frontDetail(frontSelected);
 if($('fdetail').getBoundingClientRect().bottom>innerHeight)$('fdetail').scrollIntoView({block:'nearest'});
});
