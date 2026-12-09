// [left, top, width, height] in the original file. Each full capture has
// a precise click target and a separate, wider crop to keep context visible.
const pc = (name, box, crop, height=855) => ({file:name+'.webp', width:1874, height, box, crop});
const phone = (name, box, crop) => ({file:'m-'+name+'.webp', width:390, height:844, box, crop});
export const shots = {
  anmelden: [{file:'anmeldung.jpg',width:1280,height:720,box:[123,595,318,62],crop:[83,449,510,260]},{file:'m-anmelden.jpg',width:390,height:844,box:[55,766,268,56],crop:[32,667,313,177]}],
  neu: [pc('home',[1683,408,172,46],[1395,279,479,255]),phone('home',[20,180,170,44],[7,96,226,194])],
  titel: [pc('leer',[52,10,234,44],[0,0,490,216]),phone('leer',[46,12,86,40],[0,0,190,126])],
  hinzufuegen: [pc('benannt',[17,120,226,46],[0,53,495,240]),phone('benannt',[12,144,187,44],[4,64,234,207])],
  upload: [pc('upload',[605,399,201,48],[588,259,698,335]),phone('upload',[46,499,167,48],[25,365,225,279])],
  websites: [pc('upload',[806,399,154,48],[588,259,698,335]),phone('upload',[211,499,133,48],[153,381,215,264])],
  einfuegen: [pc('links',[1128,660,115,48],[807,472,487,275]),phone('links',[211,744,115,48],[146,593,221,243])],
  auswahl: [pc('mit-quellen',[426,304,31,145],[7,233,472,251],912),phone('auswahl',[335,330,30,140],[106,257,280,243])],
  frage: [pc('frage',[1195,762,44,44],[602,622,669,222]),phone('frage',[314,734,44,44],[161,599,221,228])],
  beleg: [pc('unterricht',[1159,268,32,32],[866,187,430,200]),phone('antwort',[60,434,32,32],[9,320,251,246])],
  fundstelle: [pc('passage',[17,440,434,127],[0,297,485,386]),phone('fundstelle',[12,443,341,175],[6,394,357,267])],
  audio: [pc('unterricht',[1405,105,226,56],[1390,56,484,248]),phone('studio',[12,132,183,56],[3,60,220,224])],
  podcast: [pc('podcast',[1217,730,151,56],[918,566,478,248]),phone('podcast',[194,771,151,56],[126,606,254,238])],
  play: [pc('unterricht',[1775,403,40,40],[1393,305,481,241]),phone('studio',[296,430,40,40],[163,347,221,216])],
  speichern: [pc('audio-menue',[1613,520,232,38],[1395,370,479,328],912)],
  praesentation: [pc('unterricht',[1631,105,226,56],[1390,56,484,248]),phone('studio',[195,132,183,56],[172,60,218,224])],
  folien: [pc('folien',[1217,705,151,56],[918,538,478,248]),phone('folien',[194,759,151,56],[126,594,254,245])],
  recherche: [pc('recherche',[139,313,272,76],[0,137,483,303]),phone('recherche',[58,336,272,76],[39,215,314,229])],
  treffer: [pc('treffer',[403,350,42,42],[8,302,469,282]),phone('treffer',[310,392,44,44],[146,333,237,212])],
  auswahlVorher: [pc('auswahl-vorher',[529,536,132,38],[215,439,493,263]),phone('auswahl-vorher',[200,553,130,42],[85,459,267,248])],
  importieren: [pc('import',[556,768,140,52],[210,589,506,255]),phone('import',[227,778,137,52],[82,646,299,198])],
  auftrag: [pc('auftrag',[418,265,44,44],[4,145,478,224]),phone('auftrag',[326,308,44,44],[147,174,238,238])],
};
export const slideShot = n=>pc('folie-'+n,null,[361,152,1152,643],912);

// Two rectangles in the same coordinate system also keep an edge target
// inside the visible area when a phone is rotated halfway through a zoom.
export function fitShot(image, detail, availableWidth, availableHeight) {
  const {width,height,crop}=image;
  const [x,y,w,h]=detail?crop:[0,0,width,height];
  const full=Math.min(availableWidth/width,availableHeight/height);
  const k=detail?Math.min(availableWidth/w,availableHeight/h,Math.max(3,full*1.35)):full;
  return {w:w*k,h:h*k,left:-x*k,top:-y*k,width:width*k,height:height*k};
}
